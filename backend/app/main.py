import io
import asyncio
import json
import base64
import binascii
from collections import defaultdict, deque
import hashlib
import hmac
import os
import re
import secrets
import smtplib
import threading
from datetime import date, datetime, timedelta
from email.message import EmailMessage
from pathlib import Path

import pandas as pd
from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, Query, Request, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, PlainTextResponse
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, inspect, or_, select, text
from sqlalchemy.orm import Session

from .database import Base, engine, get_db, SessionLocal
from .auth_credentials import find_account_by_external_id, find_credential, list_pilot_credentials
from .ai_service import analyze_challenge as run_ai_analysis, evaluate_pilot_summary
from .matching_service import MIN_RECOMMENDATION_SCORE, _extract_required_domains, database_coverage, rank_startups, score_startup
from .models import Activity, Approval, Challenge, Checkpoint, Evaluation, Evidence, KPI, Milestone, Notification, PasswordResetToken, Pilot, PilotInvitation, PilotIssue, PilotKPIData, RevokedToken, Startup, StartupMatch, StartupSelection, User, UserSettings

STARTUP_IMPORT_COLUMNS = {
    "startup_id", "startup_name", "description", "industry", "technologies", "problem_domains",
    "funding_stage", "city", "country", "team_size", "pilot_ready", "government_experience",
    "previous_deployments", "security_readiness", "pricing_model", "scalability_score",
    "technical_capability_score", "estimated_pilot_cost_lakh", "dpiit_recognized", "data_source"
}


def ensure_startup_seed() -> None:
    with SessionLocal.begin() as session:
        count = session.scalar(select(func.count(Startup.id))) or 0
        if count > 0:
            return

        csv_path = Path(__file__).resolve().parent.parent / "data" / "startups.csv"
        if not csv_path.exists():
            return

        frame = pd.read_csv(csv_path)
        existing = {row[0] for row in session.execute(select(Startup.startup_id))}
        for record in frame.to_dict(orient="records"):
            startup_id = str(record.get("startup_id", "")).strip()
            startup_name = str(record.get("startup_name", "")).strip()
            if not startup_id or startup_id in existing:
                continue
            if startup_id == "ST-0001" or startup_name.lower().startswith("healthsystems"):
                continue

            values = {key: record.get(key) for key in STARTUP_IMPORT_COLUMNS if key in record}
            for key in ("pilot_ready", "dpiit_recognized"):
                value = values.get(key)
                values[key] = str(value).strip().lower() in {"true", "1", "yes", "y"} if value is not None else False
            values["startup_id"] = startup_id
            session.add(Startup(**values))


def ensure_startup_ownership() -> None:
    """Provision pilot/startup accounts and assign unowned synthetic startups without collapsing all startups onto one user."""
    pilot_creds = list_pilot_credentials()
    if not pilot_creds:
        return
    with SessionLocal.begin() as session:
        provisioned_ext_ids: list[str] = []
        for cred in pilot_creds:
            ext_id = cred["external_id"]
            provisioned_ext_ids.append(ext_id)
            account = session.scalar(select(User).where(User.external_id == ext_id))
            if account is None:
                account = User(
                    external_id=ext_id,
                    full_name=cred["full_name"],
                    email=cred["email"],
                    password_hash="",
                    role=cred["role"],
                )
                session.add(account)
        session.flush()

        unowned = session.scalars(select(Startup).where(Startup.startup_user_external_id.is_(None)).order_by(Startup.id)).all()
        for idx, startup in enumerate(unowned):
            startup.startup_user_external_id = provisioned_ext_ids[idx % len(provisioned_ext_ids)]


Base.metadata.create_all(engine)
if engine.url.get_backend_name() == "sqlite":
    evaluation_columns = {column["name"] for column in inspect(engine).get_columns("evaluations")}
    with engine.begin() as connection:
        challenge_columns = {column["name"] for column in inspect(engine).get_columns("challenges")}
        kpi_columns = {column["name"] for column in inspect(engine).get_columns("kpis")}
        checkpoint_columns = {column["name"] for column in inspect(engine).get_columns("checkpoints")}
        evidence_columns = {column["name"] for column in inspect(engine).get_columns("evidence")}
        if "objectives" not in challenge_columns:
            connection.execute(text("ALTER TABLE challenges ADD COLUMN objectives TEXT DEFAULT ''"))
        if "decision_at" not in evaluation_columns:
            connection.execute(text("ALTER TABLE evaluations ADD COLUMN decision_at DATETIME"))
        if "decision_comments" not in evaluation_columns:
            connection.execute(text("ALTER TABLE evaluations ADD COLUMN decision_comments TEXT DEFAULT ''"))
        if "evaluation_mode" not in evaluation_columns:
            connection.execute(text("ALTER TABLE evaluations ADD COLUMN evaluation_mode VARCHAR(30) DEFAULT 'fallback'"))
        for column_name, column_sql in {
            "baseline_period": "TEXT DEFAULT ''",
            "baseline_source": "TEXT DEFAULT ''",
            "baseline_verified": "BOOLEAN DEFAULT 0",
            "baseline_unavailable": "BOOLEAN DEFAULT 0",
            "direction": "VARCHAR(20) DEFAULT 'increase'",
        }.items():
            if column_name not in kpi_columns:
                connection.execute(text(f"ALTER TABLE kpis ADD COLUMN {column_name} {column_sql}"))
        for column_name, column_sql in {
            "snapshot": "TEXT DEFAULT ''",
            "reason": "VARCHAR(160) DEFAULT ''",
            "intervention": "TEXT DEFAULT ''",
            "comments": "TEXT DEFAULT ''",
            "decision_date": "DATETIME",
            "verification_status": "VARCHAR(30) DEFAULT 'PENDING'",
            "started_at": "DATETIME",
            "submitted_at": "DATETIME",
            "verified_at": "DATETIME",
            "completed_at": "DATETIME",
            "title": "VARCHAR(160) DEFAULT ''",
            "objective": "TEXT DEFAULT ''",
            "target": "VARCHAR(160) DEFAULT ''",
            "required_evidence_count": "INTEGER DEFAULT 1",
        }.items():
            if column_name not in checkpoint_columns:
                connection.execute(text(f"ALTER TABLE checkpoints ADD COLUMN {column_name} {column_sql}"))
        for column_name, column_sql in {
            "file_size": "INTEGER DEFAULT 0",
            "evidence_category": "VARCHAR(120) DEFAULT 'General Evidence'",
            "submission_status": "VARCHAR(40) DEFAULT 'UPLOADED'",
            "submitted_by": "VARCHAR(120)",
            "submitted_at": "DATETIME",
            "reviewed_by": "VARCHAR(120)",
            "reviewed_at": "DATETIME",
            "reviewer_comments": "TEXT DEFAULT ''",
        }.items():
            if column_name not in evidence_columns:
                connection.execute(text(f"ALTER TABLE evidence ADD COLUMN {column_name} {column_sql}"))
        user_columns = {column["name"] for column in inspect(engine).get_columns("users")}
        if "external_id" not in user_columns:
            connection.execute(text("ALTER TABLE users ADD COLUMN external_id VARCHAR(40)"))
        if "token_version" not in user_columns:
            connection.execute(text("ALTER TABLE users ADD COLUMN token_version INTEGER DEFAULT 1"))
        challenge_columns_after = {column["name"] for column in inspect(engine).get_columns("challenges")}
        if "owner_user_id" not in challenge_columns_after:
            connection.execute(text("ALTER TABLE challenges ADD COLUMN owner_user_id INTEGER"))
        startup_columns = {column["name"] for column in inspect(engine).get_columns("startups")}
        if "startup_user_external_id" not in startup_columns:
            connection.execute(text("ALTER TABLE startups ADD COLUMN startup_user_external_id VARCHAR(40)"))
        invitation_columns = {column["name"] for column in inspect(engine).get_columns("pilot_invitations")}
        if "government_response" not in invitation_columns:
            connection.execute(text("ALTER TABLE pilot_invitations ADD COLUMN government_response TEXT DEFAULT ''"))

ensure_startup_seed()
ensure_startup_ownership()
app = FastAPI(title="GOVINNOVATE AI API", version="0.1.0")
configured_origins = os.getenv("CORS_ORIGINS", "http://localhost:5173,http://localhost:8443,http://127.0.0.1:5173,http://127.0.0.1:8443")
origins = [
    origin if origin.startswith(("http://", "https://")) else f"https://{origin}"
    for value in configured_origins.split(",")
    if (origin := value.strip().rstrip("/"))
]
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_credentials=True, allow_methods=["*"], allow_headers=["*"])


class ChallengeInput(BaseModel):
    title: str
    problem_description: str
    objectives: str = ""
    department: str
    location: str
    expected_outcome: str = ""
    budget: float = Field(gt=0)
    pilot_duration: int = Field(gt=0)
    tags: list[str] = Field(default_factory=list)


class PilotKPIMeasurementInput(BaseModel):
    kpi_id: int
    date: date
    value: float
    notes: str = ""


class KPIInput(BaseModel):
    name: str
    description: str = ""
    direction: str = "increase"
    unit: str = ""
    baseline: float | None = None
    baseline_period: str = ""
    baseline_source: str = ""
    baseline_verified: bool = False
    baseline_unavailable: bool = False
    target: float | None = None
    measurement_method: str = ""
    time_period: str = "pilot"
    approved: bool = False


class ChallengeCreate(ChallengeInput):
    kpis: list[KPIInput] = Field(default_factory=list)
    ai_generated: bool = False


class ApprovalInput(BaseModel):
    approval_type: str
    status: str
    approved_by: str | None = None
    comments: str = ""


class PilotInput(BaseModel):
    challenge_id: int
    startup_id: int
    location: str
    budget: float = Field(gt=0)
    duration: int = Field(gt=0)
    start_date: date


class InvitationInput(BaseModel):
    message: str = Field(default="", max_length=2000)


class InvitationResponseInput(BaseModel):
    comment: str = Field(default="", max_length=2000)


class GovernmentResponseInput(BaseModel):
    message: str = Field(min_length=1, max_length=2000)


class DecisionInput(BaseModel):
    decision: str
    comments: str = ""


class CheckpointDecisionInput(BaseModel):
    decision: str
    reason: str = ""
    comments: str = ""


class InterventionInput(BaseModel):
    issue: str = ""
    corrective_action: str = ""
    comments: str = ""
    decision: str = "CONTINUE_WITH_INTERVENTION"


class CheckpointSubmissionInput(BaseModel):
    comments: str = ""


class CheckpointVerificationInput(BaseModel):
    decision: str
    comments: str = ""


class EvidenceReviewInput(BaseModel):
    comments: str = ""


class SignupInput(BaseModel):
    full_name: str = Field(min_length=2, max_length=160)
    email: str
    password: str = Field(min_length=8, max_length=128)
    role: str = "pilot"


class LoginInput(BaseModel):
    email: str
    password: str


class ForgotPasswordInput(BaseModel):
    email: str


class ResetPasswordInput(BaseModel):
    token: str
    password: str = Field(min_length=8, max_length=128)


class ChangePasswordInput(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, max_length=128)


ENVIRONMENT = os.getenv("ENVIRONMENT", "development").strip().lower()
AUTH_SECRET = os.getenv("GOVINNOVATE_AUTH_SECRET", "development-only-change-this-secret")
DEMO_ACCESS_ENABLED = os.getenv("GOVINNOVATE_DEMO_ENABLED", "").strip().lower() in {"1", "true", "yes"}
MAX_EVIDENCE_SIZE_BYTES = 10 * 1024 * 1024

if ENVIRONMENT == "production" and (AUTH_SECRET == "development-only-change-this-secret" or len(AUTH_SECRET) < 32):
    raise RuntimeError("GOVINNOVATE_AUTH_SECRET must be configured with at least 32 characters in production")

_LOGIN_LOCK = threading.Lock()
_LOGIN_ATTEMPTS: dict[str, deque[float]] = defaultdict(deque)
LOGIN_WINDOW_SECONDS = 15 * 60
LOGIN_MAX_FAILURES = 5


def _rate_limit_keys(request: Request, email: str) -> tuple[str, str]:
    client_ip = request.client.host if request.client else "unknown"
    return f"ip:{client_ip}", f"acct:{client_ip}:{email.strip().lower()}"


def check_login_rate_limit(request: Request, email: str) -> None:
    now = datetime.utcnow().timestamp()
    cutoff = now - LOGIN_WINDOW_SECONDS
    ip_key, acct_key = _rate_limit_keys(request, email)
    with _LOGIN_LOCK:
        for key, limit in ((acct_key, LOGIN_MAX_FAILURES), (ip_key, LOGIN_MAX_FAILURES * 3)):
            bucket = _LOGIN_ATTEMPTS[key]
            while bucket and bucket[0] < cutoff:
                bucket.popleft()
            if len(bucket) >= limit:
                raise HTTPException(429, "Too many failed login attempts. Please wait and try again.")


def record_login_failure(request: Request, email: str) -> None:
    now = datetime.utcnow().timestamp()
    ip_key, acct_key = _rate_limit_keys(request, email)
    with _LOGIN_LOCK:
        _LOGIN_ATTEMPTS[ip_key].append(now)
        _LOGIN_ATTEMPTS[acct_key].append(now)


def clear_login_failures(request: Request, email: str) -> None:
    _, acct_key = _rate_limit_keys(request, email)
    with _LOGIN_LOCK:
        _LOGIN_ATTEMPTS.pop(acct_key, None)


def hash_reset_token(raw_token: str) -> str:
    return hashlib.sha256(f"{AUTH_SECRET}:{raw_token}".encode()).hexdigest()


def send_password_reset_email(recipient_email: str, raw_token: str) -> bool:
    smtp_host = os.getenv("SMTP_HOST", "").strip()
    smtp_from = os.getenv("SMTP_FROM", "").strip()
    if not smtp_host or not smtp_from:
        return False
    smtp_port = int(os.getenv("SMTP_PORT", "587"))
    smtp_user = os.getenv("SMTP_USER", "").strip()
    smtp_password = os.getenv("SMTP_PASSWORD", "").strip()
    app_url = os.getenv("FRONTEND_URL", "http://localhost:8443").rstrip("/")
    msg = EmailMessage()
    msg["Subject"] = "GOVINNOVATE Password Reset"
    msg["From"] = smtp_from
    msg["To"] = recipient_email
    msg.set_content(
        f"A password reset was requested for your GOVINNOVATE account.\n\n"
        f"Reset token: {raw_token}\n"
        f"Or open: {app_url}/?reset_token={raw_token}\n\n"
        f"This token expires in 1 hour and can only be used once."
    )
    with smtplib.SMTP(smtp_host, smtp_port, timeout=10) as client:
        if os.getenv("SMTP_USE_TLS", "true").strip().lower() in {"1", "true", "yes"}:
            client.starttls()
        if smtp_user and smtp_password:
            client.login(smtp_user, smtp_password)
        client.send_message(msg)
    return True


def password_hash(password: str, salt: bytes | None = None) -> str:
    salt = salt or secrets.token_bytes(16)
    derived = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 120_000)
    return f"{salt.hex()}:{derived.hex()}"


def password_matches(password: str, stored: str) -> bool:
    try:
        salt_hex, digest_hex = stored.split(":", 1)
        expected = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt_hex), 120_000).hex()
        return hmac.compare_digest(expected, digest_hex)
    except ValueError:
        return False


def create_token(user: User) -> str:
    expires_at = int(datetime.utcnow().timestamp()) + 60 * 60 * 8
    jti = secrets.token_urlsafe(12)
    version = user.token_version or 1
    payload = f"{user.id}:{user.email}:{user.role}:{expires_at}:{jti}:{version}".encode()
    encoded = base64.urlsafe_b64encode(payload).decode().rstrip("=")
    signature = hmac.new(AUTH_SECRET.encode(), encoded.encode(), hashlib.sha256).hexdigest()
    return f"{encoded}.{signature}"


def create_demo_token() -> str:
    expires_at = int(datetime.utcnow().timestamp()) + 60 * 60
    payload = f"0:demo@govinnovate.local:government:{expires_at}:demo".encode()
    encoded = base64.urlsafe_b64encode(payload).decode().rstrip("=")
    signature = hmac.new(AUTH_SECRET.encode(), encoded.encode(), hashlib.sha256).hexdigest()
    return f"{encoded}.{signature}"


def decode_bearer_token(authorization: str | None) -> tuple[list[str], int, str | None]:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise ValueError("Missing bearer token")
    token = authorization.split(" ", 1)[1].strip()
    encoded, signature = token.split(".", 1)
    expected = hmac.new(AUTH_SECRET.encode(), encoded.encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(signature, expected):
        raise ValueError("Invalid signature")
    payload = base64.urlsafe_b64decode(encoded + "=" * (-len(encoded) % 4)).decode().split(":")
    if len(payload) not in {4, 5, 6}:
        raise ValueError("Invalid payload length")
    expires_at = int(payload[3])
    if expires_at < int(datetime.utcnow().timestamp()):
        raise ValueError("Expired token")
    jti = payload[4] if len(payload) == 6 else None
    return payload, expires_at, jti


def authenticated_user(authorization: str | None = Header(default=None), db: Session = Depends(get_db)) -> User:
    user: User | None = None
    try:
        payload, _, jti = decode_bearer_token(authorization)
        if len(payload) == 5:
            if not DEMO_ACCESS_ENABLED or payload != ["0", "demo@govinnovate.local", "government", payload[3], "demo"]:
                raise ValueError
            user = User(id=0, external_id="DEMO", full_name="Demo Visitor", email=payload[1], password_hash="", role=payload[2], is_active=True)
            user.__dict__["_is_demo"] = True
        else:
            if jti and db.scalar(select(RevokedToken.id).where(RevokedToken.jti == jti)) is not None:
                raise ValueError("Token revoked")
            user = db.get(User, int(payload[0]))
            if user is None or user.email != payload[1] or user.role != payload[2]:
                user = None
            elif len(payload) == 6 and (user.token_version or 1) != int(payload[5]):
                user = None
    except (IndexError, ValueError, TypeError, UnicodeDecodeError, binascii.Error):
        user = None
    if user is None or not user.is_active:
        raise HTTPException(401, "Invalid or expired session")
    return user


def current_role(user: User = Depends(authenticated_user)) -> str:
    return user.role


def require_role(*expected: str):
    allowed = set(expected)
    if "pilot" in allowed:
        allowed.add("startup")

    def dependency(role: str = Depends(current_role)) -> str:
        if role not in allowed:
            raise HTTPException(403, f"This action requires one of: {', '.join(sorted(expected))}")
        return role
    return dependency


def assert_challenge_access(challenge_id: int, user: User, db: Session) -> Challenge:
    challenge = db.get(Challenge, challenge_id)
    if challenge is None:
        raise HTTPException(404, "Challenge not found")
    if user.role == "government":
        if not user.is_demo and challenge.owner_user_id is not None and challenge.owner_user_id != user.id:
            raise HTTPException(403, "You do not have access to this challenge")
        return challenge
    has_invitation = db.scalar(select(PilotInvitation.id).where(PilotInvitation.challenge_id == challenge_id, PilotInvitation.startup_user_id == user.id))
    if has_invitation is None:
        raise HTTPException(403, "You do not have access to this challenge")
    return challenge


def assert_pilot_access(pilot_id: int, user: User, db: Session) -> Pilot:
    pilot = db.get(Pilot, pilot_id)
    if pilot is None:
        raise HTTPException(404, "Pilot not found")
    if user.role == "government":
        challenge = db.get(Challenge, pilot.challenge_id)
        if not user.is_demo and challenge is not None and challenge.owner_user_id is not None and challenge.owner_user_id != user.id:
            raise HTTPException(403, "You do not have access to this pilot")
        return pilot
    accepted = db.scalar(
        select(PilotInvitation.id).where(
            PilotInvitation.pilot_id == pilot_id,
            PilotInvitation.startup_user_id == user.id,
            PilotInvitation.status == "ACCEPTED",
        )
    )
    if accepted is None:
        startup = db.get(Startup, pilot.startup_id)
        if startup is None or startup.startup_user_external_id != user.external_id:
            raise HTTPException(403, "You do not have access to this pilot")
    return pilot


PRIVATE_API_EXCEPTIONS = {
    "/api/auth/login",
    "/api/auth/signup",
    "/api/auth/demo",
    "/api/auth/forgot-password",
    "/api/auth/reset-password",
}


@app.middleware("http")
async def authenticate_private_api(request: Request, call_next):
    if request.url.path.startswith("/api/") and request.url.path not in PRIVATE_API_EXCEPTIONS and request.method != "OPTIONS":
        authorization = request.headers.get("authorization")
        with SessionLocal() as db:
            try:
                user = authenticated_user(authorization, db)
            except HTTPException as error:
                return JSONResponse(status_code=error.status_code, content={"detail": error.detail})
        if user.is_demo and request.method not in {"GET", "HEAD"}:
            return JSONResponse(status_code=403, content={"detail": "Demo access is read-only"})
    return await call_next(request)


def normalize_kpi_direction(direction: str | None) -> str:
    value = (direction or "").strip().upper()
    if value in {"INCREASE", "HIGHER", "HIGHER_IS_BETTER"}:
        return "HIGHER_IS_BETTER"
    if value in {"DECREASE", "LOWER", "LOWER_IS_BETTER"}:
        return "LOWER_IS_BETTER"
    if value == "INCREASE" or value == "DECREASE":
        return "HIGHER_IS_BETTER" if value == "INCREASE" else "LOWER_IS_BETTER"
    return "HIGHER_IS_BETTER" if value not in {"LOWER_IS_BETTER", "LOWER"} else "LOWER_IS_BETTER"


def calculate_kpi_metrics(baseline: float | None, target: float | None, current: float | None, direction: str | None) -> dict:
    normalized_direction = normalize_kpi_direction(direction)
    if current is None:
        return {
            "baseline": baseline,
            "target": target,
            "current": None,
            "improvement_percentage": None,
            "achievement_percentage": None,
            "target_status": "NOT_AVAILABLE",
            "status": "WAITING_FOR_PILOT_DATA",
            "direction": normalized_direction,
        }

    if baseline is None:
        baseline_value = None
        improvement = None
    elif baseline == 0:
        baseline_value = 0.0
        improvement = None
    else:
        baseline_value = float(baseline)
        if normalized_direction == "LOWER_IS_BETTER":
            improvement = round(((baseline_value - float(current)) / baseline_value) * 100, 2)
        else:
            improvement = round(((float(current) - baseline_value) / baseline_value) * 100, 2)

    if target is None:
        achievement = None
        target_status = "TARGET_NOT_SET"
        status = "TARGET_NOT_SET"
    else:
        target_value = float(target)
        if baseline_value is None:
            achievement = None
            target_status = "BASELINE_DATA_UNAVAILABLE"
            status = "WAITING_FOR_PILOT_DATA"
        else:
            if normalized_direction == "LOWER_IS_BETTER":
                denominator = max(abs(baseline_value - target_value), 0.0001)
                achievement = round(max(0.0, min(100.0, ((baseline_value - float(current)) / denominator) * 100)), 2)
                achieved = float(current) <= target_value
                target_status = "ACHIEVED" if achieved else "NOT_YET_ACHIEVED"
            else:
                denominator = max(abs(target_value - baseline_value), 0.0001)
                achievement = round(max(0.0, min(100.0, ((float(current) - baseline_value) / denominator) * 100)), 2)
                achieved = float(current) >= target_value
                target_status = "ACHIEVED" if achieved else "NOT_YET_ACHIEVED"

            if target_status == "ACHIEVED":
                status = "SUCCESS"
            elif improvement is not None and improvement < 0:
                status = "UNDERPERFORMING"
            elif normalized_direction == "HIGHER_IS_BETTER" and float(current) < baseline_value:
                status = "UNDERPERFORMING"
            elif normalized_direction == "LOWER_IS_BETTER" and float(current) > baseline_value:
                status = "UNDERPERFORMING"
            elif achievement is not None and achievement >= 70:
                status = "NEAR_TARGET"
            elif achievement is not None and achievement >= 50:
                status = "ON_TRACK"
            else:
                status = "AT_RISK"

    return {
        "baseline": baseline,
        "target": target,
        "current": float(current) if current is not None else None,
        "improvement_percentage": improvement,
        "achievement_percentage": achievement,
        "target_status": target_status if target is not None else "TARGET_NOT_SET",
        "status": status,
        "direction": normalized_direction,
    }


def build_checkpoint_schedule(start_date: date, end_date: date) -> list[dict]:
    duration = max((end_date - start_date).days + 1, 1)
    if duration <= 30:
        checkpoint_days = [duration]
    elif duration <= 90:
        checkpoint_days = [round(duration / 3), round((duration * 2) / 3), duration]
    else:
        checkpoint_days = [round(duration / 4), round(duration / 2), round((duration * 3) / 4), duration]
    unique_days = []
    for day in checkpoint_days:
        day = max(1, min(duration, day))
        if day not in unique_days:
            unique_days.append(day)
    schedule = []
    for index, day in enumerate(unique_days, start=1):
        schedule.append({
            "checkpoint_number": index,
            "day": day,
            "scheduled_date": start_date + timedelta(days=day - 1),
        })
    return schedule


def ensure_pilot_checkpoints(pilot: Pilot, db: Session) -> None:
    existing = db.scalar(select(func.count(Checkpoint.id)).where(Checkpoint.pilot_id == pilot.id)) or 0
    if existing > 0:
        return
    checkpoint_names = ["Pilot Setup", "Deployment", "Initial Usage", "Data Collection", "Performance Monitoring", "Pilot Completion"]
    for item in build_checkpoint_schedule(pilot.start_date, pilot.end_date):
        status = "IN_PROGRESS" if item["checkpoint_number"] == 1 else "UPCOMING"
        title = checkpoint_names[item["checkpoint_number"] - 1] if item["checkpoint_number"] <= len(checkpoint_names) else f"Checkpoint {item['checkpoint_number']}"
        db.add(Checkpoint(pilot_id=pilot.id, checkpoint_number=item["checkpoint_number"], checkpoint_day=item["day"], scheduled_date=item["scheduled_date"], title=title, objective=f"Complete the {title.lower()} activities for this pilot.", target=f"Complete {title.lower()}", required_evidence_count=1, status=status, started_at=datetime.utcnow() if item["checkpoint_number"] == 1 else None))


def normalize_existing_checkpoints(pilot: Pilot, db: Session) -> list[Checkpoint]:
    checkpoints = sorted(db.scalars(select(Checkpoint).where(Checkpoint.pilot_id == pilot.id)).all(), key=lambda item: item.checkpoint_number)
    names = ["Pilot Setup", "Deployment", "Initial Usage", "Data Collection", "Performance Monitoring", "Pilot Completion"]
    active_exists = False
    for checkpoint in checkpoints:
        checkpoint.title = checkpoint.title or (names[checkpoint.checkpoint_number - 1] if checkpoint.checkpoint_number <= len(names) else f"Checkpoint {checkpoint.checkpoint_number}")
        checkpoint.objective = checkpoint.objective or f"Complete the {checkpoint.title.lower()} activities for this pilot."
        checkpoint.target = checkpoint.target or f"Complete {checkpoint.title.lower()}"
        if checkpoint.required_evidence_count is None:
            checkpoint.required_evidence_count = 1
        if checkpoint.status == "CURRENT":
            checkpoint.status = "IN_PROGRESS"
        active_exists = active_exists or checkpoint.status == "IN_PROGRESS"
    if pilot.status == "ACTIVE" and not active_exists:
        next_checkpoint = next((checkpoint for checkpoint in checkpoints if checkpoint.status not in {"COMPLETED", "VERIFIED"}), None)
        if next_checkpoint:
            next_checkpoint.status = "IN_PROGRESS"
            next_checkpoint.started_at = next_checkpoint.started_at or datetime.utcnow()
    db.flush()
    return checkpoints


def is_hidden_demo_startup(startup: Startup | None) -> bool:
    if startup is None:
        return False
    name = (startup.startup_name or "").strip()
    return startup.startup_id == "ST-0001" or name.lower().startswith("healthsystems")


def startup_json(startup: Startup) -> dict:
    return {key: getattr(startup, key) for key in ("id", "startup_id", "startup_name", "description", "industry", "technologies", "problem_domains", "funding_stage", "city", "country", "team_size", "pilot_ready", "government_experience", "previous_deployments", "security_readiness", "pricing_model", "scalability_score", "technical_capability_score", "estimated_pilot_cost_lakh", "dpiit_recognized", "data_source")}


def record_activity(db: Session, event_type: str, message: str, challenge_id: int | None = None, pilot_id: int | None = None, startup_id: int | None = None) -> None:
    db.add(Activity(activity_type=event_type, title=message, description=message, challenge_id=challenge_id, pilot_id=pilot_id, startup_id=startup_id))


websocket_clients: dict[int, set[WebSocket]] = {}


def startup_account(startup: Startup, db: Session) -> User | None:
    ext_id = startup.startup_user_external_id
    if ext_id:
        account = db.scalar(select(User).where(User.external_id == ext_id, User.role.in_(["pilot", "startup"])))
        if account is not None:
            return account
        credential = find_account_by_external_id(ext_id)
        if credential is not None:
            account = User(**credential, password_hash="")
            db.add(account)
            db.flush()
            return account
    pilot_accounts = db.scalars(select(User).where(User.role.in_(["pilot", "startup"])).order_by(User.id)).all()
    if not pilot_accounts:
        return None
    chosen = pilot_accounts[startup.id % len(pilot_accounts)]
    startup.startup_user_external_id = chosen.external_id
    return chosen


def notification_json(item: Notification) -> dict:
    return {"id": item.id, "notification_id": item.id, "recipient_user_id": item.recipient_user_id, "type": item.type, "title": item.title, "message": item.message, "related_entity_id": item.related_entity_id, "is_read": item.is_read, "created_at": item.created_at}


async def notify_connected_user(notification: Notification) -> None:
    clients = list(websocket_clients.get(notification.recipient_user_id, set()))
    if not clients:
        return
    payload = json.dumps(notification_json(notification), default=str)
    results = await asyncio.gather(*(client.send_text(payload) for client in clients), return_exceptions=True)
    for client, result in zip(clients, results):
        if isinstance(result, Exception):
            websocket_clients.get(notification.recipient_user_id, set()).discard(client)


def invitation_json(invitation: PilotInvitation, db: Session) -> dict:
    challenge = db.get(Challenge, invitation.challenge_id)
    startup = db.get(Startup, invitation.startup_id)
    government = db.get(User, invitation.government_user_id)
    return {"id": invitation.id, "invitation_id": invitation.id, "challenge_id": invitation.challenge_id, "startup_id": invitation.startup_id, "government_user_id": invitation.government_user_id, "startup_user_id": invitation.startup_user_id, "pilot_id": invitation.pilot_id, "status": invitation.status, "message": invitation.message, "created_at": invitation.created_at, "responded_at": invitation.responded_at, "response_comment": invitation.response_comment, "government_response": invitation.government_response, "challenge": {"id": challenge.id, "title": challenge.title, "problem_description": challenge.problem_description, "department": challenge.department, "location": challenge.location, "budget": challenge.budget, "pilot_duration": challenge.pilot_duration, "expected_outcome": challenge.expected_outcome, "kpis": [{"id": k.id, "name": k.name, "description": k.description, "baseline": k.baseline, "target": k.target, "unit": k.unit, "direction": k.direction} for k in challenge.kpis]} if challenge else None, "startup": startup_json(startup) if startup else None, "government_name": government.full_name if government else "Government Officer"}


@app.websocket("/api/notifications/ws")
async def notifications_ws(websocket: WebSocket, token: str = Query(...)):
    await websocket.accept()
    with SessionLocal() as db:
        try:
            user = authenticated_user(f"Bearer {token}", db)
        except HTTPException:
            await websocket.close(code=4401)
            return
    websocket_clients.setdefault(user.id, set()).add(websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        websocket_clients.get(user.id, set()).discard(websocket)


@app.get("/api/notifications")
def list_notifications(db: Session = Depends(get_db), user: User = Depends(authenticated_user)) -> list[dict]:
    return [notification_json(item) for item in db.scalars(select(Notification).where(Notification.recipient_user_id == user.id).order_by(Notification.created_at.desc())).all()]


@app.patch("/api/notifications/{notification_id}/read")
def mark_notification_read(notification_id: int, db: Session = Depends(get_db), user: User = Depends(authenticated_user)) -> dict:
    item = db.scalar(select(Notification).where(Notification.id == notification_id, Notification.recipient_user_id == user.id))
    if item is None:
        raise HTTPException(404, "Notification not found")
    item.is_read = True
    db.commit()
    return notification_json(item)


@app.post("/api/challenges/{challenge_id}/startup-invitations")
async def create_invitation(challenge_id: int, startup_id: int = Query(...), payload: InvitationInput = InvitationInput(), db: Session = Depends(get_db), user: User = Depends(authenticated_user), _: str = Depends(require_role("government"))) -> dict:
    challenge = assert_challenge_access(challenge_id, user, db)
    startup = db.get(Startup, startup_id)
    if startup is None or is_hidden_demo_startup(startup):
        raise HTTPException(404, "Challenge or startup not found")
    existing = db.scalar(select(PilotInvitation).where(PilotInvitation.challenge_id == challenge_id, PilotInvitation.startup_id == startup_id, PilotInvitation.status.in_(["INVITED", "CLARIFICATION_REQUESTED"])))
    if existing is not None:
        raise HTTPException(409, "An invitation is already awaiting this startup's response")
    startup_user = startup_account(startup, db)
    if startup_user is None:
        raise HTTPException(409, "This startup has no provisioned pilot account")
    invitation = PilotInvitation(challenge_id=challenge_id, startup_id=startup_id, government_user_id=user.id, startup_user_id=startup_user.id, message=payload.message.strip())
    db.add(invitation)
    db.flush()
    record_activity(db, "INVITATION_SENT", f"Pilot invitation sent to {startup.startup_name}", challenge_id=challenge_id, startup_id=startup.id)
    notification = Notification(recipient_user_id=startup_user.id, type="PILOT_INVITATION", title="New Government Pilot Invitation", message=f"{challenge.department} has invited {startup.startup_name} to participate in the {challenge.title} pilot.", related_entity_id=invitation.id)
    db.add(notification)
    db.commit()
    db.refresh(invitation)
    db.refresh(notification)
    await notify_connected_user(notification)
    return invitation_json(invitation, db)


@app.get("/api/pilot-invitations")
def list_invitations(db: Session = Depends(get_db), user: User = Depends(authenticated_user)) -> list[dict]:
    if user.role == "government":
        query = select(PilotInvitation).where(PilotInvitation.government_user_id == user.id)
    else:
        query = select(PilotInvitation).where(PilotInvitation.startup_user_id == user.id)
    return [invitation_json(item, db) for item in db.scalars(query.order_by(PilotInvitation.created_at.desc())).all()]


@app.get("/api/pilot-invitations/{invitation_id}")
def get_invitation(invitation_id: int, db: Session = Depends(get_db), user: User = Depends(authenticated_user)) -> dict:
    item = db.get(PilotInvitation, invitation_id)
    if item is None or user.id not in {item.government_user_id, item.startup_user_id}:
        raise HTTPException(404, "Invitation not found")
    return invitation_json(item, db)


async def respond_to_invitation(invitation_id: int, status: str, payload: InvitationResponseInput, db: Session, user: User) -> dict:
    invitation = db.get(PilotInvitation, invitation_id)
    if invitation is None or invitation.startup_user_id != user.id:
        raise HTTPException(404, "Invitation not found")
    if invitation.status not in {"INVITED", "CLARIFICATION_REQUESTED"}:
        raise HTTPException(409, "This invitation has already been resolved")
    invitation.status = status
    invitation.response_comment = payload.comment.strip()
    invitation.responded_at = datetime.utcnow()
    challenge = db.get(Challenge, invitation.challenge_id)
    startup = db.get(Startup, invitation.startup_id)
    if status == "ACCEPTED":
        if invitation.pilot_id is None:
            pilot = Pilot(challenge_id=invitation.challenge_id, startup_id=invitation.startup_id, location=challenge.location, budget=challenge.budget, start_date=date.today(), end_date=date.today() + timedelta(days=challenge.pilot_duration), status="CONFIRMED")
            db.add(pilot)
            db.flush()
            invitation.pilot_id = pilot.id
        event = "INVITATION_ACCEPTED"
        title = "Startup Accepted"
        message = f"{startup.startup_name} accepted your pilot invitation."
    elif status == "DECLINED":
        event = "INVITATION_DECLINED"
        title = "Startup Declined"
        message = f"{startup.startup_name} declined your pilot invitation."
    else:
        event = "CLARIFICATION_REQUESTED"
        title = "Clarification Requested"
        message = f"{startup.startup_name} requested clarification on your pilot invitation."
    record_activity(db, event, message, challenge_id=invitation.challenge_id, pilot_id=invitation.pilot_id, startup_id=invitation.startup_id)
    notification = Notification(recipient_user_id=invitation.government_user_id, type=event, title=title, message=message, related_entity_id=invitation.id)
    db.add(notification)
    db.commit()
    db.refresh(notification)
    await notify_connected_user(notification)
    return invitation_json(invitation, db)


@app.post("/api/pilot-invitations/{invitation_id}/accept")
async def accept_invitation(invitation_id: int, db: Session = Depends(get_db), user: User = Depends(authenticated_user), _: str = Depends(require_role("pilot"))) -> dict:
    return await respond_to_invitation(invitation_id, "ACCEPTED", InvitationResponseInput(), db, user)


@app.post("/api/pilot-invitations/{invitation_id}/decline")
async def decline_invitation(invitation_id: int, payload: InvitationResponseInput, db: Session = Depends(get_db), user: User = Depends(authenticated_user), _: str = Depends(require_role("pilot"))) -> dict:
    return await respond_to_invitation(invitation_id, "DECLINED", payload, db, user)


@app.post("/api/pilot-invitations/{invitation_id}/clarification")
async def clarify_invitation(invitation_id: int, payload: InvitationResponseInput, db: Session = Depends(get_db), user: User = Depends(authenticated_user), _: str = Depends(require_role("pilot"))) -> dict:
    if not payload.comment.strip():
        raise HTTPException(400, "A clarification question is required")
    return await respond_to_invitation(invitation_id, "CLARIFICATION_REQUESTED", payload, db, user)


@app.post("/api/pilot-invitations/{invitation_id}/clarification-response")
async def respond_to_clarification(invitation_id: int, payload: GovernmentResponseInput, db: Session = Depends(get_db), user: User = Depends(authenticated_user), _: str = Depends(require_role("government"))) -> dict:
    invitation = db.get(PilotInvitation, invitation_id)
    if invitation is None or invitation.government_user_id != user.id:
        raise HTTPException(404, "Invitation not found")
    if invitation.status != "CLARIFICATION_REQUESTED":
        raise HTTPException(409, "This invitation is not awaiting clarification")
    invitation.government_response = payload.message.strip()
    startup = db.get(Startup, invitation.startup_id)
    notification = Notification(recipient_user_id=invitation.startup_user_id, type="PILOT_INVITATION_CLARIFICATION_RESPONSE", title="Government Responded to Your Clarification", message=invitation.government_response, related_entity_id=invitation.id)
    db.add(notification)
    record_activity(db, "CLARIFICATION_RESPONSE_SENT", f"Clarification response sent to {startup.startup_name if startup else 'startup'}", challenge_id=invitation.challenge_id, pilot_id=invitation.pilot_id, startup_id=invitation.startup_id)
    db.commit()
    db.refresh(notification)
    await notify_connected_user(notification)
    return invitation_json(invitation, db)


def evidence_json(item: Evidence) -> dict:
    return {"id": item.id, "pilot_id": item.pilot_id, "checkpoint_id": item.checkpoint_id, "uploaded_by": item.uploaded_by, "file_name": item.file_name, "file_type": item.file_type, "file_size": item.file_size, "storage_reference": item.storage_reference, "description": item.description, "evidence_category": item.evidence_category, "uploaded_at": item.uploaded_at, "submission_status": item.submission_status, "submitted_by": item.submitted_by, "submitted_at": item.submitted_at, "verification_status": item.verification_status, "reviewed_by": item.reviewed_by, "reviewed_at": item.reviewed_at, "reviewer_comments": item.reviewer_comments}


def refresh_checkpoint_review(checkpoint: Checkpoint, db: Session) -> None:
    evidence = db.scalars(select(Evidence).where(Evidence.pilot_id == checkpoint.pilot_id, Evidence.checkpoint_id == checkpoint.id)).all()
    required = checkpoint.required_evidence_count or 0
    verified = sum(item.verification_status == "VERIFIED" for item in evidence)
    pending = sum(item.submission_status == "PENDING_GOVERNMENT_REVIEW" and item.verification_status == "PENDING" for item in evidence)
    clarification = any(item.verification_status == "CLARIFICATION_REQUIRED" for item in evidence)
    rejected = any(item.verification_status == "REJECTED" for item in evidence)
    if required == 0:
        return
    if verified >= required:
        checkpoint.status = "COMPLETED"
        checkpoint.verification_status = "VERIFIED"
        checkpoint.completed_at = checkpoint.completed_at or datetime.utcnow()
    elif pending:
        checkpoint.status = "SUBMITTED"
        checkpoint.verification_status = "PENDING"
    elif clarification or rejected:
        checkpoint.status = "NEEDS_CORRECTION"
        checkpoint.verification_status = "CLARIFICATION_REQUIRED" if clarification else "REJECTED"


def advance_after_checkpoint_review(checkpoint: Checkpoint, pilot: Pilot, db: Session, now: datetime) -> None:
    if checkpoint.status != "COMPLETED":
        return
    checkpoint.verified_at = checkpoint.verified_at or now
    next_checkpoint = db.scalar(select(Checkpoint).where(Checkpoint.pilot_id == pilot.id, Checkpoint.checkpoint_number > checkpoint.checkpoint_number).order_by(Checkpoint.checkpoint_number))
    if next_checkpoint is not None and next_checkpoint.status == "UPCOMING":
        next_checkpoint.status = "IN_PROGRESS"
        next_checkpoint.started_at = next_checkpoint.started_at or now
    remaining = db.scalar(select(func.count(Checkpoint.id)).where(Checkpoint.pilot_id == pilot.id, Checkpoint.status.notin_(["COMPLETED", "VERIFIED"]))) or 0
    if remaining == 0:
        pilot.status = "COMPLETED"
        challenge = db.get(Challenge, pilot.challenge_id)
        if challenge is not None:
            challenge.status = "COMPLETED"


@app.get("/")
def health() -> dict[str, str]:
    return {"message": "GOVINNOVATE AI Backend Running"}


@app.get("/health")
def readiness() -> dict[str, str]:
    return {"status": "ok"}


def user_json(user: User) -> dict:
    return {"id": user.id, "external_id": user.external_id, "full_name": user.full_name, "email": user.email, "role": user.role, "is_demo": user.is_demo}


@app.post("/api/auth/signup")
def signup(payload: SignupInput, db: Session = Depends(get_db)) -> dict:
    raise HTTPException(403, "Prototype accounts are provisioned in the credential datasets")


@app.post("/api/auth/login")
def login(payload: LoginInput, request: Request, db: Session = Depends(get_db)) -> dict:
    normalized_email = payload.email.strip().lower()
    check_login_rate_limit(request, normalized_email)

    existing_user = db.scalar(select(User).where(User.email == normalized_email))
    if existing_user is not None and existing_user.password_hash:
        if not existing_user.is_active or not password_matches(payload.password, existing_user.password_hash):
            record_login_failure(request, normalized_email)
            raise HTTPException(401, "Invalid email or password")
        clear_login_failures(request, normalized_email)
        return {"user": user_json(existing_user), "token": create_token(existing_user)}

    credential = find_credential(normalized_email, payload.password)
    if credential is None:
        record_login_failure(request, normalized_email)
        raise HTTPException(401, "Invalid email or password")

    user = existing_user
    if user is None:
        user = User(
            external_id=credential["external_id"],
            full_name=credential["full_name"],
            email=credential["email"],
            password_hash=password_hash(payload.password),
            role=credential["role"],
        )
        db.add(user)
    else:
        user.external_id = credential["external_id"]
        user.full_name = credential["full_name"]
        user.role = credential["role"]
        user.password_hash = password_hash(payload.password)
        user.is_active = True
    db.commit()
    db.refresh(user)
    clear_login_failures(request, normalized_email)
    return {"user": user_json(user), "token": create_token(user)}


@app.post("/api/auth/demo")
def start_demo() -> dict:
    if not DEMO_ACCESS_ENABLED:
        raise HTTPException(404, "Demo access is not enabled")
    if AUTH_SECRET == "development-only-change-this-secret" or len(AUTH_SECRET) < 32:
        raise HTTPException(503, "Demo access requires a strong GOVINNOVATE_AUTH_SECRET")
    demo_user = User(id=0, external_id="DEMO", full_name="Demo Visitor", email="demo@govinnovate.local", password_hash="", role="government", is_active=True)
    demo_user.__dict__["_is_demo"] = True
    return {"user": user_json(demo_user), "token": create_demo_token()}


@app.get("/api/auth/me")
def me(user: User = Depends(authenticated_user)) -> dict:
    return user_json(user)


@app.post("/api/auth/logout")
def logout(authorization: str | None = Header(default=None), db: Session = Depends(get_db), user: User = Depends(authenticated_user)) -> dict[str, bool]:
    if not user.is_demo:
        try:
            _, expires_at, jti = decode_bearer_token(authorization)
            if jti and db.scalar(select(RevokedToken.id).where(RevokedToken.jti == jti)) is None:
                db.add(RevokedToken(jti=jti, user_id=user.id, expires_at=datetime.utcfromtimestamp(expires_at)))
                db.commit()
        except ValueError:
            pass
    return {"logged_out": True}


@app.post("/api/auth/forgot-password")
def forgot_password(payload: ForgotPasswordInput, db: Session = Depends(get_db)) -> dict:
    user = db.scalar(select(User).where(User.email == payload.email.strip().lower()))
    if user is not None and user.is_active:
        now = datetime.utcnow()
        for existing_reset in db.scalars(select(PasswordResetToken).where(PasswordResetToken.user_id == user.id, PasswordResetToken.used_at.is_(None))):
            existing_reset.used_at = now
        raw_token = secrets.token_urlsafe(32)
        reset = PasswordResetToken(
            user_id=user.id,
            token=hash_reset_token(raw_token),
            expires_at=now + timedelta(hours=1),
        )
        db.add(reset)
        db.commit()
        try:
            send_password_reset_email(user.email, raw_token)
        except Exception:
            # Never leak reset tokens or SMTP errors in logs/responses.
            pass
    return {"message": "If the account exists, reset instructions have been issued."}


@app.post("/api/auth/reset-password")
def reset_password(payload: ResetPasswordInput, db: Session = Depends(get_db)) -> dict[str, bool]:
    hashed = hash_reset_token(payload.token.strip())
    reset = db.scalar(select(PasswordResetToken).where(PasswordResetToken.token == hashed, PasswordResetToken.used_at.is_(None)))
    if reset is None or reset.expires_at < datetime.utcnow():
        raise HTTPException(400, "Invalid or expired reset token")
    user = db.get(User, reset.user_id)
    if user is None or not user.is_active:
        raise HTTPException(400, "Invalid or expired reset token")
    user.password_hash = password_hash(payload.password)
    user.token_version = (user.token_version or 1) + 1
    reset.used_at = datetime.utcnow()
    db.commit()
    return {"reset": True}


@app.get("/api/session")
def session(user: User = Depends(authenticated_user)) -> dict:
    return user_json(user)


def _government_challenge_filter(user: User):
    if user.is_demo:
        return True
    return or_(Challenge.owner_user_id == user.id, Challenge.owner_user_id.is_(None))


def _scoped_activities_query(user: User, db: Session):
    if user.role == "government":
        if user.is_demo:
            return select(Activity).order_by(Activity.created_at.desc())
        owned_challenges = select(Challenge.id).where(_government_challenge_filter(user))
        owned_pilots = select(Pilot.id).where(Pilot.challenge_id.in_(owned_challenges))
        return select(Activity).where(
            or_(
                Activity.challenge_id.in_(owned_challenges),
                Activity.pilot_id.in_(owned_pilots),
            )
        ).order_by(Activity.created_at.desc())

    assigned_pilots = select(PilotInvitation.pilot_id).where(
        PilotInvitation.startup_user_id == user.id,
        PilotInvitation.pilot_id.is_not(None),
    )
    owned_startups = select(Startup.id).where(Startup.startup_user_external_id == user.external_id)
    return select(Activity).where(
        or_(
            Activity.pilot_id.in_(assigned_pilots),
            Activity.startup_id.in_(owned_startups),
        )
    ).order_by(Activity.created_at.desc())


@app.get("/api/dashboard")
def dashboard(db: Session = Depends(get_db), user: User = Depends(authenticated_user), _: str = Depends(require_role("government"))) -> dict[str, int]:
    challenge_filter = _government_challenge_filter(user)
    valid_startups = select(Startup.id).where(Startup.startup_id != "ST-0001", ~Startup.startup_name.ilike("HealthSystems%"))
    visible_pilots = (
        select(Pilot.id)
        .join(Challenge, Pilot.challenge_id == Challenge.id)
        .join(Startup, Pilot.startup_id == Startup.id)
        .where(~Startup.startup_name.ilike("HealthSystems%"), Startup.startup_id != "ST-0001", Pilot.status == "ACTIVE", challenge_filter)
    )
    successful_pilots = (
        select(Pilot.id)
        .join(Challenge, Pilot.challenge_id == Challenge.id)
        .join(Evaluation, Evaluation.pilot_id == Pilot.id)
        .join(Startup, Pilot.startup_id == Startup.id)
        .where(Evaluation.decision == "SCALE_UP", Startup.startup_id != "ST-0001", ~Startup.startup_name.ilike("HealthSystems%"), challenge_filter)
    )
    return {
        "active_challenges": db.scalar(select(func.count(Challenge.id)).where(Challenge.status.in_(["PUBLISHED", "PILOT_ACTIVE"]), challenge_filter)) or 0,
        "startups_in_database": db.scalar(select(func.count()).select_from(valid_startups.subquery())) or 0,
        "active_pilots": db.scalar(select(func.count()).select_from(visible_pilots.subquery())) or 0,
        "successful_pilots": db.scalar(select(func.count(func.distinct(successful_pilots.subquery().c.id)))) or 0,
    }


@app.get("/api/dashboard/activities")
def dashboard_activities(db: Session = Depends(get_db), user: User = Depends(authenticated_user), _: str = Depends(require_role("government"))) -> list[dict]:
    return [{"id": item.id, "event_type": item.activity_type, "message": item.title or item.description, "challenge_id": item.challenge_id, "pilot_id": item.pilot_id, "created_at": item.created_at} for item in db.scalars(_scoped_activities_query(user, db).limit(10))]


@app.get("/api/settings")
def get_settings(db: Session = Depends(get_db), user: User = Depends(authenticated_user)) -> dict:
    settings = db.scalar(select(UserSettings).where(UserSettings.user_id == user.id))
    if settings is None:
        settings = UserSettings(user_id=user.id)
        db.add(settings)
        db.commit()
        db.refresh(settings)
    return {"user": user_json(user), **{column.name: getattr(settings, column.name) for column in UserSettings.__table__.columns if column.name not in {"id", "user_id"}}}


@app.put("/api/settings")
def update_settings(payload: dict, db: Session = Depends(get_db), user: User = Depends(authenticated_user)) -> dict:
    if payload.get("theme", "system") not in {"light", "dark", "system"}:
        raise HTTPException(400, "Theme must be light, dark, or system")
    if payload.get("dashboard_view", "cards") not in {"cards", "list"}:
        raise HTTPException(400, "Dashboard view must be cards or list")
    profile = payload.get("profile")
    if isinstance(profile, dict) and isinstance(profile.get("full_name"), str):
        full_name = profile["full_name"].strip()
        if len(full_name) < 2:
            raise HTTPException(400, "Full name must contain at least 2 characters")
        user.full_name = full_name
    settings = db.scalar(select(UserSettings).where(UserSettings.user_id == user.id))
    if settings is None:
        settings = UserSettings(user_id=user.id)
        db.add(settings)
    editable = {column.name for column in UserSettings.__table__.columns} - {"id", "user_id"}
    for key, value in payload.items():
        if key in editable:
            setattr(settings, key, value)
    db.commit()
    db.refresh(settings)
    return {"user": user_json(user), **{column.name: getattr(settings, column.name) for column in UserSettings.__table__.columns if column.name not in {"id", "user_id"}}}


@app.post("/api/auth/change-password")
def change_password(payload: ChangePasswordInput, db: Session = Depends(get_db), user: User = Depends(authenticated_user)) -> dict[str, bool]:
    if not password_matches(payload.current_password, user.password_hash):
        raise HTTPException(400, "Current password is incorrect")
    user.password_hash = password_hash(payload.new_password)
    user.token_version = (user.token_version or 1) + 1
    db.commit()
    return {"changed": True}


@app.get("/api/settings/activity")
def settings_activity(db: Session = Depends(get_db), user: User = Depends(authenticated_user)) -> list[dict]:
    return [{"id": item.id, "action": item.activity_type, "message": item.title or item.description, "pilot_id": item.pilot_id, "challenge_id": item.challenge_id, "timestamp": item.created_at} for item in db.scalars(_scoped_activities_query(user, db).limit(50))]


@app.get("/api/startups")
def list_startups(funding_stage: str | None = None, technology: str | None = None, industry: str | None = None, pilot_ready: bool | None = None, db: Session = Depends(get_db), user: User = Depends(authenticated_user)) -> list[dict]:
    query = select(Startup).where(Startup.startup_id != "ST-0001").where(~Startup.startup_name.ilike("HealthSystems%"))
    if user.role in {"pilot", "startup"}:
        query = query.where(Startup.startup_user_external_id == user.external_id)
    elif user.role != "government":
        raise HTTPException(403, "Access denied")
    query = query.order_by(Startup.startup_name)
    if funding_stage:
        query = query.where(Startup.funding_stage == funding_stage)
    if technology:
        query = query.where(Startup.technologies.ilike(f"%{technology}%"))
    if industry:
        query = query.where(Startup.industry.ilike(f"%{industry}%"))
    if pilot_ready is not None:
        query = query.where(Startup.pilot_ready == pilot_ready)
    return [startup_json(startup) for startup in db.scalars(query) if not is_hidden_demo_startup(startup)]


@app.get("/api/startups/{startup_id}")
def get_startup(startup_id: str, db: Session = Depends(get_db), user: User = Depends(authenticated_user)) -> dict:
    startup = db.scalar(select(Startup).where(Startup.startup_id == startup_id))
    if startup is None or is_hidden_demo_startup(startup):
        raise HTTPException(404, "Startup not found")
    if user.role in {"pilot", "startup"} and startup.startup_user_external_id != user.external_id:
        raise HTTPException(403, "You do not have access to this startup profile")
    if user.role not in {"government", "pilot", "startup"}:
        raise HTTPException(403, "Access denied")
    return startup_json(startup)


@app.post("/api/challenges/analyze")
def analyze_challenge(payload: ChallengeInput, _: str = Depends(require_role("government"))) -> dict:
    try:
        raw_analysis = run_ai_analysis(payload.model_dump())
        analysis = {**raw_analysis, "ai_generated": raw_analysis.get("analysis_mode") == "ai"}
        objectives = analysis.get("objectives", [])
        if isinstance(objectives, str):
            analysis["objectives"] = [objectives]
        if "problem_profile" not in analysis or not isinstance(analysis["problem_profile"], dict):
            analysis["problem_profile"] = {}
        suggestions = analysis.get("suggested_kpis", [])
        if isinstance(suggestions, dict):
            normalized = []
            for name, value in suggestions.items():
                details = value if isinstance(value, dict) else {}
                normalized.append({"name": details.get("name", name), **details, "approved": False})
            analysis["suggested_kpis"] = normalized
        elif isinstance(suggestions, list):
            analysis["suggested_kpis"] = [{**item, "approved": False} for item in suggestions if isinstance(item, dict)]
        else:
            analysis["suggested_kpis"] = []
        return analysis
    except Exception as error:
        raise HTTPException(502, "AI analysis service is unavailable") from error


@app.post("/api/challenges")
def create_challenge(payload: ChallengeCreate, db: Session = Depends(get_db), user: User = Depends(authenticated_user), _: str = Depends(require_role("government"))) -> dict:
    challenge = Challenge(**payload.model_dump(exclude={"kpis", "tags"}), owner_user_id=user.id)
    db.add(challenge)
    db.flush()
    for item in payload.kpis:
        db.add(KPI(challenge_id=challenge.id, **item.model_dump()))
    record_activity(db, "CHALLENGE_CREATED", f"Challenge created: {challenge.title}", challenge_id=challenge.id)
    db.commit()
    db.refresh(challenge)
    return {"id": challenge.id, "title": challenge.title, "status": challenge.status, "kpis": [{"id": kpi.id, "name": kpi.name, "approved": kpi.approved} for kpi in challenge.kpis]}


@app.put("/api/challenges/{challenge_id}")
def update_challenge(challenge_id: int, payload: ChallengeCreate, db: Session = Depends(get_db), user: User = Depends(authenticated_user), _: str = Depends(require_role("government"))) -> dict:
    challenge = assert_challenge_access(challenge_id, user, db)
    for key, value in payload.model_dump(exclude={"kpis", "tags"}).items():
        setattr(challenge, key, value)
    for kpi in list(challenge.kpis):
        db.delete(kpi)
    db.flush()
    for item in payload.kpis:
        db.add(KPI(challenge_id=challenge.id, **item.model_dump()))
    db.commit()
    db.refresh(challenge)
    return {"id": challenge.id, "title": challenge.title, "status": challenge.status, "kpis": [{"id": kpi.id, "name": kpi.name, "approved": kpi.approved} for kpi in challenge.kpis]}


@app.delete("/api/challenges/{challenge_id}")
def delete_challenge(challenge_id: int, db: Session = Depends(get_db), user: User = Depends(authenticated_user), _: str = Depends(require_role("government"))) -> dict[str, object]:
    challenge = assert_challenge_access(challenge_id, user, db)
    if challenge.status != "DRAFT" and not (challenge.status == "PUBLISHED" and challenge.pilot_duration <= 7):
        raise HTTPException(409, "Only draft or short-duration published challenges can be deleted")
    db.execute(delete(Approval).where(Approval.challenge_id == challenge_id))
    db.delete(challenge)
    db.commit()
    return {"id": challenge_id, "deleted": True}


@app.get("/api/challenges")
def list_challenges(db: Session = Depends(get_db), user: User = Depends(authenticated_user), _: str = Depends(require_role("government"))) -> list[dict]:
    challenges = []
    for item in db.scalars(select(Challenge).where(_government_challenge_filter(user)).order_by(Challenge.created_at.desc())):
        challenges.append({"id": item.id, "title": item.title, "problem_description": item.problem_description, "department": item.department, "location": item.location, "status": item.status, "budget": item.budget, "pilot_duration": item.pilot_duration, "ai_generated": item.ai_generated, "created_at": item.created_at, "pilot_count": db.scalar(select(func.count(Pilot.id)).where(Pilot.challenge_id == item.id)) or 0})
    return challenges


@app.get("/api/challenges/{challenge_id}")
def get_challenge(challenge_id: int, db: Session = Depends(get_db), user: User = Depends(authenticated_user), _: str = Depends(require_role("government"))) -> dict:
    challenge = assert_challenge_access(challenge_id, user, db)
    return {"id": challenge.id, "title": challenge.title, "problem_description": challenge.problem_description, "objectives": challenge.objectives, "department": challenge.department, "location": challenge.location, "expected_outcome": challenge.expected_outcome, "budget": challenge.budget, "pilot_duration": challenge.pilot_duration, "status": challenge.status, "ai_generated": challenge.ai_generated, "kpis": [{key: getattr(kpi, key) for key in ("id", "name", "description", "direction", "unit", "baseline", "baseline_period", "baseline_source", "baseline_verified", "baseline_unavailable", "target", "measurement_method", "time_period", "approved")} for kpi in challenge.kpis]}


@app.get("/api/challenges/{challenge_id}/readiness")
def readiness(challenge_id: int, db: Session = Depends(get_db), user: User = Depends(authenticated_user), _: str = Depends(require_role("government"))) -> dict:
    challenge = assert_challenge_access(challenge_id, user, db)
    approvals = {item.approval_type: item.status == "APPROVED" for item in db.scalars(select(Approval).where(Approval.challenge_id == challenge_id))}
    checks = [{"key": "problem", "label": "Problem statement is clear and specific", "done": bool(challenge.problem_description.strip())}, {"key": "kpis", "label": "KPIs are defined and approved", "done": bool(challenge.kpis) and all(kpi.approved for kpi in challenge.kpis)}, {"key": "evaluation", "label": "Evaluation criteria finalized", "done": bool(challenge.expected_outcome.strip())}, {"key": "budget", "label": "Budget approved", "done": approvals.get("BUDGET", False)}, {"key": "scope", "label": "Pilot location and scope defined", "done": bool(challenge.location.strip())}, {"key": "legal", "label": "Legal compliance approved", "done": approvals.get("LEGAL", False)}, {"key": "ipr_data", "label": "IPR/data terms defined", "done": approvals.get("IPR_DATA", False)}, {"key": "stakeholder", "label": "Stakeholder sign-off obtained", "done": approvals.get("STAKEHOLDER", False)}, {"key": "review_board", "label": "Internal review board approval", "done": approvals.get("REVIEW_BOARD", False)}]
    completed = sum(item["done"] for item in checks)
    return {"completed": completed, "total": len(checks), "can_publish": completed == len(checks), "items": checks}


@app.post("/api/challenges/{challenge_id}/approvals")
def update_approval(challenge_id: int, payload: ApprovalInput, db: Session = Depends(get_db), user: User = Depends(authenticated_user), _: str = Depends(require_role("government"))) -> dict:
    assert_challenge_access(challenge_id, user, db)
    approval = db.scalar(select(Approval).where(Approval.challenge_id == challenge_id, Approval.approval_type == payload.approval_type))
    if approval is None:
        approval = Approval(challenge_id=challenge_id, approval_type=payload.approval_type)
        db.add(approval)
    approval.status = payload.status
    approval.approved_by = payload.approved_by
    approval.comments = payload.comments
    approval.approved_at = datetime.utcnow() if payload.status == "APPROVED" else None
    db.commit()
    return {"id": approval.id, "approval_type": approval.approval_type, "status": approval.status}


@app.post("/api/challenges/{challenge_id}/kpis/{kpi_id}/approve")
def approve_kpi(challenge_id: int, kpi_id: int, db: Session = Depends(get_db), user: User = Depends(authenticated_user), _: str = Depends(require_role("government"))) -> dict:
    assert_challenge_access(challenge_id, user, db)
    kpi = db.scalar(select(KPI).where(KPI.id == kpi_id, KPI.challenge_id == challenge_id))
    if kpi is None:
        raise HTTPException(404, "KPI not found")
    kpi.approved = True
    db.commit()
    return {"id": kpi.id, "approved": kpi.approved}


@app.post("/api/challenges/{challenge_id}/startup-selection")
def select_startup(challenge_id: int, startup_id: int = Query(...), db: Session = Depends(get_db), user: User = Depends(authenticated_user), _: str = Depends(require_role("government"))) -> dict:
    challenge = assert_challenge_access(challenge_id, user, db)
    startup = db.get(Startup, startup_id)
    if startup is None or is_hidden_demo_startup(startup):
        raise HTTPException(404, "Startup not found")
    selection = db.scalar(select(StartupSelection).where(StartupSelection.challenge_id == challenge_id))
    if selection is None:
        selection = StartupSelection(challenge_id=challenge_id, startup_id=startup_id)
        db.add(selection)
    else:
        selection.startup_id = startup_id
        selection.status = "SELECTED"
        selection.selected_at = datetime.utcnow()
    record_activity(db, "STARTUP_SELECTED", f"Startup selected for challenge: {challenge.title}", challenge_id=challenge_id, startup_id=startup.id)
    db.commit()
    return {"id": selection.id, "challenge_id": challenge_id, "startup_id": startup_id, "status": selection.status, "selected_at": selection.selected_at}


@app.post("/api/challenges/{challenge_id}/publish")
def publish_challenge(challenge_id: int, db: Session = Depends(get_db), user: User = Depends(authenticated_user), _: str = Depends(require_role("government"))) -> dict:
    challenge = assert_challenge_access(challenge_id, user, db)
    readiness_result = readiness(challenge_id, db, user)
    if not readiness_result["can_publish"]:
        raise HTTPException(409, "Challenge is not ready to publish")
    challenge.status = "PUBLISHED"
    record_activity(db, "CHALLENGE_PUBLISHED", f"Challenge published: {challenge.title}", challenge_id=challenge.id)
    db.commit()
    return {"id": challenge.id, "status": challenge.status}


@app.get("/api/challenges/{challenge_id}/matches")
def matches(challenge_id: int, minimum_score: float = Query(MIN_RECOMMENDATION_SCORE, ge=0, le=100), funding_stage: str | None = None, technology: str | None = None, industry: str | None = None, pilot_ready: bool | None = None, use_ai: bool = True, db: Session = Depends(get_db), user: User = Depends(authenticated_user), _: str = Depends(require_role("government"))) -> dict:
    challenge = assert_challenge_access(challenge_id, user, db)
    all_startups = list(db.scalars(select(Startup).where(Startup.startup_id != "ST-0001", ~Startup.startup_name.ilike("HealthSystems%"))))
    filtered_startups = []
    for startup in all_startups:
        if funding_stage and startup.funding_stage != funding_stage:
            continue
        if technology and technology.lower() not in startup.technologies.lower():
            continue
        if industry and industry.lower() not in startup.industry.lower():
            continue
        if pilot_ready is not None and startup.pilot_ready != pilot_ready:
            continue
        filtered_startups.append(startup)

    ranking = rank_startups(challenge, all_startups, filtered_startups, minimum_score, use_ai=use_ai)
    results = [{"startup": startup_json(startup), **result} for startup, result in ranking["ranked"]]
    db.execute(delete(StartupMatch).where(StartupMatch.challenge_id == challenge_id))
    for item in results:
        breakdown = item["score_breakdown"]
        db.add(StartupMatch(challenge_id=challenge_id, startup_id=item["startup"]["id"], ai_match_score=item["ai_match_score"], problem_fit=breakdown["problem_domain"], technology_fit=breakdown["technology"], pilot_readiness=breakdown["pilot_readiness"], government_experience=breakdown["government_experience"], security=item["security"], cost_feasibility=breakdown["budget"], scalability=breakdown["scalability"], explanation=item["explanation"]))
    db.commit()
    recommended_startups = [item for item in results if item["ai_match_score"] >= 80]
    partial_matches = [item for item in results if item["ai_match_score"] < 80]
    coverage = database_coverage(challenge, all_startups)
    if recommended_startups:
        status = "MATCH_FOUND"
        next_action = "SELECT_STARTUP"
        message = "Suitable startups found in the current GOVINNOVATE startup database."
    elif partial_matches:
        status = "PARTIAL_MATCH"
        next_action = "REVIEW_PARTIAL_MATCHES"
        message = "No strong match found, but some startups have partially relevant documented capabilities."
    else:
        status = "NO_MATCH"
        next_action = "EXPAND_STARTUP_DATABASE"
        message = "No suitable startup found in the current GOVINNOVATE startup database."
    return {
        "status": status,
        "message": message,
        "matching_mode": ranking["matching_mode"],
        "matching_engine": ranking["matching_engine"],
        "fallback_reason": ranking["fallback_reason"],
        "problem_domain": sorted(_extract_required_domains(challenge)),
        "required_capabilities": coverage["required_capabilities"],
        "database_coverage_percentage": coverage["database_coverage_percentage"],
        "recommended_startups": recommended_startups,
        "partial_matches": partial_matches,
        "next_action": next_action,
    }


@app.post("/api/pilots")
def create_pilot(payload: PilotInput, db: Session = Depends(get_db), user: User = Depends(authenticated_user), _: str = Depends(require_role("government"))) -> dict:
    challenge = assert_challenge_access(payload.challenge_id, user, db)
    startup = db.get(Startup, payload.startup_id)
    if startup is None or is_hidden_demo_startup(startup):
        raise HTTPException(404, "Challenge or startup not found")
    accepted = db.scalar(select(PilotInvitation).where(PilotInvitation.challenge_id == payload.challenge_id, PilotInvitation.startup_id == payload.startup_id, PilotInvitation.status == "ACCEPTED"))
    if accepted is None:
        raise HTTPException(409, "The startup must accept a pilot invitation before a pilot can be created")
    if accepted.pilot_id is not None:
        pilot = db.get(Pilot, accepted.pilot_id)
        if pilot is not None:
            return {"id": pilot.id, "challenge_id": pilot.challenge_id, "startup_id": pilot.startup_id, "start_date": pilot.start_date, "end_date": pilot.end_date, "status": pilot.status, "progress_percentage": pilot.progress_percentage, "milestones_completed": pilot.milestones_completed, "total_milestones": pilot.total_milestones, "issues_flagged": pilot.issues_flagged}
    if not challenge.kpis:
        raise HTTPException(409, "Pilot requires at least one configured KPI")
    pilot = Pilot(challenge_id=payload.challenge_id, startup_id=payload.startup_id, location=payload.location, budget=payload.budget, start_date=payload.start_date, end_date=payload.start_date + timedelta(days=payload.duration), status="CONFIRMED", current_day=0, progress_percentage=0)
    db.add(pilot)
    db.flush()
    ensure_pilot_checkpoints(pilot, db)
    for name in ("Deployment", "Operational Testing", "KPI Measurement", "Validation"):
        db.add(Milestone(pilot_id=pilot.id, name=name, status="PENDING"))
    db.flush()
    refresh_issues(pilot.id, db)
    accepted.pilot_id = pilot.id
    record_activity(db, "PILOT_CONFIRMED", f"Pilot confirmed for challenge: {challenge.title}", challenge_id=pilot.challenge_id, pilot_id=pilot.id)
    db.commit()
    db.refresh(pilot)
    return {"id": pilot.id, "challenge_id": pilot.challenge_id, "startup_id": pilot.startup_id, "start_date": pilot.start_date, "end_date": pilot.end_date, "status": pilot.status, "progress_percentage": pilot.progress_percentage, "milestones_completed": pilot.milestones_completed, "total_milestones": pilot.total_milestones, "issues_flagged": pilot.issues_flagged}


@app.post("/api/pilots/{pilot_id}/start")
def start_pilot(pilot_id: int, db: Session = Depends(get_db), user: User = Depends(authenticated_user), _: str = Depends(require_role("pilot"))) -> dict:
    pilot = assert_pilot_access(pilot_id, user, db)
    if pilot.status == "STOPPED":
        raise HTTPException(409, "A stopped pilot cannot be started")
    if pilot.status not in {"CONFIRMED", "NOT_STARTED", "ACTIVE"}:
        raise HTTPException(409, "This pilot is not confirmed for launch")
    pilot.status = "ACTIVE"
    ensure_pilot_checkpoints(pilot, db)
    if not db.scalar(select(Milestone).where(Milestone.pilot_id == pilot.id)):
        for name in ("Deployment", "Operational Testing", "KPI Measurement", "Validation"):
            db.add(Milestone(pilot_id=pilot.id, name=name, status="PENDING"))
    challenge = db.get(Challenge, pilot.challenge_id)
    if challenge is not None:
        challenge.status = "PILOT_ACTIVE"
    pilot.end_date = pilot.start_date + timedelta(days=max((pilot.end_date - pilot.start_date).days, 1))
    record_activity(db, "PILOT_STARTED", f"Pilot started for challenge #{pilot.challenge_id}", challenge_id=pilot.challenge_id, pilot_id=pilot.id)
    db.commit()
    return _pilot_summary_json(pilot, db)


@app.get("/api/pilots")
def list_pilots(db: Session = Depends(get_db), user: User = Depends(authenticated_user)) -> list[dict]:
    pilot_query = (
        select(Pilot)
        .join(Challenge, Pilot.challenge_id == Challenge.id)
        .join(Startup, Pilot.startup_id == Startup.id)
        .where(Startup.startup_id != "ST-0001")
        .where(~Startup.startup_name.ilike("HealthSystems%"))
    )
    if user.role in {"pilot", "startup"}:
        pilot_query = pilot_query.where(Pilot.id.in_(select(PilotInvitation.pilot_id).where(PilotInvitation.startup_user_id == user.id, PilotInvitation.pilot_id.is_not(None))))
    elif user.role == "government":
        pilot_query = pilot_query.where(_government_challenge_filter(user))
    else:
        raise HTTPException(403, "Access denied")
    pilots = db.scalars(pilot_query.order_by(Pilot.created_at.desc())).all()
    today = date.today()
    result = []
    for pilot in pilots:
        if pilot.status == "NOT_STARTED":
            pilot.status = "ACTIVE"
        if is_hidden_demo_startup(db.get(Startup, pilot.startup_id)):
            continue
        challenge = db.get(Challenge, pilot.challenge_id)
        startup = db.get(Startup, pilot.startup_id)
        checkpoints = db.scalars(select(Checkpoint).where(Checkpoint.pilot_id == pilot.id)).all()
        completed_checkpoints = sum(checkpoint.status in {"VERIFIED", "COMPLETED"} for checkpoint in checkpoints)
        progress = round(completed_checkpoints / len(checkpoints) * 100, 2) if checkpoints else 0
        current_checkpoint = next((checkpoint for checkpoint in sorted(checkpoints, key=lambda item: item.checkpoint_number) if checkpoint.status not in {"VERIFIED", "COMPLETED"}), None)
        kpi_rows = _pilot_kpis_rows(pilot.id, db)
        attention_statuses = {"AT_RISK", "UNDERPERFORMING", "NEAR_TARGET"}
        kpi_health = "NEEDS_ATTENTION" if any(item["status"] in attention_statuses for item in kpi_rows) or pilot.issues_flagged else "ON_TRACK"
        total_days = max((pilot.end_date - pilot.start_date).days, 1)
        elapsed = max(0, min(total_days, (today - pilot.start_date).days))
        stage = "Completed" if pilot.status == "COMPLETED" else current_checkpoint.status.replace("_", " ").title() if current_checkpoint else "Planning"
        result.append({
            "id": pilot.id,
            "pilot_id": pilot.id,
            "challenge_id": pilot.challenge_id,
            "challenge_title": challenge.title if challenge else "Unknown challenge",
            "startup_id": pilot.startup_id,
            "startup_name": startup.startup_name if startup else "Unknown startup",
            "location": pilot.location,
            "start_date": pilot.start_date,
            "end_date": pilot.end_date,
            "days_remaining": max(0, (pilot.end_date - today).days),
            "status": pilot.status,
            "current_day": elapsed,
            "progress_percentage": 100 if pilot.status == "COMPLETED" else progress,
            "current_stage": stage,
            "kpi_health": kpi_health,
            "issues_flagged": pilot.issues_flagged,
            "evaluation_available": today >= pilot.end_date or pilot.status == "COMPLETED",
        })
    db.commit()
    return result


def _pilot_summary_json(pilot: Pilot, db: Session) -> dict:
    normalize_existing_checkpoints(pilot, db)
    refresh_issues(pilot.id, db)
    db.commit()
    today = date.today()
    checkpoints = db.scalars(select(Checkpoint).where(Checkpoint.pilot_id == pilot.id)).all()
    completed_checkpoints = sum(checkpoint.status in {"VERIFIED", "COMPLETED"} for checkpoint in checkpoints)
    checkpoint_progress = round(completed_checkpoints / len(checkpoints) * 100, 2) if checkpoints else 0
    total_days = max((pilot.end_date - pilot.start_date).days, 1)
    elapsed = max(0, min(total_days, (today - pilot.start_date).days))
    effective_status = pilot.status
    return {"id": pilot.id, "challenge_id": pilot.challenge_id, "startup_id": pilot.startup_id, "start_date": pilot.start_date, "end_date": pilot.end_date, "status": effective_status, "current_day": elapsed, "days_remaining": max(0, (pilot.end_date - today).days), "progress_percentage": 100 if effective_status == "COMPLETED" else checkpoint_progress, "milestones_completed": pilot.milestones_completed, "total_milestones": pilot.total_milestones, "issues_flagged": pilot.issues_flagged, "evaluation_available": today >= pilot.end_date or pilot.status == "COMPLETED"}


@app.get("/api/pilots/{pilot_id}")
def get_pilot(pilot_id: int, db: Session = Depends(get_db), user: User = Depends(authenticated_user)) -> dict:
    pilot = assert_pilot_access(pilot_id, user, db)
    return _pilot_summary_json(pilot, db)


@app.get("/api/pilots/{pilot_id}/plan")
def pilot_plan(pilot_id: int, db: Session = Depends(get_db), user: User = Depends(authenticated_user)) -> dict:
    pilot = assert_pilot_access(pilot_id, user, db)
    challenge = db.get(Challenge, pilot.challenge_id)
    startup = db.get(Startup, pilot.startup_id)
    if challenge is None or startup is None:
        raise HTTPException(404, "Pilot references missing challenge or startup")
    return {"pilot": _pilot_summary_json(pilot, db), "challenge": {"id": challenge.id, "title": challenge.title, "department": challenge.department, "location": challenge.location, "expected_outcome": challenge.expected_outcome, "budget": challenge.budget, "pilot_duration": challenge.pilot_duration}, "startup": startup_json(startup), "milestones": _pilot_milestones_rows(pilot_id, db), "kpis": _pilot_kpis_rows(pilot_id, db)}


def _pilot_milestones_rows(pilot_id: int, db: Session) -> list[dict]:
    return [{"id": item.id, "name": item.name, "status": item.status, "completion_date": item.completion_date} for item in db.scalars(select(Milestone).where(Milestone.pilot_id == pilot_id).order_by(Milestone.id))]


@app.get("/api/pilots/{pilot_id}/milestones")
def milestones(pilot_id: int, db: Session = Depends(get_db), user: User = Depends(authenticated_user)) -> list[dict]:
    assert_pilot_access(pilot_id, user, db)
    return _pilot_milestones_rows(pilot_id, db)


@app.get("/api/pilots/{pilot_id}/progress")
def pilot_progress(pilot_id: int, db: Session = Depends(get_db), user: User = Depends(authenticated_user)) -> dict:
    pilot = assert_pilot_access(pilot_id, user, db)
    total_days = max((pilot.end_date - pilot.start_date).days, 1)
    elapsed = max(0, min(total_days, (date.today() - pilot.start_date).days))
    progress = round(min(100, max(0, (elapsed / total_days) * 100)), 2)
    return {"pilot_id": pilot_id, "status": pilot.status, "start_date": pilot.start_date, "end_date": pilot.end_date, "current_day": elapsed, "days_remaining": max(0, (pilot.end_date - date.today()).days), "progress_percentage": progress}


@app.get("/api/pilots/{pilot_id}/checkpoints")
def pilot_checkpoints(pilot_id: int, db: Session = Depends(get_db), user: User = Depends(authenticated_user)) -> list[dict]:
    pilot = assert_pilot_access(pilot_id, user, db)
    normalize_existing_checkpoints(pilot, db)
    result = []
    for item in db.scalars(select(Checkpoint).where(Checkpoint.pilot_id == pilot_id).order_by(Checkpoint.checkpoint_number)):
        refresh_checkpoint_review(item, db)
        evidence = db.scalars(select(Evidence).where(Evidence.pilot_id == pilot_id, Evidence.checkpoint_id == item.id)).all()
        result.append({"id": item.id, "pilot_id": item.pilot_id, "checkpoint_number": item.checkpoint_number, "checkpoint_day": item.checkpoint_day, "title": item.title or f"Checkpoint {item.checkpoint_number}", "objective": item.objective, "target": item.target, "scheduled_date": item.scheduled_date, "status": item.status, "verification_status": item.verification_status, "required_evidence_count": item.required_evidence_count or 0, "evidence_count": len(evidence), "submitted_evidence_count": sum(entry.submission_status == "PENDING_GOVERNMENT_REVIEW" or entry.verification_status in {"VERIFIED", "CLARIFICATION_REQUIRED", "REJECTED"} for entry in evidence), "verified_evidence_count": sum(entry.verification_status == "VERIFIED" for entry in evidence), "decision": item.decision, "reason": item.reason, "comments": item.comments, "intervention": item.intervention, "started_at": item.started_at, "submitted_at": item.submitted_at, "verified_at": item.verified_at, "completed_at": item.completed_at})
    db.commit()
    return result


@app.patch("/api/pilots/{pilot_id}/milestones/{milestone_id}")
def update_milestone(pilot_id: int, milestone_id: int, status: str = Query(...), db: Session = Depends(get_db), user: User = Depends(authenticated_user), _: str = Depends(require_role("pilot"))) -> dict:
    pilot = assert_pilot_access(pilot_id, user, db)
    milestone = db.scalar(select(Milestone).where(Milestone.id == milestone_id, Milestone.pilot_id == pilot_id))
    if milestone is None:
        raise HTTPException(404, "Milestone not found")
    if status not in {"PENDING", "IN_PROGRESS", "COMPLETED"}:
        raise HTTPException(400, "Invalid milestone status")
    milestone.status = status
    milestone.completion_date = date.today() if status == "COMPLETED" else None
    pilot.milestones_completed = db.scalar(select(func.count(Milestone.id)).where(Milestone.pilot_id == pilot_id, Milestone.status == "COMPLETED")) or 0
    if status == "COMPLETED":
        record_activity(db, "MILESTONE_COMPLETED", f"Pilot milestone completed: {milestone.name}", challenge_id=pilot.challenge_id, pilot_id=pilot.id)
    db.commit()
    return {"id": milestone.id, "name": milestone.name, "status": milestone.status, "completion_date": milestone.completion_date}


@app.post("/api/pilots/{pilot_id}/complete")
def complete_pilot(pilot_id: int, db: Session = Depends(get_db), user: User = Depends(authenticated_user), _: str = Depends(require_role("pilot"))) -> dict:
    pilot = assert_pilot_access(pilot_id, user, db)
    startup = db.get(Startup, pilot.startup_id)
    if startup is None:
        raise HTTPException(404, "Startup not found")
    if date.today() < pilot.end_date:
        raise HTTPException(409, "A pilot cannot be completed before its end date")
    incomplete_checkpoints = db.scalar(select(func.count(Checkpoint.id)).where(Checkpoint.pilot_id == pilot_id, Checkpoint.status.notin_(["COMPLETED", "VERIFIED"]))) or 0
    if incomplete_checkpoints:
        raise HTTPException(409, "All mandatory checkpoints must be completed before completing the pilot")
    pilot.status = "COMPLETED"
    challenge = db.get(Challenge, pilot.challenge_id)
    if challenge is not None:
        challenge.status = "COMPLETED"
    pilot.milestones_completed = pilot.total_milestones
    for milestone in db.scalars(select(Milestone).where(Milestone.pilot_id == pilot_id)):
        milestone.status = "COMPLETED"
        milestone.completion_date = date.today()
    record_activity(db, "PILOT_COMPLETED", f"Pilot completed for challenge #{pilot.challenge_id}", challenge_id=pilot.challenge_id, pilot_id=pilot.id)
    db.commit()
    return _pilot_summary_json(pilot, db)


@app.get("/api/pilots/{pilot_id}/data/template")
def download_pilot_data_template(pilot_id: int, db: Session = Depends(get_db), user: User = Depends(authenticated_user)) -> PlainTextResponse:
    pilot = assert_pilot_access(pilot_id, user, db)
    kpis = db.scalars(select(KPI).where(KPI.challenge_id == pilot.challenge_id).order_by(KPI.id)).all()
    headers = ["date", *[kpi.name for kpi in kpis]]
    sample_row = [date.today().isoformat(), *[str(kpi.target if kpi.target is not None else 0) for kpi in kpis]]
    csv_body = ",".join(headers) + "\n" + ",".join(sample_row) + "\n"
    return PlainTextResponse(
        content=csv_body,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="pilot-{pilot_id}-kpi-template.csv"'},
    )


@app.post("/api/pilots/{pilot_id}/kpis/measurements")
def record_kpi_measurement(pilot_id: int, payload: PilotKPIMeasurementInput, db: Session = Depends(get_db), user: User = Depends(authenticated_user), _: str = Depends(require_role("pilot"))) -> dict:
    pilot = assert_pilot_access(pilot_id, user, db)
    kpi = db.scalar(select(KPI).where(KPI.id == payload.kpi_id, KPI.challenge_id == pilot.challenge_id))
    if kpi is None:
        raise HTTPException(404, "KPI not found for this pilot")
    db.execute(delete(PilotKPIData).where(PilotKPIData.pilot_id == pilot_id, PilotKPIData.kpi_id == kpi.id, PilotKPIData.date == payload.date))
    entry = PilotKPIData(pilot_id=pilot_id, kpi_id=kpi.id, date=payload.date, value=float(payload.value), validated=True, source="manual_entry", notes=payload.notes.strip())
    db.add(entry)
    refresh_issues(pilot_id, db)
    record_activity(db, "PILOT_DATA_UPLOADED", f"Measurement recorded for {kpi.name}: {payload.value}", challenge_id=pilot.challenge_id, pilot_id=pilot.id)
    db.commit()
    return {"pilot_id": pilot_id, "kpi_id": kpi.id, "date": payload.date, "value": float(payload.value), "source": "manual_entry"}


@app.post("/api/pilots/{pilot_id}/data")
async def upload_pilot_data(pilot_id: int, file: UploadFile = File(...), db: Session = Depends(get_db), user: User = Depends(authenticated_user), _: str = Depends(require_role("pilot"))) -> dict:
    pilot = assert_pilot_access(pilot_id, user, db)
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(400, "Pilot data upload requires a CSV file")
    raw_bytes = await file.read()
    if len(raw_bytes) > MAX_EVIDENCE_SIZE_BYTES:
        raise HTTPException(413, "CSV file exceeds maximum allowed size (10 MB)")
    try:
        frame = pd.read_csv(io.BytesIO(raw_bytes))
    except Exception as error:
        raise HTTPException(400, f"Pilot data upload failed: invalid CSV ({error})") from error
    if "date" not in frame.columns:
        raise HTTPException(400, "CSV must include a date column")
    parsed_dates = pd.to_datetime(frame["date"], errors="coerce")
    invalid_dates = parsed_dates.isna()
    if invalid_dates.any():
        row_number = int(invalid_dates[invalid_dates].index[0]) + 2
        raise HTTPException(400, f"Invalid date at CSV row {row_number}: {frame.iloc[row_number - 2]['date']}")
    kpis = db.scalars(select(KPI).where(KPI.challenge_id == pilot.challenge_id)).all()
    kpi_by_name = {kpi.name: kpi for kpi in kpis}
    recognized_columns = [column for column in frame.columns if column in kpi_by_name]
    parsed_values: dict[str, pd.Series] = {}
    for column in recognized_columns:
        numeric_values = pd.to_numeric(frame[column], errors="coerce")
        non_blank = frame[column].notna() & frame[column].astype(str).str.strip().ne("")
        invalid_values = numeric_values.isna() & non_blank
        if invalid_values.any():
            row_number = int(invalid_values[invalid_values].index[0]) + 2
            raise HTTPException(400, f"Invalid numeric value for KPI '{column}' at CSV row {row_number}: {frame.iloc[row_number - 2][column]}")
        parsed_values[column] = numeric_values

    stored_dates = [value.date() for value in parsed_dates]
    measurements_stored = 0
    for _, row in frame.iterrows():
        row_index = int(row.name)
        for column in recognized_columns:
            value = parsed_values[column].iloc[row_index]
            if pd.isna(value):
                continue
            kpi = kpi_by_name[column]
            measurement_date = stored_dates[row_index]
            db.execute(delete(PilotKPIData).where(PilotKPIData.pilot_id == pilot_id, PilotKPIData.kpi_id == kpi.id, PilotKPIData.date == measurement_date))
            db.add(PilotKPIData(pilot_id=pilot_id, kpi_id=kpi.id, date=measurement_date, value=float(value), validated=True, source="csv_upload"))
            measurements_stored += 1
    refresh_issues(pilot_id, db)
    record_activity(db, "PILOT_DATA_UPLOADED", f"Pilot data uploaded: {measurements_stored} measurements", challenge_id=pilot.challenge_id, pilot_id=pilot.id)
    db.commit()
    return {"rows_processed": len(frame), "measurements_stored": measurements_stored, "pilot_id": pilot_id, "affected_kpis": recognized_columns}


def refresh_issues(pilot_id: int, db: Session) -> None:
    pilot = db.get(Pilot, pilot_id)
    if pilot is None:
        return
    for kpi in db.scalars(select(KPI).where(KPI.challenge_id == pilot.challenge_id)):
        current = db.scalar(select(PilotKPIData.value).where(PilotKPIData.pilot_id == pilot_id, PilotKPIData.kpi_id == kpi.id).order_by(PilotKPIData.date.desc(), PilotKPIData.id.desc()))
        if current is None or kpi.target is None:
            continue
        direction = normalize_kpi_direction(kpi.direction)
        if direction == "LOWER_IS_BETTER":
            worse = float(current) > float(kpi.target)
            details = f"Current value {current} exceeds the approved target {kpi.target} (lower is better)."
        else:
            worse = float(current) < float(kpi.target)
            details = f"Current value {current} is below the approved target {kpi.target} (higher is better)."
        existing = db.scalar(select(PilotIssue).where(PilotIssue.pilot_id == pilot_id, PilotIssue.kpi_id == kpi.id, PilotIssue.status == "OPEN"))
        if worse and existing is None:
            db.add(PilotIssue(pilot_id=pilot_id, kpi_id=kpi.id, severity="MEDIUM", details=details, status="OPEN"))
        elif worse and existing is not None:
            existing.details = details
        elif not worse and existing is not None:
            existing.status = "RESOLVED"
    db.flush()
    pilot.issues_flagged = db.scalar(select(func.count(PilotIssue.id)).where(PilotIssue.pilot_id == pilot_id, PilotIssue.status == "OPEN")) or 0


def _pilot_issues_rows(pilot_id: int, db: Session) -> list[dict]:
    refresh_issues(pilot_id, db)
    db.commit()
    return [{"id": issue.id, "kpi_id": issue.kpi_id, "severity": issue.severity, "date": issue.date, "status": issue.status, "details": issue.details} for issue in db.scalars(select(PilotIssue).where(PilotIssue.pilot_id == pilot_id).order_by(PilotIssue.date.desc()))]


@app.get("/api/pilots/{pilot_id}/issues")
def pilot_issues(pilot_id: int, db: Session = Depends(get_db), user: User = Depends(authenticated_user)) -> list[dict]:
    assert_pilot_access(pilot_id, user, db)
    return _pilot_issues_rows(pilot_id, db)


def _pilot_kpis_rows(pilot_id: int, db: Session) -> list[dict]:
    pilot = db.get(Pilot, pilot_id)
    if pilot is None:
        raise HTTPException(404, "Pilot not found")
    result = []
    for kpi in db.scalars(select(KPI).where(KPI.challenge_id == pilot.challenge_id)):
        rows = db.scalars(select(PilotKPIData).where(PilotKPIData.pilot_id == pilot_id, PilotKPIData.kpi_id == kpi.id).order_by(PilotKPIData.date, PilotKPIData.id)).all()
        values = [row.value for row in rows]
        sources = sorted({row.source for row in rows if row.source})
        current = values[-1] if values else None
        metrics = calculate_kpi_metrics(kpi.baseline, kpi.target, current, kpi.direction)
        result.append({
            "kpi_id": kpi.id,
            "name": kpi.name,
            "baseline": kpi.baseline,
            "baseline_period": kpi.baseline_period,
            "baseline_source": kpi.baseline_source,
            "baseline_verified": kpi.baseline_verified,
            "baseline_unavailable": kpi.baseline_unavailable,
            "current_value": current,
            "target": kpi.target,
            "unit": kpi.unit,
            "direction": metrics["direction"],
            "improvement": metrics["improvement_percentage"],
            "achievement_percentage": metrics["achievement_percentage"],
            "target_status": metrics["target_status"],
            "status": metrics["status"],
            "trend": values,
            "sources": sources,
            "measurement_count": len(rows),
            "last_measured_at": rows[-1].date if rows else None,
        })
    return result


@app.get("/api/pilots/{pilot_id}/kpis")
def pilot_kpis(pilot_id: int, db: Session = Depends(get_db), user: User = Depends(authenticated_user)) -> list[dict]:
    assert_pilot_access(pilot_id, user, db)
    return _pilot_kpis_rows(pilot_id, db)


@app.get("/api/pilots/{pilot_id}/checkpoints/{checkpoint_id}")
def get_checkpoint(pilot_id: int, checkpoint_id: int, db: Session = Depends(get_db), user: User = Depends(authenticated_user)) -> dict:
    assert_pilot_access(pilot_id, user, db)
    checkpoint = db.scalar(select(Checkpoint).where(Checkpoint.id == checkpoint_id, Checkpoint.pilot_id == pilot_id))
    if checkpoint is None:
        raise HTTPException(404, "Checkpoint not found")
    return {"id": checkpoint.id, "pilot_id": checkpoint.pilot_id, "checkpoint_number": checkpoint.checkpoint_number, "checkpoint_day": checkpoint.checkpoint_day, "title": checkpoint.title or f"Checkpoint {checkpoint.checkpoint_number}", "objective": checkpoint.objective, "target": checkpoint.target, "scheduled_date": checkpoint.scheduled_date, "status": checkpoint.status, "verification_status": checkpoint.verification_status, "snapshot": checkpoint.snapshot, "decision": checkpoint.decision, "reason": checkpoint.reason, "intervention": checkpoint.intervention, "comments": checkpoint.comments, "decision_date": checkpoint.decision_date, "started_at": checkpoint.started_at, "submitted_at": checkpoint.submitted_at, "verified_at": checkpoint.verified_at, "completed_at": checkpoint.completed_at}


@app.get("/api/pilots/{pilot_id}/checkpoints/{checkpoint_id}/evidence")
def checkpoint_evidence(pilot_id: int, checkpoint_id: int, db: Session = Depends(get_db), user: User = Depends(authenticated_user)) -> list[dict]:
    assert_pilot_access(pilot_id, user, db)
    checkpoint = db.scalar(select(Checkpoint).where(Checkpoint.id == checkpoint_id, Checkpoint.pilot_id == pilot_id))
    if checkpoint is None:
        raise HTTPException(404, "Checkpoint not found")
    return [evidence_json(item) for item in db.scalars(select(Evidence).where(Evidence.pilot_id == pilot_id, Evidence.checkpoint_id == checkpoint_id).order_by(Evidence.uploaded_at.desc()))]


def _sanitize_filename(raw_name: str) -> str:
    base = Path(raw_name).name.strip()
    cleaned = re.sub(r"[^A-Za-z0-9._-]", "_", base)
    return cleaned[:120] or "evidence"


def _validate_evidence_contents(suffix: str, contents: bytes) -> None:
    if not contents:
        raise HTTPException(400, "Evidence file cannot be empty")
    if len(contents) > MAX_EVIDENCE_SIZE_BYTES:
        raise HTTPException(413, "Evidence file exceeds maximum allowed size (10 MB)")
    if suffix == ".pdf" and not contents.startswith(b"%PDF"):
        raise HTTPException(400, "Invalid PDF file signature")
    if suffix == ".png" and not contents.startswith(b"\x89PNG\r\n\x1a\n"):
        raise HTTPException(400, "Invalid PNG file signature")
    if suffix in {".jpg", ".jpeg"} and not contents.startswith(b"\xff\xd8\xff"):
        raise HTTPException(400, "Invalid JPEG file signature")


@app.post("/api/pilots/{pilot_id}/checkpoints/{checkpoint_id}/evidence")
async def upload_checkpoint_evidence(pilot_id: int, checkpoint_id: int, file: UploadFile = File(...), description: str = Form(""), evidence_category: str = Form("General Evidence"), db: Session = Depends(get_db), user: User = Depends(authenticated_user)) -> dict:
    if user.role not in {"pilot", "startup"}:
        raise HTTPException(403, "Only pilot officers can upload evidence")
    pilot = assert_pilot_access(pilot_id, user, db)
    checkpoint = db.scalar(select(Checkpoint).where(Checkpoint.id == checkpoint_id, Checkpoint.pilot_id == pilot_id))
    if checkpoint is None:
        raise HTTPException(404, "Checkpoint not found")
    if not file.filename:
        raise HTTPException(400, "Evidence file name is required")
    safe_name = _sanitize_filename(file.filename)
    allowed_extensions = {".pdf", ".jpg", ".jpeg", ".png", ".csv", ".xls", ".xlsx", ".doc", ".docx"}
    suffix = Path(safe_name).suffix.lower()
    if suffix not in allowed_extensions:
        raise HTTPException(400, "Unsupported evidence file type")
    contents = await file.read()
    _validate_evidence_contents(suffix, contents)
    storage_dir = (Path(__file__).resolve().parent.parent / "data" / "evidence").resolve()
    storage_dir.mkdir(parents=True, exist_ok=True)
    stored_name = f"pilot-{pilot_id}-checkpoint-{checkpoint_id}-{datetime.utcnow().strftime('%Y%m%d%H%M%S%f')}-{secrets.token_hex(4)}{suffix}"
    storage_path = (storage_dir / stored_name).resolve()
    if storage_dir not in storage_path.parents:
        raise HTTPException(400, "Invalid storage path")
    storage_path.write_bytes(contents)
    evidence = Evidence(pilot_id=pilot_id, checkpoint_id=checkpoint_id, uploaded_by=user.full_name, file_name=safe_name, file_type=file.content_type or "application/octet-stream", file_size=len(contents), storage_reference=str(storage_path.relative_to(storage_dir.parent)), description=description.strip(), evidence_category=evidence_category.strip() or "General Evidence")
    db.add(evidence)
    record_activity(db, "EVIDENCE_UPLOADED", f"Evidence uploaded for checkpoint {checkpoint.checkpoint_number}: {safe_name}", challenge_id=pilot.challenge_id, pilot_id=pilot_id)
    db.commit()
    db.refresh(evidence)
    return evidence_json(evidence)


@app.post("/api/pilots/{pilot_id}/checkpoints/{checkpoint_id}/submit")
def submit_checkpoint(pilot_id: int, checkpoint_id: int, payload: CheckpointSubmissionInput, db: Session = Depends(get_db), user: User = Depends(authenticated_user)) -> dict:
    if user.role not in {"pilot", "startup"}:
        raise HTTPException(403, "Only pilot officers can submit evidence")
    pilot = assert_pilot_access(pilot_id, user, db)
    checkpoint = db.scalar(select(Checkpoint).where(Checkpoint.id == checkpoint_id, Checkpoint.pilot_id == pilot_id))
    if checkpoint is None:
        raise HTTPException(404, "Checkpoint not found")
    if checkpoint.status not in {"IN_PROGRESS", "NEEDS_CORRECTION", "SUBMITTED"}:
        raise HTTPException(409, "Only an in-progress checkpoint can be submitted")
    evidence = db.scalars(select(Evidence).where(Evidence.pilot_id == pilot_id, Evidence.checkpoint_id == checkpoint_id)).all()
    if not evidence and checkpoint.required_evidence_count:
        raise HTTPException(409, "Upload the required checkpoint evidence before submitting")
    now = datetime.utcnow()
    for item in evidence:
        if item.verification_status != "VERIFIED" and item.submission_status in {"UPLOADED", "CLARIFICATION_REQUIRED"}:
            item.submission_status = "PENDING_GOVERNMENT_REVIEW"
            item.submitted_by = user.full_name
            item.submitted_at = now
    checkpoint.status = "SUBMITTED"
    checkpoint.verification_status = "PENDING"
    checkpoint.comments = payload.comments.strip()
    checkpoint.submitted_at = now
    record_activity(db, "EVIDENCE_SUBMITTED_FOR_REVIEW", f"Evidence submitted for checkpoint {checkpoint.checkpoint_number}", challenge_id=pilot.challenge_id, pilot_id=pilot_id)
    db.commit()
    return {"pilot_id": pilot_id, "checkpoint_id": checkpoint_id, "status": checkpoint.status, "submitted_at": checkpoint.submitted_at}


def review_evidence_record(evidence_id: int, decision: str, comments: str, db: Session, user: User) -> dict:
    evidence = db.get(Evidence, evidence_id)
    if evidence is None:
        raise HTTPException(404, "Evidence not found")
    assert_pilot_access(evidence.pilot_id, user, db)
    if evidence.submission_status != "PENDING_GOVERNMENT_REVIEW" or evidence.verification_status != "PENDING":
        raise HTTPException(409, "Only evidence pending government review can be reviewed")
    if decision in {"CLARIFICATION_REQUIRED", "REJECTED"} and not comments.strip():
        raise HTTPException(400, "Review comments are required")
    checkpoint = db.scalar(select(Checkpoint).where(Checkpoint.id == evidence.checkpoint_id, Checkpoint.pilot_id == evidence.pilot_id))
    pilot = db.get(Pilot, evidence.pilot_id)
    if checkpoint is None or pilot is None:
        raise HTTPException(404, "Evidence checkpoint not found")
    now = datetime.utcnow()
    evidence.verification_status = decision
    evidence.submission_status = "REVIEWED"
    evidence.reviewed_by = user.full_name
    evidence.reviewed_at = now
    evidence.reviewer_comments = comments.strip()
    checkpoint.comments = comments.strip() or checkpoint.comments
    refresh_checkpoint_review(checkpoint, db)
    advance_after_checkpoint_review(checkpoint, pilot, db, now)
    event_type = {"VERIFIED": "EVIDENCE_VERIFIED", "CLARIFICATION_REQUIRED": "EVIDENCE_CLARIFICATION_REQUESTED", "REJECTED": "EVIDENCE_REJECTED"}[decision]
    record_activity(db, event_type, f"Evidence {decision.lower().replace('_', ' ')}: {evidence.file_name}", challenge_id=pilot.challenge_id, pilot_id=pilot.id)
    db.commit()
    db.refresh(evidence)
    return evidence_json(evidence)


@app.get("/api/evidence/{evidence_id}/download")
def download_evidence(evidence_id: int, db: Session = Depends(get_db), user: User = Depends(authenticated_user)) -> FileResponse:
    evidence = db.get(Evidence, evidence_id)
    if evidence is None:
        raise HTTPException(404, "Evidence not found")
    assert_pilot_access(evidence.pilot_id, user, db)
    storage_root = (Path(__file__).resolve().parent.parent / "data").resolve()
    storage_path = (storage_root / evidence.storage_reference).resolve()
    if storage_root not in storage_path.parents or not storage_path.is_file():
        raise HTTPException(404, "Evidence file not found")
    return FileResponse(storage_path, media_type=evidence.file_type, filename=evidence.file_name)


@app.post("/api/evidence/{evidence_id}/verify")
def verify_evidence(evidence_id: int, payload: EvidenceReviewInput, db: Session = Depends(get_db), user: User = Depends(authenticated_user)) -> dict:
    if user.role != "government":
        raise HTTPException(403, "Only government officers can verify evidence")
    return review_evidence_record(evidence_id, "VERIFIED", payload.comments, db, user)


@app.post("/api/evidence/{evidence_id}/clarification")
def request_evidence_clarification(evidence_id: int, payload: EvidenceReviewInput, db: Session = Depends(get_db), user: User = Depends(authenticated_user)) -> dict:
    if user.role != "government":
        raise HTTPException(403, "Only government officers can request clarification")
    return review_evidence_record(evidence_id, "CLARIFICATION_REQUIRED", payload.comments, db, user)


@app.post("/api/evidence/{evidence_id}/reject")
def reject_evidence(evidence_id: int, payload: EvidenceReviewInput, db: Session = Depends(get_db), user: User = Depends(authenticated_user)) -> dict:
    if user.role != "government":
        raise HTTPException(403, "Only government officers can reject evidence")
    return review_evidence_record(evidence_id, "REJECTED", payload.comments, db, user)


@app.post("/api/pilots/{pilot_id}/checkpoints/{checkpoint_id}/verify")
def verify_checkpoint(pilot_id: int, checkpoint_id: int, payload: CheckpointVerificationInput, db: Session = Depends(get_db), user: User = Depends(authenticated_user)) -> dict:
    if user.role != "government":
        raise HTTPException(403, "Only government officers can verify checkpoints")
    pilot = assert_pilot_access(pilot_id, user, db)
    checkpoint = db.scalar(select(Checkpoint).where(Checkpoint.id == checkpoint_id, Checkpoint.pilot_id == pilot_id))
    if checkpoint is None:
        raise HTTPException(404, "Pilot or checkpoint not found")
    if checkpoint.status != "SUBMITTED":
        raise HTTPException(409, "Only a submitted checkpoint can be verified")
    if payload.decision not in {"VERIFY", "REQUEST_CORRECTION"}:
        raise HTTPException(400, "Decision must be VERIFY or REQUEST_CORRECTION")
    evidence = db.scalars(select(Evidence).where(Evidence.pilot_id == pilot_id, Evidence.checkpoint_id == checkpoint_id, Evidence.submission_status == "PENDING_GOVERNMENT_REVIEW", Evidence.verification_status == "PENDING")).all()
    if not evidence:
        raise HTTPException(409, "No evidence is pending government review")
    if payload.decision == "REQUEST_CORRECTION" and not payload.comments.strip():
        raise HTTPException(400, "Correction comments are required")
    now = datetime.utcnow()
    review_status = "VERIFIED" if payload.decision == "VERIFY" else "CLARIFICATION_REQUIRED"
    for item in evidence:
        item.verification_status = review_status
        item.submission_status = "REVIEWED"
        item.reviewed_by = user.full_name
        item.reviewed_at = now
        item.reviewer_comments = payload.comments.strip()
    checkpoint.comments = payload.comments.strip() or checkpoint.comments
    refresh_checkpoint_review(checkpoint, db)
    advance_after_checkpoint_review(checkpoint, pilot, db, now)
    record_activity(db, "EVIDENCE_VERIFIED" if payload.decision == "VERIFY" else "EVIDENCE_CLARIFICATION_REQUESTED", f"Checkpoint {checkpoint.checkpoint_number} evidence reviewed", challenge_id=pilot.challenge_id, pilot_id=pilot.id)
    db.commit()
    return {"pilot_id": pilot_id, "checkpoint_id": checkpoint_id, "status": checkpoint.status, "verification_status": checkpoint.verification_status, "verified_at": checkpoint.verified_at, "completed_at": checkpoint.completed_at}


@app.post("/api/pilots/{pilot_id}/checkpoints/{checkpoint_id}/decision")
def record_checkpoint_decision(pilot_id: int, checkpoint_id: int, payload: CheckpointDecisionInput, db: Session = Depends(get_db), user: User = Depends(authenticated_user), _: str = Depends(require_role("pilot"))) -> dict:
    pilot = assert_pilot_access(pilot_id, user, db)
    checkpoint = db.scalar(select(Checkpoint).where(Checkpoint.id == checkpoint_id, Checkpoint.pilot_id == pilot_id))
    if checkpoint is None:
        raise HTTPException(404, "Checkpoint not found")
    if payload.decision not in {"CONTINUE", "CONTINUE_WITH_INTERVENTION", "STOP_PILOT"}:
        raise HTTPException(400, "Decision must be CONTINUE, CONTINUE_WITH_INTERVENTION, or STOP_PILOT")
    checkpoint.decision = payload.decision
    checkpoint.reason = payload.reason
    checkpoint.comments = payload.comments
    checkpoint.decision_date = datetime.utcnow()
    checkpoint.snapshot = json.dumps({"kpis": _pilot_kpis_rows(pilot_id, db), "captured_at": checkpoint.decision_date.isoformat()})
    checkpoint.status = "COMPLETED" if payload.decision in {"CONTINUE", "CONTINUE_WITH_INTERVENTION"} else "STOPPED"
    if payload.decision == "STOP_PILOT":
        pilot.status = "STOPPED"
    record_activity(db, "CHECKPOINT_COMPLETED", f"Pilot checkpoint {checkpoint.checkpoint_number} completed", challenge_id=pilot.challenge_id, pilot_id=pilot.id)
    db.commit()
    return {"pilot_id": pilot_id, "checkpoint_id": checkpoint_id, "decision": checkpoint.decision, "reason": checkpoint.reason, "comments": checkpoint.comments}


@app.post("/api/pilots/{pilot_id}/checkpoints/{checkpoint_id}/intervention")
def record_intervention(pilot_id: int, checkpoint_id: int, payload: InterventionInput, db: Session = Depends(get_db), user: User = Depends(authenticated_user), _: str = Depends(require_role("pilot"))) -> dict:
    assert_pilot_access(pilot_id, user, db)
    checkpoint = db.scalar(select(Checkpoint).where(Checkpoint.id == checkpoint_id, Checkpoint.pilot_id == pilot_id))
    if checkpoint is None:
        raise HTTPException(404, "Checkpoint not found")
    checkpoint.intervention = payload.issue + "\nCorrective action: " + payload.corrective_action + ("\nComments: " + payload.comments if payload.comments else "")
    checkpoint.decision = payload.decision
    checkpoint.status = "INTERVENTION_REQUIRED"
    checkpoint.decision_date = datetime.utcnow()
    db.commit()
    return {"pilot_id": pilot_id, "checkpoint_id": checkpoint_id, "decision": checkpoint.decision, "intervention": checkpoint.intervention}


@app.post("/api/pilots/{pilot_id}/stop")
def stop_pilot(pilot_id: int, payload: dict | None = None, db: Session = Depends(get_db), user: User = Depends(authenticated_user), _: str = Depends(require_role("government"))) -> dict:
    pilot = assert_pilot_access(pilot_id, user, db)
    pilot.status = "STOPPED"
    record_activity(db, "PILOT_STOPPED", f"Pilot stopped for challenge #{pilot.challenge_id}", challenge_id=pilot.challenge_id, pilot_id=pilot.id)
    db.commit()
    return {"pilot_id": pilot_id, "status": pilot.status, "stopped": True}


@app.post("/api/pilots/{pilot_id}/evaluate")
def evaluate_pilot(pilot_id: int, db: Session = Depends(get_db), user: User = Depends(authenticated_user), _: str = Depends(require_role("government"))) -> dict:
    pilot = assert_pilot_access(pilot_id, user, db)
    if date.today() < pilot.end_date and pilot.status != "COMPLETED":
        raise HTTPException(409, "Evaluation is available after the pilot finishes")
    kpi_data = _pilot_kpis_rows(pilot_id, db)
    achievements = [item["achievement_percentage"] for item in kpi_data if item["achievement_percentage"] is not None]
    kpi_score = round(sum(achievements) / len(achievements), 2) if achievements else 0
    milestone_score = round(pilot.milestones_completed / max(pilot.total_milestones, 1) * 100, 2)
    measured_count = sum(1 for item in kpi_data if item["current_value"] is not None)
    data_quality_score = round(measured_count / max(len(kpi_data), 1) * 100, 2) if kpi_data else 50
    operational_score = 100 if pilot.issues_flagged == 0 else max(40, 100 - pilot.issues_flagged * 15)
    overall_score = round(kpi_score * .5 + milestone_score * .15 + operational_score * .15 + data_quality_score * .2, 2)
    recommendation = "SCALE_UP" if overall_score >= 80 else "RETEST" if overall_score >= 50 else "STOP"
    challenge = db.get(Challenge, pilot.challenge_id)
    startup = db.get(Startup, pilot.startup_id)
    summary_result = evaluate_pilot_summary({
        "challenge_title": challenge.title if challenge else f"Challenge #{pilot.challenge_id}",
        "startup_name": startup.startup_name if startup else f"Startup #{pilot.startup_id}",
        "overall_score": overall_score,
        "kpi_achievement_score": kpi_score,
        "milestone_achievement_score": milestone_score,
        "data_quality_score": data_quality_score,
        "operational_score": operational_score,
        "recommendation": recommendation,
        "milestones_completed": pilot.milestones_completed,
        "total_milestones": pilot.total_milestones,
        "open_issues": pilot.issues_flagged,
        "kpis": [
            {
                "name": item["name"],
                "baseline": item["baseline"],
                "target": item["target"],
                "current_value": item["current_value"],
                "unit": item["unit"],
                "achievement_percentage": item["achievement_percentage"],
                "target_status": item["target_status"],
                "sources": item.get("sources", []),
            }
            for item in kpi_data
        ],
    })
    evaluation = Evaluation(
        pilot_id=pilot_id,
        overall_score=overall_score,
        kpi_achievement_score=kpi_score,
        data_quality_score=data_quality_score,
        operational_score=operational_score,
        recommendation=recommendation,
        decision=None,
        ai_summary=summary_result["ai_summary"],
        evaluation_mode=summary_result["evaluation_mode"],
    )
    db.add(evaluation)
    pilot.status = "COMPLETED"
    record_activity(db, "EVALUATION_SUBMITTED", f"Final evaluation submitted for pilot #{pilot.id}", challenge_id=pilot.challenge_id, pilot_id=pilot.id)
    db.commit()
    db.refresh(evaluation)
    payload = evaluation_json(evaluation, milestone_score)
    payload["key_findings"] = summary_result.get("key_findings", [])
    payload["risk_factors"] = summary_result.get("risk_factors", [])
    payload["fallback_reason"] = summary_result.get("fallback_reason")
    return payload


def evaluation_json(evaluation: Evaluation, milestone_score: float | None = None) -> dict:
    return {"id": evaluation.id, "pilot_id": evaluation.pilot_id, "overall_score": evaluation.overall_score, "kpi_achievement_score": evaluation.kpi_achievement_score, "milestone_achievement_score": milestone_score, "data_quality_score": evaluation.data_quality_score, "operational_score": evaluation.operational_score, "recommendation": evaluation.recommendation, "decision": evaluation.decision, "decision_at": evaluation.decision_at, "decision_comments": evaluation.decision_comments, "ai_summary": evaluation.ai_summary, "evaluation_mode": getattr(evaluation, "evaluation_mode", "fallback") or "fallback"}


@app.get("/api/reports")
def list_reports(db: Session = Depends(get_db), user: User = Depends(authenticated_user), _: str = Depends(require_role("government"))) -> list[dict]:
    rows = db.execute(
        select(Evaluation, Pilot, Challenge, Startup)
        .join(Pilot, Evaluation.pilot_id == Pilot.id)
        .join(Challenge, Pilot.challenge_id == Challenge.id)
        .join(Startup, Pilot.startup_id == Startup.id)
        .where(Pilot.status == "COMPLETED", _government_challenge_filter(user))
        .order_by(Evaluation.evaluated_at.desc())
    ).all()
    return [
        {
            "report_id": evaluation.id,
            "pilot_id": pilot.id,
            "challenge_id": challenge.id,
            "challenge_title": challenge.title,
            "department": challenge.department,
            "location": challenge.location,
            "startup_id": startup.id,
            "startup_name": startup.startup_name,
            "pilot_status": pilot.status,
            "overall_score": evaluation.overall_score,
            "recommendation": evaluation.recommendation,
            "decision": evaluation.decision,
            "evaluation_mode": getattr(evaluation, "evaluation_mode", "fallback") or "fallback",
            "evaluated_at": evaluation.evaluated_at,
            "decision_at": evaluation.decision_at,
            "completion_date": pilot.end_date,
        }
        for evaluation, pilot, challenge, startup in rows
        if not is_hidden_demo_startup(startup)
    ]


@app.get("/api/pilots/{pilot_id}/evaluation")
def get_evaluation(pilot_id: int, db: Session = Depends(get_db), user: User = Depends(authenticated_user), _: str = Depends(require_role("government"))) -> dict:
    pilot = assert_pilot_access(pilot_id, user, db)
    evaluation = db.scalar(select(Evaluation).where(Evaluation.pilot_id == pilot_id).order_by(Evaluation.evaluated_at.desc()))
    if evaluation is None:
        raise HTTPException(404, "Evaluation has not been generated")
    challenge = db.get(Challenge, pilot.challenge_id)
    startup = db.get(Startup, pilot.startup_id)
    milestone_score = round(pilot.milestones_completed / max(pilot.total_milestones, 1) * 100, 2)
    report = evaluation_json(evaluation, milestone_score)
    report.update({
        "pilot": {"id": pilot.id, "status": pilot.status, "start_date": pilot.start_date, "end_date": pilot.end_date, "budget": pilot.budget},
        "challenge": {"id": challenge.id, "title": challenge.title, "department": challenge.department, "location": challenge.location, "budget": challenge.budget, "pilot_duration": challenge.pilot_duration, "problem_description": challenge.problem_description, "expected_outcome": challenge.expected_outcome} if challenge else None,
        "startup": startup_json(startup) if startup else None,
        "kpis": _pilot_kpis_rows(pilot_id, db),
        "milestones": _pilot_milestones_rows(pilot_id, db),
        "issues": _pilot_issues_rows(pilot_id, db),
        "evaluated_at": evaluation.evaluated_at,
    })
    return report


@app.post("/api/pilots/{pilot_id}/decision")
def pilot_decision(pilot_id: int, payload: DecisionInput, db: Session = Depends(get_db), user: User = Depends(authenticated_user), _: str = Depends(require_role("government"))) -> dict:
    if payload.decision not in {"SCALE_UP", "RETEST", "STOP"}:
        raise HTTPException(400, "Decision must be SCALE_UP, RETEST, or STOP")
    pilot = assert_pilot_access(pilot_id, user, db)
    evaluation = db.scalar(select(Evaluation).where(Evaluation.pilot_id == pilot_id).order_by(Evaluation.evaluated_at.desc()))
    if evaluation is None:
        raise HTTPException(409, "Evaluate the pilot before recording a decision")
    evaluation.decision = payload.decision
    evaluation.decision_at = datetime.utcnow()
    evaluation.decision_comments = payload.comments
    event_type = "PILOT_SCALED" if payload.decision == "SCALE_UP" else "PILOT_STOPPED" if payload.decision == "STOP" else "PILOT_RETESTED"
    record_activity(db, event_type, f"Pilot decision recorded: {payload.decision}", challenge_id=pilot.challenge_id, pilot_id=pilot.id)
    db.commit()
    return {"pilot_id": pilot_id, "recommendation": evaluation.recommendation, "decision": evaluation.decision}
from datetime import date, datetime

from sqlalchemy import Boolean, Date, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    external_id: Mapped[str] = mapped_column(String(40), unique=True, index=True)
    full_name: Mapped[str] = mapped_column(String(160))
    email: Mapped[str] = mapped_column(String(200), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(300))
    role: Mapped[str] = mapped_column(String(20), default="pilot")
    token_version: Mapped[int] = mapped_column(Integer, default=1)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    @property
    def is_demo(self) -> bool:
        return bool(self.__dict__.get("_is_demo", False))


class RevokedToken(Base):
    __tablename__ = "revoked_tokens"
    id: Mapped[int] = mapped_column(primary_key=True)
    jti: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    user_id: Mapped[int] = mapped_column(Integer, index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime)
    revoked_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class PasswordResetToken(Base):
    __tablename__ = "password_reset_tokens"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    token: Mapped[str] = mapped_column(String(160), unique=True, index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime)
    used_at: Mapped[datetime | None] = mapped_column(DateTime)


class UserSettings(Base):
    __tablename__ = "user_settings"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), unique=True)
    new_pilot_alerts: Mapped[bool] = mapped_column(Boolean, default=True)
    pilot_completed_alerts: Mapped[bool] = mapped_column(Boolean, default=True)
    checkpoint_alerts: Mapped[bool] = mapped_column(Boolean, default=True)
    evidence_alerts: Mapped[bool] = mapped_column(Boolean, default=True)
    kpi_alerts: Mapped[bool] = mapped_column(Boolean, default=True)
    issue_alerts: Mapped[bool] = mapped_column(Boolean, default=True)
    report_alerts: Mapped[bool] = mapped_column(Boolean, default=True)
    system_notifications: Mapped[bool] = mapped_column(Boolean, default=True)
    language: Mapped[str] = mapped_column(String(20), default="English")
    theme: Mapped[str] = mapped_column(String(20), default="system")
    dashboard_view: Mapped[str] = mapped_column(String(20), default="cards")
    default_sort: Mapped[str] = mapped_column(String(30), default="recent")
    text_size: Mapped[str] = mapped_column(String(20), default="default")
    high_contrast: Mapped[bool] = mapped_column(Boolean, default=False)
    text_spacing: Mapped[bool] = mapped_column(Boolean, default=False)
    reduced_motion: Mapped[bool] = mapped_column(Boolean, default=False)
    speech_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    data_sharing_enabled: Mapped[bool] = mapped_column(Boolean, default=False)


class Startup(Base):
    __tablename__ = "startups"
    id: Mapped[int] = mapped_column(primary_key=True)
    startup_id: Mapped[str] = mapped_column(String(100), unique=True, index=True)
    startup_name: Mapped[str] = mapped_column(String(200))
    description: Mapped[str] = mapped_column(Text, default="")
    industry: Mapped[str] = mapped_column(String(120), default="")
    technologies: Mapped[str] = mapped_column(Text, default="")
    problem_domains: Mapped[str] = mapped_column(Text, default="")
    funding_stage: Mapped[str] = mapped_column(String(60), default="")
    city: Mapped[str] = mapped_column(String(100), default="")
    country: Mapped[str] = mapped_column(String(100), default="India")
    team_size: Mapped[int | None] = mapped_column(Integer)
    pilot_ready: Mapped[bool] = mapped_column(Boolean, default=False)
    government_experience: Mapped[int] = mapped_column(Integer, default=0)
    previous_deployments: Mapped[str] = mapped_column(Text, default="")
    security_readiness: Mapped[str] = mapped_column(String(40), default="Basic")
    pricing_model: Mapped[str] = mapped_column(String(120), default="")
    scalability_score: Mapped[float] = mapped_column(Float, default=0)
    technical_capability_score: Mapped[float] = mapped_column(Float, default=0)
    estimated_pilot_cost_lakh: Mapped[float | None] = mapped_column(Float)
    dpiit_recognized: Mapped[bool] = mapped_column(Boolean, default=False)
    data_source: Mapped[str] = mapped_column(String(100), default="synthetic_demo")
    startup_user_external_id: Mapped[str | None] = mapped_column(String(40))


class Challenge(Base):
    __tablename__ = "challenges"
    id: Mapped[int] = mapped_column(primary_key=True)
    owner_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), index=True)
    title: Mapped[str] = mapped_column(String(240))
    problem_description: Mapped[str] = mapped_column(Text)
    objectives: Mapped[str] = mapped_column(Text, default="")
    department: Mapped[str] = mapped_column(String(160))
    location: Mapped[str] = mapped_column(String(160))
    expected_outcome: Mapped[str] = mapped_column(Text)
    budget: Mapped[float] = mapped_column(Float)
    pilot_duration: Mapped[int] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(30), default="DRAFT")
    ai_generated: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    kpis: Mapped[list["KPI"]] = relationship(cascade="all, delete-orphan")


class KPI(Base):
    __tablename__ = "kpis"
    id: Mapped[int] = mapped_column(primary_key=True)
    challenge_id: Mapped[int] = mapped_column(ForeignKey("challenges.id"))
    name: Mapped[str] = mapped_column(String(160))
    description: Mapped[str] = mapped_column(Text, default="")
    direction: Mapped[str] = mapped_column(String(20), default="increase")
    unit: Mapped[str] = mapped_column(String(40), default="")
    baseline: Mapped[float | None] = mapped_column(Float)
    baseline_period: Mapped[str] = mapped_column(String(120), default="")
    baseline_source: Mapped[str] = mapped_column(String(160), default="")
    baseline_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    baseline_unavailable: Mapped[bool] = mapped_column(Boolean, default=False)
    target: Mapped[float | None] = mapped_column(Float)
    measurement_method: Mapped[str] = mapped_column(Text, default="")
    time_period: Mapped[str] = mapped_column(String(80), default="pilot")
    approved: Mapped[bool] = mapped_column(Boolean, default=False)


class StartupMatch(Base):
    __tablename__ = "startup_matches"
    id: Mapped[int] = mapped_column(primary_key=True)
    challenge_id: Mapped[int] = mapped_column(ForeignKey("challenges.id"))
    startup_id: Mapped[int] = mapped_column(ForeignKey("startups.id"))
    ai_match_score: Mapped[float] = mapped_column(Float)
    problem_fit: Mapped[float] = mapped_column(Float)
    technology_fit: Mapped[float] = mapped_column(Float)
    pilot_readiness: Mapped[float] = mapped_column(Float)
    government_experience: Mapped[float] = mapped_column(Float)
    security: Mapped[float] = mapped_column(Float)
    cost_feasibility: Mapped[float] = mapped_column(Float)
    scalability: Mapped[float] = mapped_column(Float)
    explanation: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class StartupSelection(Base):
    __tablename__ = "startup_selections"
    id: Mapped[int] = mapped_column(primary_key=True)
    challenge_id: Mapped[int] = mapped_column(ForeignKey("challenges.id"), unique=True)
    startup_id: Mapped[int] = mapped_column(ForeignKey("startups.id"))
    status: Mapped[str] = mapped_column(String(20), default="SELECTED")
    selected_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class PilotInvitation(Base):
    __tablename__ = "pilot_invitations"
    id: Mapped[int] = mapped_column(primary_key=True)
    challenge_id: Mapped[int] = mapped_column(ForeignKey("challenges.id"))
    startup_id: Mapped[int] = mapped_column(ForeignKey("startups.id"))
    government_user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    startup_user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    pilot_id: Mapped[int | None] = mapped_column(ForeignKey("pilots.id"))
    status: Mapped[str] = mapped_column(String(30), default="INVITED")
    message: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    responded_at: Mapped[datetime | None] = mapped_column(DateTime)
    response_comment: Mapped[str] = mapped_column(Text, default="")
    government_response: Mapped[str] = mapped_column(Text, default="")


class Notification(Base):
    __tablename__ = "notifications"
    id: Mapped[int] = mapped_column(primary_key=True)
    recipient_user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    type: Mapped[str] = mapped_column(String(60))
    title: Mapped[str] = mapped_column(String(200))
    message: Mapped[str] = mapped_column(Text, default="")
    related_entity_id: Mapped[int | None] = mapped_column(Integer)
    is_read: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class Pilot(Base):
    __tablename__ = "pilots"
    id: Mapped[int] = mapped_column(primary_key=True)
    challenge_id: Mapped[int] = mapped_column(ForeignKey("challenges.id"))
    startup_id: Mapped[int] = mapped_column(ForeignKey("startups.id"))
    start_date: Mapped[date] = mapped_column(Date)
    end_date: Mapped[date] = mapped_column(Date)
    location: Mapped[str] = mapped_column(String(160))
    budget: Mapped[float] = mapped_column(Float)
    status: Mapped[str] = mapped_column(String(30), default="ACTIVE")
    current_day: Mapped[int] = mapped_column(Integer, default=0)
    progress_percentage: Mapped[float] = mapped_column(Float, default=0)
    milestones_completed: Mapped[int] = mapped_column(Integer, default=0)
    total_milestones: Mapped[int] = mapped_column(Integer, default=4)
    issues_flagged: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class Milestone(Base):
    __tablename__ = "milestones"
    id: Mapped[int] = mapped_column(primary_key=True)
    pilot_id: Mapped[int] = mapped_column(ForeignKey("pilots.id"))
    name: Mapped[str] = mapped_column(String(160))
    status: Mapped[str] = mapped_column(String(30), default="PENDING")
    completion_date: Mapped[date | None] = mapped_column(Date)


class PilotIssue(Base):
    __tablename__ = "pilot_issues"
    id: Mapped[int] = mapped_column(primary_key=True)
    pilot_id: Mapped[int] = mapped_column(ForeignKey("pilots.id"))
    kpi_id: Mapped[int] = mapped_column(ForeignKey("kpis.id"))
    severity: Mapped[str] = mapped_column(String(20), default="MEDIUM")
    date: Mapped[date] = mapped_column(Date, default=date.today)
    status: Mapped[str] = mapped_column(String(20), default="OPEN")
    details: Mapped[str] = mapped_column(Text, default="")


class PilotKPIData(Base):
    __tablename__ = "pilot_kpi_data"
    id: Mapped[int] = mapped_column(primary_key=True)
    pilot_id: Mapped[int] = mapped_column(ForeignKey("pilots.id"))
    kpi_id: Mapped[int] = mapped_column(ForeignKey("kpis.id"))
    date: Mapped[date] = mapped_column(Date)
    value: Mapped[float] = mapped_column(Float)
    source: Mapped[str] = mapped_column(String(120), default="csv_upload")
    validated: Mapped[bool] = mapped_column(Boolean, default=False)
    notes: Mapped[str] = mapped_column(Text, default="")


class Checkpoint(Base):
    __tablename__ = "checkpoints"
    id: Mapped[int] = mapped_column(primary_key=True)
    pilot_id: Mapped[int] = mapped_column(ForeignKey("pilots.id"))
    checkpoint_number: Mapped[int] = mapped_column(Integer)
    checkpoint_day: Mapped[int] = mapped_column(Integer)
    scheduled_date: Mapped[date] = mapped_column(Date)
    title: Mapped[str] = mapped_column(String(160), default="")
    objective: Mapped[str] = mapped_column(Text, default="")
    target: Mapped[str] = mapped_column(String(160), default="")
    required_evidence_count: Mapped[int] = mapped_column(Integer, default=1)
    status: Mapped[str] = mapped_column(String(30), default="UPCOMING")
    snapshot: Mapped[str] = mapped_column(Text, default="")
    decision: Mapped[str | None] = mapped_column(String(40))
    reason: Mapped[str] = mapped_column(String(160), default="")
    intervention: Mapped[str] = mapped_column(Text, default="")
    comments: Mapped[str] = mapped_column(Text, default="")
    decision_date: Mapped[datetime | None] = mapped_column(DateTime)
    verification_status: Mapped[str] = mapped_column(String(30), default="PENDING")
    started_at: Mapped[datetime | None] = mapped_column(DateTime)
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime)
    verified_at: Mapped[datetime | None] = mapped_column(DateTime)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime)


class Evidence(Base):
    __tablename__ = "evidence"
    id: Mapped[int] = mapped_column(primary_key=True)
    pilot_id: Mapped[int] = mapped_column(ForeignKey("pilots.id"))
    checkpoint_id: Mapped[int] = mapped_column(ForeignKey("checkpoints.id"))
    uploaded_by: Mapped[str] = mapped_column(String(120), default="pilot_coordinator")
    file_name: Mapped[str] = mapped_column(String(240))
    file_type: Mapped[str] = mapped_column(String(120), default="application/octet-stream")
    file_size: Mapped[int] = mapped_column(Integer, default=0)
    storage_reference: Mapped[str] = mapped_column(String(400))
    description: Mapped[str] = mapped_column(Text, default="")
    evidence_category: Mapped[str] = mapped_column(String(120), default="General Evidence")
    uploaded_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    submission_status: Mapped[str] = mapped_column(String(40), default="UPLOADED")
    submitted_by: Mapped[str | None] = mapped_column(String(120))
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime)
    verification_status: Mapped[str] = mapped_column(String(20), default="PENDING")
    reviewed_by: Mapped[str | None] = mapped_column(String(120))
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime)
    reviewer_comments: Mapped[str] = mapped_column(Text, default="")


class Approval(Base):
    __tablename__ = "approvals"
    id: Mapped[int] = mapped_column(primary_key=True)
    challenge_id: Mapped[int] = mapped_column(ForeignKey("challenges.id"))
    approval_type: Mapped[str] = mapped_column(String(40))
    status: Mapped[str] = mapped_column(String(20), default="PENDING")
    approved_by: Mapped[str | None] = mapped_column(String(120))
    approved_at: Mapped[datetime | None] = mapped_column(DateTime)
    comments: Mapped[str] = mapped_column(Text, default="")


class Evaluation(Base):
    __tablename__ = "evaluations"
    id: Mapped[int] = mapped_column(primary_key=True)
    pilot_id: Mapped[int] = mapped_column(ForeignKey("pilots.id"))
    overall_score: Mapped[float] = mapped_column(Float)
    kpi_achievement_score: Mapped[float] = mapped_column(Float)
    data_quality_score: Mapped[float] = mapped_column(Float)
    operational_score: Mapped[float] = mapped_column(Float)
    recommendation: Mapped[str] = mapped_column(String(20))
    decision: Mapped[str | None] = mapped_column(String(20))
    decision_at: Mapped[datetime | None] = mapped_column(DateTime)
    decision_comments: Mapped[str] = mapped_column(Text, default="")
    ai_summary: Mapped[str] = mapped_column(Text)
    evaluation_mode: Mapped[str] = mapped_column(String(30), default="fallback")
    evaluated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class Activity(Base):
    __tablename__ = "activities"
    id: Mapped[int] = mapped_column(primary_key=True)
    activity_type: Mapped[str] = mapped_column(String(60))
    title: Mapped[str] = mapped_column(String(200))
    description: Mapped[str] = mapped_column(String(300), default="")
    challenge_id: Mapped[int | None] = mapped_column(ForeignKey("challenges.id"))
    pilot_id: Mapped[int | None] = mapped_column(ForeignKey("pilots.id"))
    startup_id: Mapped[int | None] = mapped_column(ForeignKey("startups.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


from datetime import date, datetime, timedelta
import os
from types import SimpleNamespace

os.environ["DATABASE_URL"] = "sqlite:///./test_govinnovate.db"

from fastapi.testclient import TestClient
from sqlalchemy import select

from app import ai_service, main, matching_service
from app.database import SessionLocal
from app.main import app, calculate_kpi_metrics, create_token, normalize_kpi_direction
from app.models import PasswordResetToken, Pilot, Startup, User

client = TestClient(app)


def login_headers(email: str, password: str) -> dict[str, str]:
    main._LOGIN_ATTEMPTS.clear()
    response = client.post("/api/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['token']}"}


def government_headers() -> dict[str, str]:
    return login_headers("gov.officer1@govinnovate.demo", "Gov@12345")


# ---------------------------------------------------------------------------
# 1. Health & Baseline
# ---------------------------------------------------------------------------

def test_health() -> None:
    response = client.get("/")
    assert response.status_code == 200
    assert response.json()["message"] == "GOVINNOVATE AI Backend Running"


def test_startups_endpoint_returns_imported_records() -> None:
    response = client.get("/api/startups", headers=government_headers())
    assert response.status_code == 200
    assert isinstance(response.json(), list)
    assert len(response.json()) > 0


def test_publish_requires_readiness() -> None:
    response = client.post("/api/challenges/999/publish", headers=government_headers())
    assert response.status_code == 404


def test_file_credentials_can_be_disabled(monkeypatch) -> None:
    monkeypatch.setenv("GOVINNOVATE_ALLOW_FILE_CREDENTIALS", "false")
    assert main.find_credential("gov.officer1@govinnovate.demo", "Gov@12345") is None


# ---------------------------------------------------------------------------
# 2. Demo Access
# ---------------------------------------------------------------------------

def test_demo_access_is_disabled_by_default(monkeypatch) -> None:
    monkeypatch.setattr(main, "DEMO_ACCESS_ENABLED", False)
    response = client.post("/api/auth/demo")
    assert response.status_code == 404


def test_demo_access_requires_a_strong_auth_secret(monkeypatch) -> None:
    monkeypatch.setattr(main, "DEMO_ACCESS_ENABLED", True)
    monkeypatch.setattr(main, "AUTH_SECRET", "development-only-change-this-secret")
    response = client.post("/api/auth/demo")
    assert response.status_code == 503


def test_demo_session_is_read_only(monkeypatch) -> None:
    monkeypatch.setattr(main, "DEMO_ACCESS_ENABLED", True)
    monkeypatch.setattr(main, "AUTH_SECRET", "test-demo-auth-secret-that-is-long-enough")
    response = client.post("/api/auth/demo")
    assert response.status_code == 200
    token = response.json()["token"]
    headers = {"Authorization": f"Bearer {token}"}

    identity = client.get("/api/auth/me", headers=headers)
    assert identity.status_code == 200
    assert identity.json()["is_demo"] is True

    write_response = client.post("/api/challenges", headers=headers, json={})
    assert write_response.status_code == 403


# ---------------------------------------------------------------------------
# 3. Authentication, Token Revocation, Rate Limiting & Password Reset
# ---------------------------------------------------------------------------

def test_invalid_login_and_rate_limiting() -> None:
    main._LOGIN_ATTEMPTS.clear()
    for _ in range(main.LOGIN_MAX_FAILURES):
        resp = client.post("/api/auth/login", json={"email": "gov.officer1@govinnovate.demo", "password": "WrongPassword!"})
        assert resp.status_code == 401

    blocked = client.post("/api/auth/login", json={"email": "gov.officer1@govinnovate.demo", "password": "WrongPassword!"})
    assert blocked.status_code == 429
    main._LOGIN_ATTEMPTS.clear()


def test_token_signature_expiration_and_logout_revocation() -> None:
    headers = government_headers()
    token = headers["Authorization"].split(" ", 1)[1]

    # Tampered signature rejected
    encoded, sig = token.split(".", 1)
    tampered = f"{encoded}.{'0' * len(sig)}"
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {tampered}"}).status_code == 401

    # Expired token rejected
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == "gov.officer1@govinnovate.demo"))
        assert user is not None
        expired_payload = f"{user.id}:{user.email}:{user.role}:{int(datetime.utcnow().timestamp()) - 10}:expjti:{user.token_version or 1}".encode()
        import base64, hmac, hashlib
        enc = base64.urlsafe_b64encode(expired_payload).decode().rstrip("=")
        exp_sig = hmac.new(main.AUTH_SECRET.encode(), enc.encode(), hashlib.sha256).hexdigest()
        assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {enc}.{exp_sig}"}).status_code == 401

    # Logout genuinely revokes token
    logout_resp = client.post("/api/auth/logout", headers=headers)
    assert logout_resp.status_code == 200
    assert logout_resp.json()["logged_out"] is True
    assert client.get("/api/auth/me", headers=headers).status_code == 401


def test_password_reset_security_and_single_use(monkeypatch) -> None:
    # Ensure user exists
    gov2_headers = login_headers("gov.officer2@govinnovate.demo", "Gov@67890")
    assert client.get("/api/auth/me", headers=gov2_headers).status_code == 200

    captured_tokens: list[str] = []

    def fake_send_email(recipient: str, raw_token: str) -> bool:
        captured_tokens.append(raw_token)
        return True

    monkeypatch.setattr(main, "send_password_reset_email", fake_send_email)

    forgot_resp = client.post("/api/auth/forgot-password", json={"email": "gov.officer2@govinnovate.demo"})
    assert forgot_resp.status_code == 200
    assert "reset_token" not in forgot_resp.json()
    assert len(captured_tokens) == 1
    raw_token = captured_tokens[0]

    # DB stores hash, not raw token
    with SessionLocal() as db:
        row = db.scalar(select(PasswordResetToken).where(PasswordResetToken.token == raw_token))
        assert row is None

    # Expired reset token rejected
    with SessionLocal() as db:
        hashed = main.hash_reset_token(raw_token)
        row = db.scalar(select(PasswordResetToken).where(PasswordResetToken.token == hashed))
        assert row is not None
        row.expires_at = datetime.utcnow() - timedelta(minutes=5)
        db.commit()

    expired_resp = client.post("/api/auth/reset-password", json={"token": raw_token, "password": "NewGovPassword@1"})
    assert expired_resp.status_code == 400

    # Re-issue fresh token (invalidates prior ones) and complete reset
    forgot_resp2 = client.post("/api/auth/forgot-password", json={"email": "gov.officer2@govinnovate.demo"})
    assert forgot_resp2.status_code == 200
    fresh_token = captured_tokens[-1]

    reset_resp = client.post("/api/auth/reset-password", json={"token": fresh_token, "password": "NewGovPassword@1"})
    assert reset_resp.status_code == 200

    # Prior token from gov2 is invalidated via token_version bump
    assert client.get("/api/auth/me", headers=gov2_headers).status_code == 401

    # Reused reset token rejected
    reuse_resp = client.post("/api/auth/reset-password", json={"token": fresh_token, "password": "AnotherPassword@1"})
    assert reuse_resp.status_code == 400

    # Login works with new password; restore original password afterwards
    new_headers = login_headers("gov.officer2@govinnovate.demo", "NewGovPassword@1")
    change_resp = client.post(
        "/api/auth/change-password",
        headers=new_headers,
        json={"current_password": "NewGovPassword@1", "new_password": "Gov@67890"},
    )
    assert change_resp.status_code == 200


# ---------------------------------------------------------------------------
# 4. Resource-Level Authorization (IDOR Prevention) & Activity Scoping
# ---------------------------------------------------------------------------

def test_resource_level_authorization_and_scoped_activity() -> None:
    gov1 = login_headers("gov.officer1@govinnovate.demo", "Gov@12345")
    gov2 = login_headers("gov.officer2@govinnovate.demo", "Gov@67890")
    pilot1 = login_headers("pilot1@govinnovate.demo", "Pilot@12345")
    pilot2 = login_headers("pilot2@govinnovate.demo", "Pilot@67890")

    # Gov1 creates a challenge
    ch_resp = client.post(
        "/api/challenges",
        headers=gov1,
        json={
            "title": "IDOR Isolation Challenge",
            "problem_description": "Test resource ownership isolation.",
            "objectives": "Verify strict authorization",
            "department": "IT",
            "location": "Delhi",
            "expected_outcome": "100% isolation",
            "budget": 1000000,
            "pilot_duration": 30,
            "kpis": [
                {
                    "name": "Service Uptime",
                    "description": "Uptime",
                    "direction": "HIGHER_IS_BETTER",
                    "unit": "%",
                    "baseline": 80,
                    "target": 95,
                    "approved": True,
                }
            ],
        },
    )
    assert ch_resp.status_code == 200
    challenge_id = ch_resp.json()["id"]

    # Gov2 cannot read or modify Gov1's challenge
    assert client.get(f"/api/challenges/{challenge_id}", headers=gov2).status_code == 403
    assert client.delete(f"/api/challenges/{challenge_id}", headers=gov2).status_code == 403

    # Find a startup owned by PILOT001 and a startup owned by PILOT002
    with SessionLocal() as db:
        st1 = db.scalar(select(Startup).where(Startup.startup_user_external_id == "PILOT001", Startup.startup_id != "ST-0001"))
        st2 = db.scalar(select(Startup).where(Startup.startup_user_external_id == "PILOT002", Startup.startup_id != "ST-0001"))
        assert st1 is not None and st2 is not None
        st1_id, st1_ext = st1.id, st1.startup_id
        st2_ext = st2.startup_id

    # Pilot1 can view own startup, cannot view Pilot2's startup
    assert client.get(f"/api/startups/{st1_ext}", headers=pilot1).status_code == 200
    assert client.get(f"/api/startups/{st2_ext}", headers=pilot1).status_code == 403

    # Gov1 invites st1 (owned by pilot1)
    inv_resp = client.post(
        f"/api/challenges/{challenge_id}/startup-invitations?startup_id={st1_id}",
        headers=gov1,
        json={"message": "Pilot invitation"},
    )
    assert inv_resp.status_code == 200
    invitation_id = inv_resp.json()["id"]

    # Pilot2 cannot access or accept Pilot1's invitation
    assert client.get(f"/api/pilot-invitations/{invitation_id}", headers=pilot2).status_code == 404
    assert client.post(f"/api/pilot-invitations/{invitation_id}/accept", headers=pilot2).status_code == 404

    # Pilot1 accepts and Gov1 creates pilot
    assert client.post(f"/api/pilot-invitations/{invitation_id}/accept", headers=pilot1).status_code == 200
    pilot_resp = client.post(
        "/api/pilots",
        headers=gov1,
        json={
            "challenge_id": challenge_id,
            "startup_id": st1_id,
            "location": "Delhi",
            "budget": 1000000,
            "duration": 30,
            "start_date": "2026-01-01",
        },
    )
    assert pilot_resp.status_code == 200
    pilot_id = pilot_resp.json()["id"]
    assert client.post(f"/api/pilots/{pilot_id}/start", headers=pilot1).status_code == 200

    # Pilot2 cannot access Pilot1's pilot, milestones, KPIs, or upload evidence
    assert client.get(f"/api/pilots/{pilot_id}", headers=pilot2).status_code == 403
    assert client.get(f"/api/pilots/{pilot_id}/kpis", headers=pilot2).status_code == 403
    ms = client.get(f"/api/pilots/{pilot_id}/milestones", headers=pilot1).json()
    assert client.patch(f"/api/pilots/{pilot_id}/milestones/{ms[0]['id']}?status=COMPLETED", headers=pilot2).status_code == 403

    # Checkpoints and evidence upload security (valid PDF vs spoofed PDF + path traversal filename)
    cps = client.get(f"/api/pilots/{pilot_id}/checkpoints", headers=pilot1).json()
    cp_id = cps[0]["id"]
    bad_pdf = client.post(
        f"/api/pilots/{pilot_id}/checkpoints/{cp_id}/evidence",
        headers=pilot1,
        files={"file": ("../../evil.pdf", b"NOT_A_PDF", "application/pdf")},
    )
    assert bad_pdf.status_code == 400

    good_pdf = client.post(
        f"/api/pilots/{pilot_id}/checkpoints/{cp_id}/evidence",
        headers=pilot1,
        files={"file": ("../../report.pdf", b"%PDF-1.4 sample content", "application/pdf")},
    )
    assert good_pdf.status_code == 200
    assert good_pdf.json()["file_name"] == "report.pdf"
    evidence_id = good_pdf.json()["id"]

    # Pilot2 and Gov2 cannot download Pilot1's evidence
    assert client.get(f"/api/evidence/{evidence_id}/download", headers=pilot2).status_code == 403
    assert client.get(f"/api/evidence/{evidence_id}/download", headers=gov2).status_code == 403
    assert client.get(f"/api/evidence/{evidence_id}/download", headers=pilot1).status_code == 200
    assert client.get(f"/api/evidence/{evidence_id}/download", headers=gov1).status_code == 200

    # Scoped activity check: Pilot2 must not see Pilot1's pilot activities
    pilot2_activity = client.get("/api/settings/activity", headers=pilot2).json()
    assert all(item["pilot_id"] != pilot_id and item["challenge_id"] != challenge_id for item in pilot2_activity)


# ---------------------------------------------------------------------------
# 5. KPI Calculations & Issue Detection
# ---------------------------------------------------------------------------

def test_kpi_calculations_directions_and_edge_cases() -> None:
    assert normalize_kpi_direction("INCREASE") == "HIGHER_IS_BETTER"
    assert normalize_kpi_direction("HIGHER_IS_BETTER") == "HIGHER_IS_BETTER"
    assert normalize_kpi_direction("DECREASE") == "LOWER_IS_BETTER"
    assert normalize_kpi_direction("LOWER_IS_BETTER") == "LOWER_IS_BETTER"

    # Higher is better - achieved
    m1 = calculate_kpi_metrics(baseline=50, target=80, current=85, direction="HIGHER_IS_BETTER")
    assert m1["target_status"] == "ACHIEVED"
    assert m1["status"] == "SUCCESS"
    assert m1["improvement_percentage"] == 70.0

    # Lower is better - not achieved
    m2 = calculate_kpi_metrics(baseline=20, target=10, current=15, direction="LOWER_IS_BETTER")
    assert m2["target_status"] == "NOT_YET_ACHIEVED"
    assert m2["achievement_percentage"] == 50.0

    # Zero baseline protection (no division by zero, still computes achievement)
    m3 = calculate_kpi_metrics(baseline=0, target=100, current=60, direction="INCREASE")
    assert m3["improvement_percentage"] is None
    assert m3["achievement_percentage"] == 60.0
    assert m3["target_status"] == "NOT_YET_ACHIEVED"

    # Missing baseline / missing target
    m4 = calculate_kpi_metrics(baseline=None, target=80, current=70, direction="INCREASE")
    assert m4["target_status"] == "BASELINE_DATA_UNAVAILABLE"

    m5 = calculate_kpi_metrics(baseline=50, target=None, current=70, direction="INCREASE")
    assert m5["target_status"] == "TARGET_NOT_SET"


def test_kpi_issue_creation_and_resolution_for_both_directions() -> None:
    gov = government_headers()
    pilot_hdrs = login_headers("pilot1@govinnovate.demo", "Pilot@12345")

    created = client.post(
        "/api/challenges",
        headers=gov,
        json={
            "title": "Dual Direction KPI Test",
            "problem_description": "Verify higher and lower KPI issue messages.",
            "objectives": "Verify issues",
            "department": "Transport",
            "location": "Pune",
            "expected_outcome": "Targets met",
            "budget": 1000000,
            "pilot_duration": 30,
            "kpis": [
                {"name": "System Uptime", "direction": "HIGHER_IS_BETTER", "unit": "%", "baseline": 80, "target": 95, "approved": True},
                {"name": "Response Latency", "direction": "LOWER_IS_BETTER", "unit": "ms", "baseline": 500, "target": 200, "approved": True},
            ],
        },
    ).json()
    ch_id = created["id"]
    uptime_kpi_id = created["kpis"][0]["id"]
    latency_kpi_id = created["kpis"][1]["id"]

    with SessionLocal() as db:
        st1 = db.scalar(select(Startup).where(Startup.startup_user_external_id == "PILOT001", Startup.startup_id != "ST-0001"))
        st1_id = st1.id

    inv = client.post(f"/api/challenges/{ch_id}/startup-invitations?startup_id={st1_id}", headers=gov, json={"message": "go"}).json()
    client.post(f"/api/pilot-invitations/{inv['id']}/accept", headers=pilot_hdrs)
    pilot_id = client.post("/api/pilots", headers=gov, json={"challenge_id": ch_id, "startup_id": st1_id, "location": "Pune", "budget": 1000000, "duration": 30, "start_date": "2020-01-01"}).json()["id"]

    # Record failing values for both directions
    client.post(f"/api/pilots/{pilot_id}/kpis/measurements", headers=pilot_hdrs, json={"kpi_id": uptime_kpi_id, "date": "2020-01-05", "value": 85})
    client.post(f"/api/pilots/{pilot_id}/kpis/measurements", headers=pilot_hdrs, json={"kpi_id": latency_kpi_id, "date": "2020-01-05", "value": 320})

    issues = client.get(f"/api/pilots/{pilot_id}/issues", headers=gov).json()
    assert len(issues) == 2
    assert all(issue["status"] == "OPEN" for issue in issues)
    details_by_kpi = {issue["kpi_id"]: issue["details"] for issue in issues}
    assert "below the approved target" in details_by_kpi[uptime_kpi_id]
    assert "exceeds the approved target" in details_by_kpi[latency_kpi_id]

    # Resolve both by meeting targets
    client.post(f"/api/pilots/{pilot_id}/kpis/measurements", headers=pilot_hdrs, json={"kpi_id": uptime_kpi_id, "date": "2020-01-10", "value": 97})
    client.post(f"/api/pilots/{pilot_id}/kpis/measurements", headers=pilot_hdrs, json={"kpi_id": latency_kpi_id, "date": "2020-01-10", "value": 180})

    resolved_issues = client.get(f"/api/pilots/{pilot_id}/issues", headers=gov).json()
    assert all(issue["status"] == "RESOLVED" for issue in resolved_issues)


# ---------------------------------------------------------------------------
# 6. AI & Matching Resilience Tests
# ---------------------------------------------------------------------------

def test_challenge_analysis_exposes_fallback_and_ai_modes(monkeypatch) -> None:
    payload = {
        "title": "Smart Waste Routing",
        "problem_description": "Inefficient waste collection routes increase fuel costs.",
        "department": "Sanitation",
        "location": "Pune",
        "expected_outcome": "Reduce fuel consumption by 20%",
        "budget": 1250000,
        "pilot_duration": 90,
        "tags": ["Waste Management", "Route Optimization"],
    }

    # Missing API key -> fallback
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    resp = client.post("/api/challenges/analyze", headers=government_headers(), json=payload)
    assert resp.status_code == 200
    assert resp.json()["analysis_mode"] == "fallback"
    assert resp.json()["ai_generated"] is False
    assert resp.json()["fallback_reason"] == "missing_api_key"

    # Invalid JSON / missing fields -> fallback
    class FakeClientInvalid:
        class chat:
            class completions:
                @staticmethod
                def create(**kwargs):
                    return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content='{"unexpected": true}'))])

    monkeypatch.setattr(ai_service, "_get_openai_client", lambda timeout=18.0: (FakeClientInvalid(), "gpt-4o-mini", None))
    resp_invalid = client.post("/api/challenges/analyze", headers=government_headers(), json=payload)
    assert resp_invalid.status_code == 200
    assert resp_invalid.json()["analysis_mode"] == "fallback"
    assert resp_invalid.json()["fallback_reason"] == "invalid_response"

    # Timeout / API exception -> fallback
    class FakeClientTimeout:
        class chat:
            class completions:
                @staticmethod
                def create(**kwargs):
                    raise TimeoutError("Request timed out")

    monkeypatch.setattr(ai_service, "_get_openai_client", lambda timeout=18.0: (FakeClientTimeout(), "gpt-4o-mini", None))
    resp_timeout = client.post("/api/challenges/analyze", headers=government_headers(), json=payload)
    assert resp_timeout.status_code == 200
    assert resp_timeout.json()["analysis_mode"] == "fallback"
    assert resp_timeout.json()["fallback_reason"] == "api_error"

    # Valid AI response -> ai mode
    class FakeClientValid:
        class chat:
            class completions:
                @staticmethod
                def create(**kwargs):
                    return SimpleNamespace(
                        choices=[
                            SimpleNamespace(
                                message=SimpleNamespace(
                                    content='{"problem_profile": {"domain": "Waste Management"}, "objectives": ["Optimize collection"], "suggested_kpis": [{"name": "Fuel Reduction", "direction": "decrease", "unit": "%", "target": 20}]}'
                                )
                            )
                        ]
                    )

    monkeypatch.setattr(ai_service, "_get_openai_client", lambda timeout=18.0: (FakeClientValid(), "gpt-4o-mini", None))
    resp_ai = client.post("/api/challenges/analyze", headers=government_headers(), json=payload)
    assert resp_ai.status_code == 200
    assert resp_ai.json()["analysis_mode"] == "ai"
    assert resp_ai.json()["ai_generated"] is True


def test_matches_include_vector_engine_and_handle_ai_failures(monkeypatch) -> None:
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    headers = government_headers()
    created = client.post(
        "/api/challenges",
        headers=headers,
        json={
            "title": "Municipal Waste Route Optimization",
            "problem_description": "Optimize waste collection routes using GPS fleet tracking and predictive analytics.",
            "objectives": "Reduce fuel usage and missed pickups",
            "department": "Sanitation",
            "location": "Chennai",
            "expected_outcome": "20% fuel reduction",
            "budget": 2500000,
            "pilot_duration": 90,
            "kpis": [],
        },
    )
    assert created.status_code == 200
    challenge_id = created.json()["id"]
    try:
        matches_resp = client.get(f"/api/challenges/{challenge_id}/matches?minimum_score=0", headers=headers)
        assert matches_resp.status_code == 200
        data = matches_resp.json()
        assert data["matching_mode"] == "vector_rule_fallback"
        assert "TF-IDF" in data["matching_engine"]
        all_matches = data["recommended_startups"] + data["partial_matches"]
        assert len(all_matches) > 0
        assert "vector_similarity" in all_matches[0]

        # Simulate API key present but both embedding and reranking fail -> falls back cleanly
        monkeypatch.setattr(matching_service, "_resolve_openai_config", lambda: ("sk-test", None, "gpt-4o-mini"))
        monkeypatch.setattr(matching_service, "compute_text_embeddings", lambda texts: None)
        monkeypatch.setattr(matching_service, "rerank_startup_candidates", lambda ch, cands: None)
        fallback_resp = client.get(f"/api/challenges/{challenge_id}/matches?minimum_score=0", headers=headers)
        assert fallback_resp.status_code == 200
        assert fallback_resp.json()["matching_mode"] == "vector_rule_fallback"

        # No matching startup when threshold is 100
        no_match = client.get(f"/api/challenges/{challenge_id}/matches?minimum_score=100", headers=headers)
        assert no_match.status_code == 200
        assert no_match.json()["status"] == "NO_MATCH"
    finally:
        client.delete(f"/api/challenges/{challenge_id}", headers=headers)


# ---------------------------------------------------------------------------
# 7. Pilot Telemetry & Evaluation End-to-End
# ---------------------------------------------------------------------------

def test_pilot_telemetry_and_evaluation_summary(monkeypatch) -> None:
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    gov_headers = government_headers()
    pilot_headers = login_headers("pilot1@govinnovate.demo", "Pilot@12345")

    created = client.post(
        "/api/challenges",
        headers=gov_headers,
        json={
            "title": "Water Quality Sensor Pilot",
            "problem_description": "Monitor water quality in real-time using IoT sensors.",
            "objectives": "Improve water quality monitoring",
            "department": "Water Resources",
            "location": "Bengaluru",
            "expected_outcome": "98% uptime",
            "budget": 1500000,
            "pilot_duration": 30,
            "kpis": [
                {
                    "name": "Service Uptime",
                    "description": "Platform availability",
                    "direction": "increase",
                    "unit": "%",
                    "baseline": 80,
                    "target": 98,
                    "approved": True,
                }
            ],
        },
    )
    assert created.status_code == 200
    challenge_id = created.json()["id"]
    kpi_id = created.json()["kpis"][0]["id"]

    with SessionLocal() as db:
        st1 = db.scalar(select(Startup).where(Startup.startup_user_external_id == "PILOT001", Startup.startup_id != "ST-0001"))
        assert st1 is not None
        startup_id = st1.id

    inv = client.post(
        f"/api/challenges/{challenge_id}/startup-invitations?startup_id={startup_id}",
        headers=gov_headers,
        json={"message": "Join pilot"},
    )
    assert inv.status_code == 200
    invitation_id = inv.json()["id"]

    acc = client.post(f"/api/pilot-invitations/{invitation_id}/accept", headers=pilot_headers)
    assert acc.status_code == 200

    pilot_resp = client.post(
        "/api/pilots",
        headers=gov_headers,
        json={
            "challenge_id": challenge_id,
            "startup_id": startup_id,
            "location": "Bengaluru",
            "budget": 1500000,
            "duration": 1,
            "start_date": "2020-01-01",
        },
    )
    assert pilot_resp.status_code == 200
    pilot_id = pilot_resp.json()["id"]

    template = client.get(f"/api/pilots/{pilot_id}/data/template", headers=pilot_headers)
    assert template.status_code == 200
    assert "date,Service Uptime" in template.text

    meas = client.post(
        f"/api/pilots/{pilot_id}/kpis/measurements",
        headers=pilot_headers,
        json={"kpi_id": kpi_id, "date": "2020-01-02", "value": 98.5, "notes": "Live sensor feed"},
    )
    assert meas.status_code == 200

    kpis = client.get(f"/api/pilots/{pilot_id}/kpis", headers=gov_headers).json()
    assert kpis[0]["sources"] == ["manual_entry"]
    assert kpis[0]["measurement_count"] == 1

    with SessionLocal() as db:
        pilot_row = db.get(Pilot, pilot_id)
        assert pilot_row is not None
        pilot_row.end_date = date(2020, 1, 2)
        db.commit()

    eval_resp = client.post(f"/api/pilots/{pilot_id}/evaluate", headers=gov_headers)
    assert eval_resp.status_code == 200
    eval_body = eval_resp.json()
    assert eval_body["evaluation_mode"] == "fallback"
    assert "manual_entry" in eval_body["ai_summary"]
    assert "synthetic KPI measurements" not in eval_body["ai_summary"]

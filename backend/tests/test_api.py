from datetime import date
import os

os.environ["DATABASE_URL"] = "sqlite:///./test_govinnovate.db"

from fastapi.testclient import TestClient

from app.database import SessionLocal
from app.main import app
from app import main
from app.models import Pilot

client = TestClient(app)


def government_headers() -> dict[str, str]:
    response = client.post("/api/auth/login", json={"email": "gov.officer1@govinnovate.demo", "password": "Gov@12345"})
    assert response.status_code == 200
    return {"Authorization": f"Bearer {response.json()['token']}"}


def test_health() -> None:
    response = client.get("/")
    assert response.status_code == 200
    assert response.json()["message"] == "GOVINNOVATE AI Backend Running"


def test_startups_endpoint_returns_imported_records() -> None:
    response = client.get("/api/startups", headers=government_headers())
    assert response.status_code == 200
    assert isinstance(response.json(), list)


def test_publish_requires_readiness() -> None:
    response = client.post("/api/challenges/999/publish", headers=government_headers())
    assert response.status_code == 404


def test_file_credentials_can_be_disabled(monkeypatch) -> None:
    monkeypatch.setenv("GOVINNOVATE_ALLOW_FILE_CREDENTIALS", "false")
    response = client.post("/api/auth/login", json={"email": "gov.officer1@govinnovate.demo", "password": "Gov@12345"})
    assert response.status_code == 401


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


def test_challenge_analysis_exposes_fallback_mode(monkeypatch) -> None:
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    response = client.post(
        "/api/challenges/analyze",
        headers=government_headers(),
        json={
            "title": "Smart Waste Routing",
            "problem_description": "Inefficient waste collection routes increase fuel costs.",
            "department": "Sanitation",
            "location": "Pune",
            "expected_outcome": "Reduce fuel consumption by 20%",
            "budget": 1250000,
            "pilot_duration": 90,
            "tags": ["Waste Management", "Route Optimization"],
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["analysis_mode"] == "fallback"
    assert body["ai_generated"] is False
    assert body["fallback_reason"] == "missing_api_key"
    assert len(body["suggested_kpis"]) >= 3


def test_matches_include_vector_engine_metadata(monkeypatch) -> None:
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
    finally:
        client.delete(f"/api/challenges/{challenge_id}", headers=headers)


def test_pilot_telemetry_and_evaluation_summary(monkeypatch) -> None:
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    gov_headers = government_headers()
    pilot_login = client.post("/api/auth/login", json={"email": "pilot1@govinnovate.demo", "password": "Pilot@12345"})
    assert pilot_login.status_code == 200
    pilot_headers = {"Authorization": f"Bearer {pilot_login.json()['token']}"}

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

    startups = client.get("/api/startups", headers=gov_headers).json()
    startup_id = startups[0]["id"]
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
        json={"kpi_id": kpi_id, "date": "2026-01-02", "value": 98.5, "notes": "Live sensor feed"},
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


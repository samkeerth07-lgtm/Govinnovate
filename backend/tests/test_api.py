import os

os.environ["DATABASE_URL"] = "sqlite:///./test_govinnovate.db"

from fastapi.testclient import TestClient

from app.main import app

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
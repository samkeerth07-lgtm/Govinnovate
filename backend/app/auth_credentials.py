import csv
import os
from pathlib import Path


DATA_DIR = Path(__file__).resolve().parent.parent / "data"
DATASETS = (
    ("government_users.csv", "government_id"),
    ("pilot_users.csv", "pilot_id"),
)


def find_credential(email: str, password: str) -> dict | None:
    allow_file_credentials = os.getenv("GOVINNOVATE_ALLOW_FILE_CREDENTIALS", "true").strip().lower() in {"1", "true", "yes"}
    if not allow_file_credentials:
        return None

    normalized_email = email.strip().lower()
    for filename, id_field in DATASETS:
        with (DATA_DIR / filename).open(newline="", encoding="utf-8") as csv_file:
            for record in csv.DictReader(csv_file):
                if record["email"].strip().lower() == normalized_email and record["password"] == password:
                    return {"external_id": record[id_field], "email": record["email"].strip().lower(), "full_name": record["name"].strip(), "role": record["role"].strip().lower()}
    return None


def find_account_by_external_id(external_id: str) -> dict | None:
    for filename, id_field in DATASETS:
        with (DATA_DIR / filename).open(newline="", encoding="utf-8") as csv_file:
            for record in csv.DictReader(csv_file):
                if record[id_field].strip() == external_id and record["role"].strip().lower() in {"pilot", "startup"}:
                    return {"external_id": external_id, "email": record["email"].strip().lower(), "full_name": record["name"].strip(), "role": record["role"].strip().lower()}
    return None


def list_pilot_credentials() -> list[dict]:
    allow_file_credentials = os.getenv("GOVINNOVATE_ALLOW_FILE_CREDENTIALS", "true").strip().lower() in {"1", "true", "yes"}
    if not allow_file_credentials:
        return []
    accounts: list[dict] = []
    with (DATA_DIR / "pilot_users.csv").open(newline="", encoding="utf-8") as csv_file:
        for record in csv.DictReader(csv_file):
            accounts.append({
                "external_id": record["pilot_id"].strip(),
                "email": record["email"].strip().lower(),
                "full_name": record["name"].strip(),
                "role": record["role"].strip().lower(),
            })
    return accounts

from pathlib import Path

import pandas as pd
from sqlalchemy import func, select

from app.database import Base, SessionLocal, engine
from app.models import Startup

EXPECTED_COLUMNS = {"startup_id", "startup_name", "description", "industry", "technologies", "problem_domains", "funding_stage", "city", "country", "team_size", "pilot_ready", "government_experience", "previous_deployments", "security_readiness", "pricing_model", "scalability_score", "technical_capability_score", "estimated_pilot_cost_lakh", "dpiit_recognized", "data_source"}


def as_bool(value: object) -> bool:
    return str(value).strip().lower() in {"true", "1", "yes", "y"}


def main() -> None:
    csv_path = Path("data") / "startups.csv"
    if not csv_path.exists():
        raise FileNotFoundError(f"Required dataset not found: {csv_path}")
    frame = pd.read_csv(csv_path)
    if len(frame) < 299:
        raise ValueError(f"Expected approximately 300 startup records, found {len(frame)}")
    missing = EXPECTED_COLUMNS - set(frame.columns)
    if missing:
        raise ValueError(f"Dataset is missing columns: {sorted(missing)}")
    Base.metadata.create_all(engine)
    with SessionLocal.begin() as session:
        existing_count = session.scalar(select(func.count(Startup.id))) or 0
        if existing_count == 0 and engine.url.get_backend_name() == "sqlite":
            Startup.__table__.drop(engine, checkfirst=True)
            Startup.__table__.create(engine)
        existing = {row[0] for row in session.execute(select(Startup.startup_id))}
        inserted = 0
        skipped = 0
        excluded = 0
        for record in frame.to_dict(orient="records"):
            startup_id = str(record["startup_id"])
            startup_name = str(record["startup_name"]).strip()
            if startup_id == "ST-0001" or startup_name.lower().startswith("healthsystems"):
                excluded += 1
                continue
            if startup_id in existing:
                skipped += 1
                continue
            values = {key: record.get(key) for key in EXPECTED_COLUMNS if key in record}
            for key in ("pilot_ready", "dpiit_recognized"):
                values[key] = as_bool(values[key])
            values["startup_id"] = startup_id
            session.add(Startup(**values))
            inserted += 1
        print("Starting startup import...")
        print(f"CSV records found: {len(frame)}")
        print(f"Existing startups: {existing_count}")
        print(f"Inserted: {inserted}")
        print(f"Skipped duplicates: {skipped}")
        print(f"Excluded Healthsystem 001: {excluded}")
        print(f"Final valid database count: {session.scalar(select(func.count(Startup.id)).where(Startup.startup_id != 'ST-0001', ~Startup.startup_name.ilike('HealthSystems%')))}")
        print("Import completed successfully.")


if __name__ == "__main__":
    main()
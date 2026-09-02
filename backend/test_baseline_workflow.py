from datetime import date

from app.main import build_checkpoint_schedule, calculate_kpi_metrics


def test_lower_is_better_workflow():
    metrics = calculate_kpi_metrics(baseline=18, target=8, current=10, direction="LOWER_IS_BETTER")
    assert abs(metrics["improvement_percentage"] - 44.44) < 0.1
    assert abs(metrics["achievement_percentage"] - 80.0) < 0.1
    assert metrics["target_status"] == "NOT_YET_ACHIEVED"
    assert metrics["status"] in {"ON_TRACK", "NEAR_TARGET", "AT_RISK"}


def test_higher_is_better_workflow():
    metrics = calculate_kpi_metrics(baseline=60, target=85, current=78, direction="HIGHER_IS_BETTER")
    assert abs(metrics["improvement_percentage"] - 30.0) < 0.1
    assert abs(metrics["achievement_percentage"] - 72.0) < 0.1
    assert metrics["target_status"] == "NOT_YET_ACHIEVED"
    assert metrics["status"] == "NEAR_TARGET"


def test_no_data_waits_for_measurement():
    metrics = calculate_kpi_metrics(baseline=18, target=8, current=None, direction="LOWER_IS_BETTER")
    assert metrics["status"] == "WAITING_FOR_PILOT_DATA"
    assert metrics["improvement_percentage"] is None
    assert metrics["achievement_percentage"] is None


def test_checkpoint_schedule_for_90_day_pilot():
    checkpoints = build_checkpoint_schedule(date(2026, 1, 1), date(2026, 3, 31))
    assert [checkpoint["day"] for checkpoint in checkpoints] == [30, 60, 90]

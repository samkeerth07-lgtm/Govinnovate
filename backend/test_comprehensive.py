#!/usr/bin/env python3
"""Comprehensive end-to-end test of the GOVINNOVATE AI matching system."""

import httpx


def run_comprehensive_check() -> int:
    client = httpx.Client(timeout=15)

    print("=" * 70)
    print("GOVINNOVATE - Comprehensive End-to-End Test")
    print("=" * 70)

    tests_passed = 0
    tests_total = 0

    def test(name, condition, details=""):
        nonlocal tests_passed, tests_total
        tests_total += 1
        status = "✓ PASS" if condition else "✗ FAIL"
        print(f"\n{status}: {name}")
        if details:
            print(f"       {details}")
        if condition:
            tests_passed += 1
        return condition

    def match_items(response_data):
        return response_data.get("recommended_startups", []) + response_data.get("partial_matches", [])

    print("\n[1] Backend Health")
    resp = client.get("http://127.0.0.1:8000/")
    test("Backend is running", resp.status_code == 200)

    print("\n[2] Startup Database")
    resp = client.get("http://127.0.0.1:8000/api/startups")
    test("Can retrieve startups", resp.status_code == 200)
    startups_count = len(resp.json()) if resp.status_code == 200 else 0
    test("Database has startups", startups_count > 0, f"Found {startups_count} startups")

    print("\n[3] Challenge Creation")
    challenge_payload = {
        "title": "Municipal Waste Route Optimization Challenge",
        "problem_description": "Our waste collection operations suffer from inefficient routing patterns, causing excessive fuel consumption, missed pickups, and citizen complaints. We require an intelligent solution to optimize collection routes in real-time with GPS-based fleet tracking.",
        "objectives": "Implement AI-powered route optimization for waste collection",
        "department": "Department of Sanitation",
        "location": "Mumbai, Maharashtra",
        "expected_outcome": "Achieve 20% fuel reduction, eliminate 90% of missed pickups, improve route efficiency by 25%, and boost citizen satisfaction to 4.5/5",
        "budget": 3500000,
        "pilot_duration": 4,
        "kpis": [
            {"name": "Fuel Consumption", "direction": "decrease", "unit": "%", "baseline": 100, "target": 80, "measurement_method": "Fleet tracking", "time_period": "pilot", "approved": True},
            {"name": "Missed Pickups", "direction": "decrease", "unit": "%", "baseline": 12, "target": 2, "measurement_method": "Service logs", "time_period": "pilot", "approved": True},
            {"name": "Route Efficiency", "direction": "increase", "unit": "%", "baseline": 60, "target": 85, "measurement_method": "Route analytics", "time_period": "pilot", "approved": True},
        ],
    }

    resp = client.post("http://127.0.0.1:8000/api/challenges", json=challenge_payload)
    challenge_ok = test("Challenge created successfully", resp.status_code == 200)

    if challenge_ok:
        challenge = resp.json()
        challenge_id = challenge["id"]
        test("Challenge has ID", challenge_id is not None)
        test("Challenge has KPIs", len(challenge.get("kpis", [])) > 0, f"KPIs: {len(challenge.get('kpis', []))}")

        print("\n[4] Challenge Retrieval")
        resp = client.get(f"http://127.0.0.1:8000/api/challenges/{challenge_id}")
        test("Can retrieve challenge by ID", resp.status_code == 200)

        if resp.status_code == 200:
            challenge_data = resp.json()
            test("Challenge title matches", challenge_data["title"] == challenge_payload["title"])
            test("Challenge location is set", challenge_data["location"] == challenge_payload["location"])

        print("\n[5] AI-Powered Startup Matching")
        resp = client.get(f"http://127.0.0.1:8000/api/challenges/{challenge_id}/matches?minimum_score=45")
        test("Can retrieve matches", resp.status_code == 200)

        if resp.status_code == 200:
            match_response = resp.json()
            matches = match_items(match_response)
            test("Match response has status", match_response.get("status") in {"MATCH_FOUND", "PARTIAL_MATCH", "NO_MATCH"})
            test("Found matching startups", len(matches) > 0, f"Found {len(matches)} matches")

            if matches:
                print("\n[6] Scoring Quality")
                top_match = matches[0]
                startup = top_match["startup"]

                test("Top startup is returned", startup["startup_name"] is not None)
                test("AI match score exists", "ai_match_score" in top_match)
                test("Match score is 0-100", 0 <= top_match["ai_match_score"] <= 100, f"Score: {top_match['ai_match_score']}")
                test("Match level is present", "match_level" in top_match, f"Level: {top_match.get('match_level', 'N/A')}")
                test("Explanation is provided", len(top_match.get("explanation", "")) > 20, f"Length: {len(top_match.get('explanation', ''))}")

                print("\n[7] Score Breakdown")
                breakdown = top_match.get("score_breakdown", {})
                test("Score breakdown exists", len(breakdown) > 0, f"Components: {len(breakdown)}")

                if breakdown:
                    test("Problem domain score exists", "problem_domain" in breakdown)
                    test("Capability score exists", "capability" in breakdown)
                    test("Technology score exists", "technology" in breakdown)
                    test("Industry score exists", "industry" in breakdown)
                    test("All scores 0-100", all(0 <= v <= 100 for v in breakdown.values()), f"Scores: {breakdown}")

                print("\n[8] Match Analysis")
                strengths = top_match.get("strengths", [])
                gaps = top_match.get("gaps", [])
                test("Strengths provided", len(strengths) > 0, f"Strengths: {len(strengths)}")
                test("Gaps identified", len(gaps) > 0, f"Gaps: {len(gaps)}")

                print("\n[9] Scoring Consistency")
                top_5_scores = [m["ai_match_score"] for m in matches[:5]]
                is_sorted = all(top_5_scores[i] >= top_5_scores[i + 1] for i in range(len(top_5_scores) - 1))
                test("Matches sorted by score", is_sorted, f"Scores: {top_5_scores}")

                print("\n[10] Semantic Relevance")
                waste_matches = [m for m in matches if "waste" in m["startup"]["industry"].lower() or "waste" in m["startup"]["description"].lower()]
                non_waste_matches = [m for m in matches if "waste" not in m["startup"]["industry"].lower() and "waste" not in m["startup"]["description"].lower()]

                if waste_matches and non_waste_matches:
                    avg_waste_score = sum(m["ai_match_score"] for m in waste_matches) / len(waste_matches)
                    avg_non_waste_score = sum(m["ai_match_score"] for m in non_waste_matches) / len(non_waste_matches)
                    test(
                        "Waste startups score higher",
                        avg_waste_score > avg_non_waste_score,
                        f"Waste avg: {avg_waste_score:.1f}, Other avg: {avg_non_waste_score:.1f}",
                    )

        print("\n[11] Advanced Filtering")
        resp = client.get(f"http://127.0.0.1:8000/api/challenges/{challenge_id}/matches?minimum_score=70&pilot_ready=true")
        test("Pilot ready filter works", resp.status_code == 200)

        if resp.status_code == 200:
            filtered_response = resp.json()
            filtered_matches = match_items(filtered_response)
            all_pilot_ready = all(m["startup"]["pilot_ready"] for m in filtered_matches)
            test(
                "Filter returns pilot-ready only",
                all_pilot_ready or len(filtered_matches) == 0,
                f"Pilot ready: {sum(1 for m in filtered_matches if m['startup']['pilot_ready'])}/{len(filtered_matches)}",
            )

    print("\n" + "=" * 70)
    print(f"Test Results: {tests_passed}/{tests_total} tests passed")
    print("=" * 70)

    if tests_passed == tests_total:
        print("✓ ALL TESTS PASSED - System is working correctly!")
        exit_code = 0
    else:
        print(f"⚠ {tests_total - tests_passed} test(s) failed - Review output above")
        exit_code = 1

    client.close()
    return exit_code


if __name__ == "__main__":
    raise SystemExit(run_comprehensive_check())

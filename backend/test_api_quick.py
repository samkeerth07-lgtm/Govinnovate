#!/usr/bin/env python3
"""Quick API test for matching endpoint."""

import json
import httpx

client = httpx.Client(timeout=10)

# 1. Create a challenge
challenge_data = {
    'title': 'Waste Route Test',
    'problem_description': 'Optimize waste collection routes to reduce fuel consumption and missed pickups',
    'objectives': 'Improve routing efficiency',
    'department': 'Public Works',
    'location': 'Chennai',
    'expected_outcome': 'Reduce fuel by 20%',
    'budget': 2500000,
    'pilot_duration': 3,
    'kpis': []
}

print('Creating challenge...')
resp = client.post('http://127.0.0.1:8000/api/challenges', json=challenge_data)
if resp.status_code == 200:
    challenge = resp.json()
    challenge_id = challenge['id']
    print(f'✓ Challenge created with ID: {challenge_id}\n')
    
    # 2. Get matches
    print('Fetching matches...')
    resp = client.get(f'http://127.0.0.1:8000/api/challenges/{challenge_id}/matches?minimum_score=40')
    if resp.status_code == 200:
        response_data = resp.json()
        matches = response_data.get("recommended_startups", []) + response_data.get("partial_matches", [])
        print(f'✓ Found {len(matches)} matches\n')
        
        if matches:
            # Show top 3
            for i, match in enumerate(matches[:3], 1):
                startup = match["startup"]
                print(f'{i}. {startup["startup_name"]}')
                print(f'   Score: {match["ai_match_score"]}/100 ({match["match_level"]})')
                print(f'   Industry: {startup["industry"]}')
                print(f'   Pilot Ready: {startup["pilot_ready"]}')
                print(f'   Govt Deployments: {startup["government_experience"]}')
                print(f'   Explanation: {match["explanation"][:120]}...')
                
                breakdown = match.get("score_breakdown", {})
                if breakdown:
                    print(f'   Score Breakdown: Problem({breakdown.get("problem_domain", "N/A")}) Capability({breakdown.get("capability", "N/A")}) Tech({breakdown.get("technology", "N/A")})')
                print()
    else:
        print(f'✗ Error: {resp.status_code} - {resp.text}')
else:
    print(f'✗ Error creating challenge: {resp.status_code} - {resp.text}')

client.close()

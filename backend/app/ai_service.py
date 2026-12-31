import hashlib
import json
import os
from typing import Any

from openai import OpenAI

_RERANK_CACHE: dict[str, dict[str, dict[str, Any]]] = {}
_EMBEDDING_CACHE: dict[str, list[float]] = {}


def _resolve_openai_config() -> tuple[str, str | None, str] | None:
    """Return (api_key, base_url, chat_model) if a usable API key is configured."""
    api_key = os.getenv("OPENAI_API_KEY", "").strip()
    if not api_key or api_key.startswith("YOUR_"):
        return None
    is_openrouter = api_key.startswith("sk-or-")
    base_url = os.getenv("OPENAI_BASE_URL") or ("https://openrouter.ai/api/v1" if is_openrouter else None)
    model = os.getenv("OPENAI_MODEL") or ("openai/gpt-4o-mini" if is_openrouter else "gpt-4o-mini")
    return api_key, base_url, model


def _get_openai_client(timeout: float = 15.0) -> tuple[OpenAI, str, str | None] | None:
    """Create an OpenAI client when credentials are configured."""
    config = _resolve_openai_config()
    if config is None:
        return None
    api_key, base_url, model = config
    return OpenAI(api_key=api_key, base_url=base_url, timeout=timeout), model, base_url


def demo_analysis(payload: dict, fallback_reason: str = "missing_api_key") -> dict:
    """Deterministic fallback challenge analysis when the LLM API is unavailable."""
    problem = payload["problem_description"].strip().rstrip(".")
    tags = [str(tag).strip() for tag in payload.get("tags", []) if str(tag).strip()]
    tag_context = f" {' '.join(tags)}" if tags else ""
    location = payload.get("location", "").strip()
    budget = payload.get("budget", 0)
    pilot_duration = payload.get("pilot_duration", 0)

    problem_lower = f"{problem}{tag_context}".lower()

    domain = "General Public Service"
    if any(word in problem_lower for word in ("agriculture", "agricultural", "farming", "farm", "crop", "soil")):
        domain = "Agricultural Services"
    elif any(word in problem_lower for word in ("waste", "garbage", "refuse", "collection", "landfill")):
        domain = "Waste Management / Municipal Operations"
    elif any(word in problem_lower for word in ("route", "routing", "traffic", "logistics", "fleet", "transport", "mobility")):
        domain = "Smart Mobility / Fleet Optimization"
    elif any(word in problem_lower for word in ("water", "irrigation", "quality", "aqua", "supply")):
        domain = "Water Management"
    elif any(word in problem_lower for word in ("health", "healthcare", "medical", "disease", "patient")):
        domain = "Public Health Services"
    elif any(word in problem_lower for word in ("energy", "power", "electricity", "solar", "renewable", "grid")):
        domain = "Energy Management"
    elif any(word in problem_lower for word in ("safety", "security", "emergency", "disaster")):
        domain = "Public Safety"
    elif any(word in problem_lower for word in ("urban", "city", "municipal", "smart city", "planning")):
        domain = "Urban Planning"

    area_keywords = {
        "Inefficiency": ["inefficient", "inefficiency", "slow", "lag", "delay"],
        "High costs": ["cost", "expense", "expensive", "budget"],
        "Data gaps": ["data", "tracking", "monitoring", "visibility", "unclear"],
        "Service quality": ["quality", "poor", "bad", "complaint", "satisfaction"],
        "Environmental impact": ["environmental", "emission", "carbon", "waste", "pollution"],
        "Operational challenges": ["operational", "challenge", "issue", "problem", "difficult"],
    }
    problem_areas = [
        area for area, keywords in area_keywords.items()
        if any(keyword in problem_lower for keyword in keywords)
    ] or ["Operational inefficiency"]

    capability_keywords = {
        "Route optimization": ["route", "routing", "optimize", "planning"],
        "Real-time tracking": ["tracking", "gps", "real-time", "live", "location"],
        "Fleet management": ["fleet", "vehicle", "transport", "mobility"],
        "Predictive analytics": ["predict", "forecast", "analytics", "data", "pattern"],
        "Monitoring systems": ["monitor", "monitoring", "detect", "alert"],
        "Cost optimization": ["reduce", "cost", "fuel", "efficiency", "minimize"],
        "Citizen engagement": ["citizen", "resident", "community", "public", "engagement"],
        "Data integration": ["integration", "data", "system", "platform"],
    }
    required_capabilities = [
        capability for capability, keywords in capability_keywords.items()
        if any(keyword in problem_lower for keyword in keywords)
    ] or ["Solution implementation", "Performance optimization"]

    tech_keywords = {
        "AI/ML": ["ai", "artificial intelligence", "machine learning", "ml"],
        "GPS/Geospatial": ["gps", "geospatial", "mapping", "location", "tracking"],
        "IoT": ["iot", "sensor", "device", "real-time"],
        "Cloud platforms": ["cloud", "aws", "azure", "infrastructure"],
        "Data analytics": ["analytics", "data", "dashboard", "reporting"],
        "Mobile solutions": ["mobile", "app", "web"],
        "Automation": ["automation", "automate", "automated"],
    }
    relevant_technologies = [
        tech for tech, keywords in tech_keywords.items()
        if any(keyword in problem_lower for keyword in keywords)
    ] or ["Cloud computing", "Data analytics"]

    objective = (
        f"Deploy a technology-enabled solution to address {problem.rstrip('.')}. "
        "The solution should measure impact through defined KPIs and enable data-driven decision making by government officials."
    )
    if tags:
        objective += f" Focus areas: {', '.join(tags)}."

    expected_outcome = payload.get("expected_outcome", "Improve operational efficiency and service delivery")
    if not expected_outcome.strip():
        expected_outcome = "Improve operational efficiency and service delivery"

    suggested_kpis = _generate_suggested_kpis(domain, problem, expected_outcome)

    return {
        "analysis_label": "Deterministic Fallback Analysis",
        "analysis_mode": "fallback",
        "fallback_reason": fallback_reason,
        "model": "deterministic-rule-engine",
        "problem_profile": {
            "domain": domain,
            "problem_areas": problem_areas,
            "required_capabilities": required_capabilities,
            "relevant_technologies": relevant_technologies,
            "deployment_context": "Municipal / Government",
            "location": location,
            "budget": budget,
            "pilot_duration_months": pilot_duration,
            "expected_outcomes": [expected_outcome],
            "tags": tags,
        },
        "improved_problem_statement": problem,
        "objectives": [objective],
        "expected_outcomes": [expected_outcome],
        "suggested_kpis": suggested_kpis,
        "evaluation_criteria": [
            "KPI achievement vs. targets",
            "Data quality and completeness",
            "Operational feasibility",
            "User adoption and satisfaction",
            "Cost efficiency",
        ],
        "risks": [
            "Data availability and quality",
            "Technology integration with existing systems",
            "Change management and stakeholder adoption",
            "Regulatory and compliance requirements",
        ],
        "required_data": [
            "Historical operational data (baseline measurements)",
            "System and process documentation",
            "Stakeholder feedback and requirements",
        ],
        "cybersecurity_considerations": [
            "Data privacy and protection requirements",
            "Access control and authentication",
            "Incident response procedures",
            "Data retention and archival policies",
        ],
        "ipr_data_considerations": [
            "Define data ownership and usage rights",
            "Establish IP ownership for solution modifications",
            "Define permitted uses and restrictions",
            "Plan for future scaling and licensing",
        ],
    }


def _generate_suggested_kpis(domain: str, problem: str, expected_outcome: str) -> list[dict]:
    """Generate domain-specific KPIs based on problem context."""
    kpi_templates = {
        "Waste Management": [
            {"name": "Fuel Consumption Reduction", "direction": "decrease", "unit": "%", "target": 20, "description": "Reduction in fuel used per collection"},
            {"name": "Missed Pickup Rate", "direction": "decrease", "unit": "%", "target": 50, "description": "Reduction in missed collections"},
            {"name": "Route Efficiency", "direction": "increase", "unit": "%", "target": 25, "description": "Improvement in optimized routes"},
            {"name": "Cost per Tonne", "direction": "decrease", "unit": "%", "target": 18, "description": "Reduction in operating cost per unit"},
            {"name": "Citizen Satisfaction", "direction": "increase", "unit": "/5", "target": 4.2, "description": "Average resident satisfaction rating"},
        ],
        "Smart Mobility": [
            {"name": "Average Travel Time", "direction": "decrease", "unit": "%", "target": 20, "description": "Reduction in average commute time"},
            {"name": "Traffic Congestion", "direction": "decrease", "unit": "%", "target": 25, "description": "Reduction in peak-hour congestion"},
            {"name": "Vehicle Utilization", "direction": "increase", "unit": "%", "target": 35, "description": "Improvement in fleet utilization"},
            {"name": "Carbon Emissions", "direction": "decrease", "unit": "tonnes/month", "target": 15, "description": "Reduction in emissions"},
            {"name": "Public Compliance", "direction": "increase", "unit": "%", "target": 90, "description": "Adherence to traffic rules"},
        ],
        "Water Management": [
            {"name": "Water Quality Index", "direction": "increase", "unit": "points", "target": 25, "description": "Improvement in quality parameters"},
            {"name": "Non-Revenue Water", "direction": "decrease", "unit": "%", "target": 15, "description": "Reduction in water loss"},
            {"name": "Service Uptime", "direction": "increase", "unit": "%", "target": 98, "description": "System availability"},
            {"name": "Response Time", "direction": "decrease", "unit": "hours", "target": 50, "description": "Time to address issues"},
            {"name": "Consumer Satisfaction", "direction": "increase", "unit": "/5", "target": 4.0, "description": "Customer satisfaction score"},
        ],
        "Public Health": [
            {"name": "Case Response Time", "direction": "decrease", "unit": "hours", "target": 40, "description": "Reduction in response time"},
            {"name": "Disease Detection Rate", "direction": "increase", "unit": "%", "target": 30, "description": "Improvement in early detection"},
            {"name": "Treatment Efficacy", "direction": "increase", "unit": "%", "target": 25, "description": "Improvement in health outcomes"},
            {"name": "Data Completeness", "direction": "increase", "unit": "%", "target": 95, "description": "Completeness of health records"},
            {"name": "System Uptime", "direction": "increase", "unit": "%", "target": 99, "description": "Platform availability"},
        ],
        "Energy Management": [
            {"name": "Peak Load Reduction", "direction": "decrease", "unit": "%", "target": 15, "description": "Reduction in peak load"},
            {"name": "Energy Efficiency", "direction": "increase", "unit": "%", "target": 20, "description": "Improvement in efficiency"},
            {"name": "Renewable Integration", "direction": "increase", "unit": "%", "target": 25, "description": "Increase in renewable usage"},
            {"name": "Outage Duration", "direction": "decrease", "unit": "minutes/month", "target": 60, "description": "Reduction in downtime"},
            {"name": "Customer Satisfaction", "direction": "increase", "unit": "/5", "target": 4.1, "description": "Customer satisfaction score"},
        ],
    }

    domain_key = next((k for k in kpi_templates.keys() if k.lower() in domain.lower()), None)
    kpi_list = kpi_templates.get(domain_key, kpi_templates["Waste Management"])

    base_kpis = [
        {"name": "System Uptime", "direction": "increase", "unit": "%", "baseline": None, "target": 97, "description": "Availability of pilot platform", "approved": False},
        {"name": "Data Quality Score", "direction": "increase", "unit": "%", "baseline": None, "target": 95, "description": "Quality of measurement data", "approved": False},
    ]

    all_kpis = []
    for kpi_template in kpi_list[:3]:
        all_kpis.append({
            "name": kpi_template["name"],
            "description": kpi_template["description"],
            "direction": kpi_template["direction"],
            "unit": kpi_template["unit"],
            "baseline": None,
            "target": kpi_template["target"],
            "measurement_method": "Automated tracking and analytics",
            "time_period": "pilot",
            "approved": False,
        })

    all_kpis.extend(base_kpis)
    return all_kpis


def analyze_challenge(payload: dict) -> dict:
    """
    Analyze challenge using OpenAI/OpenRouter if available, otherwise return a
    transparent deterministic fallback analysis.
    """
    client_info = _get_openai_client(timeout=18.0)
    if client_info is None:
        return demo_analysis(payload, fallback_reason="missing_api_key")

    client, model, _ = client_info
    system_prompt = """You are an expert in government innovation and digital transformation.
Analyze the government's problem statement and extract a structured problem profile.

Return ONLY valid JSON with these exact keys:
- analysis_label: "AI-Powered Analysis"
- problem_profile: object with domain, problem_areas, required_capabilities, relevant_technologies, deployment_context, location, budget, pilot_duration_months, expected_outcomes
- improved_problem_statement: refined problem description
- objectives: array of objectives
- expected_outcomes: array of expected outcomes
- suggested_kpis: array of KPI objects with name, description, direction, unit, baseline, target, measurement_method, time_period, approved
- evaluation_criteria: array of evaluation criteria
- risks: array of identified risks
- required_data: array of required data
- cybersecurity_considerations: array of security considerations
- ipr_data_considerations: array of IP/data considerations

Key rules:
1. Extract domain from problem context (Waste Management, Smart Mobility, Water, Health, Energy, Agriculture, Safety, Urban Planning)
2. Identify 3-5 specific problem areas
3. List 4-6 required capabilities to solve the problem
4. Suggest 4-6 relevant technologies
5. Deployment context should be "Municipal / Government"
6. Generate 5-7 domain-specific KPIs
7. Each KPI must have: name, description, direction (increase/decrease), unit, baseline (null or number), target, measurement_method, time_period, approved (false)
8. Do NOT invent solutions - only extract requirements from the problem statement
9. Do NOT copy objectives from expected_outcome; derive them from problem_description"""

    try:
        response = client.chat.completions.create(
            model=model,
            response_format={"type": "json_object"},
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": json.dumps(payload)},
            ],
            temperature=0.5,
        )
        content = response.choices[0].message.content or "{}"
        result = json.loads(content)
        required_fields = ["problem_profile", "suggested_kpis"]
        if all(field in result for field in required_fields):
            result["analysis_label"] = "AI-Powered Analysis"
            result["analysis_mode"] = "ai"
            result["fallback_reason"] = None
            result["model"] = model
            return result
        return demo_analysis(payload, fallback_reason="invalid_response")
    except Exception as exc:
        print(f"AI analysis error (falling back to deterministic engine): {exc}")
        return demo_analysis(payload, fallback_reason="api_error")


def compute_text_embeddings(texts: list[str]) -> list[list[float]] | None:
    """Compute embeddings via OpenAI when supported; return None on fallback."""
    if not texts:
        return []
    client_info = _get_openai_client(timeout=8.0)
    if client_info is None:
        return None
    client, _, base_url = client_info
    embedding_model = os.getenv("OPENAI_EMBEDDING_MODEL", "text-embedding-3-small")
    if base_url and "openrouter.ai" in base_url and not os.getenv("OPENAI_EMBEDDING_MODEL"):
        # OpenRouter chat keys commonly do not expose an embeddings endpoint by default.
        return None

    uncached_indices: list[int] = []
    uncached_texts: list[str] = []
    results: list[list[float] | None] = []
    for index, text in enumerate(texts):
        key = hashlib.sha256(f"{embedding_model}:{text}".encode()).hexdigest()
        if key in _EMBEDDING_CACHE:
            results.append(_EMBEDDING_CACHE[key])
        else:
            results.append(None)
            uncached_indices.append(index)
            uncached_texts.append(text[:4000])

    if uncached_texts:
        try:
            response = client.embeddings.create(model=embedding_model, input=uncached_texts)
            for idx, item in zip(uncached_indices, response.data):
                key = hashlib.sha256(f"{embedding_model}:{texts[idx]}".encode()).hexdigest()
                _EMBEDDING_CACHE[key] = item.embedding
                results[idx] = item.embedding
        except Exception:
            return None

    if any(vec is None for vec in results):
        return None
    return [vec for vec in results if vec is not None]


def rerank_startup_candidates(challenge_summary: dict, candidates: list[dict]) -> dict[str, dict[str, Any]] | None:
    """Use the configured LLM to semantically score and explain top startup candidates."""
    if not candidates:
        return None
    client_info = _get_openai_client(timeout=12.0)
    if client_info is None:
        return None
    client, model, _ = client_info

    cache_payload = json.dumps({"model": model, "challenge": challenge_summary, "candidates": candidates}, sort_keys=True)
    cache_key = hashlib.sha256(cache_payload.encode()).hexdigest()
    if cache_key in _RERANK_CACHE:
        return _RERANK_CACHE[cache_key]

    prompt = (
        "You evaluate government-startup pilot fit. Given a public-sector challenge and candidate startups, "
        "return JSON with key 'evaluations' mapping each startup_id to an object containing: "
        "semantic_score (0-100 number), explanation (1-2 concise sentences grounded only in provided facts), "
        "strengths (up to 3 short strings), gaps (up to 3 short strings). Do not invent facts."
    )
    try:
        response = client.chat.completions.create(
            model=model,
            response_format={"type": "json_object"},
            messages=[
                {"role": "system", "content": prompt},
                {"role": "user", "content": json.dumps({"challenge": challenge_summary, "candidates": candidates})},
            ],
            temperature=0.2,
        )
        parsed = json.loads(response.choices[0].message.content or "{}")
        evaluations = parsed.get("evaluations")
        if not isinstance(evaluations, dict):
            return None
        normalized: dict[str, dict[str, Any]] = {}
        for startup_id, item in evaluations.items():
            if not isinstance(item, dict):
                continue
            score = item.get("semantic_score")
            if isinstance(score, (int, float)):
                normalized[str(startup_id)] = {
                    "semantic_score": max(0.0, min(100.0, float(score))),
                    "explanation": str(item.get("explanation") or "").strip(),
                    "strengths": [str(s).strip() for s in item.get("strengths", []) if str(s).strip()][:3],
                    "gaps": [str(g).strip() for g in item.get("gaps", []) if str(g).strip()][:3],
                }
        if not normalized:
            return None
        _RERANK_CACHE[cache_key] = normalized
        return normalized
    except Exception as exc:
        print(f"AI startup reranking error (using local vector+rule ranking): {exc}")
        return None


def _deterministic_pilot_evaluation_summary(context: dict) -> dict[str, Any]:
    """Build a transparent, data-grounded fallback evaluation summary from pilot metrics."""
    kpis = context.get("kpis", [])
    measured_kpis = [item for item in kpis if item.get("current_value") is not None]
    achieved_kpis = [item for item in kpis if item.get("target_status") == "ACHIEVED"]
    data_sources = sorted({
        source
        for item in kpis
        for source in item.get("sources", [])
        if source
    })
    source_summary = ", ".join(data_sources) if data_sources else "no recorded pilot telemetry yet"
    milestones_completed = context.get("milestones_completed", 0)
    total_milestones = context.get("total_milestones", 0)
    open_issues = context.get("open_issues", 0)
    overall_score = context.get("overall_score", 0)
    recommendation = context.get("recommendation", "RETEST")

    summary = (
        f"Rule-Based Evaluation Summary: Overall score {overall_score}% ({recommendation}) based on "
        f"{len(achieved_kpis)}/{len(kpis)} KPI targets achieved, {len(measured_kpis)}/{len(kpis)} KPIs with recorded measurements "
        f"(sources: {source_summary}), {milestones_completed}/{total_milestones} milestones completed, and {open_issues} open operational issue(s). "
        "Government officials retain the final legal and procurement decision."
    )

    findings = [
        f"KPI target attainment: {len(achieved_kpis)} of {len(kpis)} targets met.",
        f"Telemetry coverage: {len(measured_kpis)} of {len(kpis)} KPIs measured ({source_summary}).",
        f"Delivery progress: {milestones_completed} of {total_milestones} milestones completed.",
    ]
    risks = []
    if len(measured_kpis) < len(kpis):
        risks.append(f"{len(kpis) - len(measured_kpis)} KPI(s) have no recorded pilot measurements.")
    if open_issues > 0:
        risks.append(f"{open_issues} open KPI/operational issue(s) remain unresolved.")
    if milestones_completed < total_milestones:
        risks.append(f"{total_milestones - milestones_completed} pilot milestone(s) remain incomplete.")

    return {
        "ai_summary": summary,
        "evaluation_mode": "fallback",
        "fallback_reason": context.get("fallback_reason", "missing_api_key"),
        "key_findings": findings,
        "risk_factors": risks,
    }


def evaluate_pilot_summary(context: dict) -> dict[str, Any]:
    """
    Generate a pilot evaluation summary using OpenAI/OpenRouter when configured,
    falling back to a transparent data-grounded rule summary when unavailable.
    """
    client_info = _get_openai_client(timeout=15.0)
    if client_info is None:
        return _deterministic_pilot_evaluation_summary({**context, "fallback_reason": "missing_api_key"})

    client, model, _ = client_info
    system_prompt = (
        "You are a government pilot procurement analyst. Review the provided pilot KPI measurements, "
        "data sources, milestones, open issues, and composite scores. Return ONLY valid JSON with: "
        "ai_summary (3-4 concise, factual sentences citing actual KPI numbers and noting that government "
        "officials retain final legal and procurement authority), key_findings (array of 2-4 concise strings), "
        "and risk_factors (array of 0-3 concise strings). Never invent metrics not present in the input."
    )
    try:
        response = client.chat.completions.create(
            model=model,
            response_format={"type": "json_object"},
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": json.dumps(context)},
            ],
            temperature=0.3,
        )
        parsed = json.loads(response.choices[0].message.content or "{}")
        summary = str(parsed.get("ai_summary") or "").strip()
        if not summary:
            return _deterministic_pilot_evaluation_summary({**context, "fallback_reason": "invalid_response"})
        return {
            "ai_summary": summary,
            "evaluation_mode": "ai",
            "fallback_reason": None,
            "key_findings": [str(item).strip() for item in parsed.get("key_findings", []) if str(item).strip()][:4],
            "risk_factors": [str(item).strip() for item in parsed.get("risk_factors", []) if str(item).strip()][:3],
        }
    except Exception as exc:
        print(f"AI pilot evaluation error (falling back to rule summary): {exc}")
        return _deterministic_pilot_evaluation_summary({**context, "fallback_reason": "api_error"})

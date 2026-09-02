import json
import os
import re

from openai import OpenAI


def demo_analysis(payload: dict) -> dict:
    """
    Fallback demo analysis when OpenAI API is not available.
    Provides deterministic problem extraction and structured analysis.
    """
    problem = payload["problem_description"].strip().rstrip(".")
    location = payload.get("location", "").strip()
    budget = payload.get("budget", 0)
    pilot_duration = payload.get("pilot_duration", 0)
    
    # Extract domain from problem description
    problem_lower = problem.lower()
    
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
    
    # Extract problem areas
    problem_areas = []
    area_keywords = {
        "Inefficiency": ["inefficient", "inefficiency", "slow", "lag", "delay"],
        "High costs": ["cost", "expense", "expensive", "budget"],
        "Data gaps": ["data", "tracking", "monitoring", "visibility", "unclear"],
        "Service quality": ["quality", "poor", "bad", "complaint", "satisfaction"],
        "Environmental impact": ["environmental", "emission", "carbon", "waste", "pollution"],
        "Operational challenges": ["operational", "challenge", "issue", "problem", "difficult"],
    }
    
    for area, keywords in area_keywords.items():
        if any(keyword in problem_lower for keyword in keywords):
            problem_areas.append(area)
    
    if not problem_areas:
        problem_areas = ["Operational inefficiency"]
    
    # Extract required capabilities
    required_capabilities = []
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
    
    for capability, keywords in capability_keywords.items():
        if any(keyword in problem_lower for keyword in keywords):
            required_capabilities.append(capability)
    
    if not required_capabilities:
        required_capabilities = ["Solution implementation", "Performance optimization"]
    
    # Extract relevant technologies
    relevant_technologies = []
    tech_keywords = {
        "AI/ML": ["ai", "artificial intelligence", "machine learning", "ml"],
        "GPS/Geospatial": ["gps", "geospatial", "mapping", "location", "tracking"],
        "IoT": ["iot", "sensor", "device", "real-time"],
        "Cloud platforms": ["cloud", "aws", "azure", "infrastructure"],
        "Data analytics": ["analytics", "data", "dashboard", "reporting"],
        "Mobile solutions": ["mobile", "app", "web"],
        "Automation": ["automation", "automate", "automated"],
    }
    
    for tech, keywords in tech_keywords.items():
        if any(keyword in problem_lower for keyword in keywords):
            relevant_technologies.append(tech)
    
    if not relevant_technologies:
        relevant_technologies = ["Cloud computing", "Data analytics"]
    
    # Build objective from problem
    objective = f"Deploy a technology-enabled solution to address {problem.rstrip('.')}. The solution should measure impact through defined KPIs and enable data-driven decision making by government officials."
    
    # Extract expected outcomes
    expected_outcome = payload.get("expected_outcome", "Improve operational efficiency and service delivery")
    if not expected_outcome.strip():
        expected_outcome = "Improve operational efficiency and service delivery"
    
    # Generate suggested KPIs based on domain
    suggested_kpis = _generate_suggested_kpis(domain, problem, expected_outcome)
    
    return {
        "analysis_label": "Demo AI Analysis",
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
    
    # Get template KPIs or use default
    domain_key = next((k for k in kpi_templates.keys() if k.lower() in domain.lower()), None)
    kpi_list = kpi_templates.get(domain_key, kpi_templates["Waste Management"])
    
    # Add common KPIs
    base_kpis = [
        {"name": "System Uptime", "direction": "increase", "unit": "%", "baseline": None, "target": 97, "description": "Availability of pilot platform", "approved": False},
        {"name": "Data Quality Score", "direction": "increase", "unit": "%", "baseline": None, "target": 95, "description": "Quality of measurement data", "approved": False},
    ]
    
    # Combine and format
    all_kpis = []
    for kpi_template in kpi_list[:3]:  # Top 3 domain-specific KPIs
        all_kpis.append({
            "name": kpi_template["name"],
            "description": kpi_template["description"],
            "direction": kpi_template["direction"],
            "unit": kpi_template["unit"],
            "baseline": None,
            "target": kpi_template["target"],
            "measurement_method": f"Automated tracking and analytics",
            "time_period": "pilot",
            "approved": False,
        })
    
    all_kpis.extend(base_kpis)
    return all_kpis


def analyze_challenge(payload: dict) -> dict:
    """
    Analyze challenge using OpenAI if available, otherwise use deterministic demo analysis.
    Always works with or without API key.
    """
    api_key = os.getenv("OPENAI_API_KEY", "")
    
    # Check if API key is missing or placeholder
    if not api_key or api_key.startswith("YOUR_"):
        return demo_analysis(payload)
    
    # Try to use OpenAI API
    is_openrouter = api_key.startswith("sk-or-")
    base_url = os.getenv("OPENAI_BASE_URL") or ("https://openrouter.ai/api/v1" if is_openrouter else None)
    model = os.getenv("OPENAI_MODEL") or ("openai/gpt-4o-mini" if is_openrouter else "gpt-4o-mini")
    
    try:
        client = OpenAI(api_key=api_key, base_url=base_url)
        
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
7. Each KPI must have: name, description, direction (increase/decrease), unit, baseline (0), target, measurement_method, time_period, approved (false)
8. Do NOT invent solutions - only extract requirements from the problem statement
9. Do NOT copy objectives from expected_outcome; derive them from problem_description
10. Recommended KPI targets based on domain (waste: 20% fuel reduction, routes 25% better; mobility: 20% travel time, 25% congestion)"""
        
        response = client.chat.completions.create(
            model=model,
            response_format={"type": "json_object"},
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": json.dumps(payload)},
            ],
            temperature=0.7,
        )
        
        content = response.choices[0].message.content or "{}"
        result = json.loads(content)
        
        # Validate response has required fields
        required_fields = ["analysis_label", "problem_profile", "suggested_kpis"]
        if all(field in result for field in required_fields):
            return result
        else:
            return demo_analysis(payload)
            
    except Exception as e:
        # Log error and fall back to demo
        print(f"AI analysis error (falling back to demo): {e}")
        return demo_analysis(payload)
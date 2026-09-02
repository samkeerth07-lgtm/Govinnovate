import re
from difflib import SequenceMatcher

from .models import Challenge, Startup

MIN_RECOMMENDATION_SCORE = 60

# Weighted scoring system for comprehensive evaluation
WEIGHTS = {
    "problem_domain": 0.25,      # 25% - Most important: domain compatibility
    "capability": 0.20,           # 20% - Capabilities needed to solve the problem
    "technology": 0.20,           # 20% - Technical stack alignment
    "industry": 0.10,             # 10% - Industry/sector experience
    "government_experience": 0.05, # 5% - Previous govt deployments
    "pilot_readiness": 0.05,      # 5% - Ready to pilot
    "budget": 0.05,               # 5% - Cost feasibility
    "technical_capability": 0.05, # 5% - Technical maturity
    "scalability": 0.05,          # 5% - Ability to scale
}

# Semantic aliases for concept matching
ALIASES = {
    "waste": {"waste", "garbage", "refuse", "sanitation", "collection", "landfill"},
    "routing": {"route", "routing", "logistics", "fleet", "transport", "mobility", "optimization", "planning", "dispatch"},
    "tracking": {"tracking", "gps", "geospatial", "gis", "vehicle", "location", "monitoring", "telemetry", "trace"},
    "realtime": {"real", "time", "realtime", "live", "dynamic", "streaming", "sensor", "iot"},
    "analytics": {"analytics", "predictive", "prediction", "forecasting", "machine", "learning", "ai", "ml", "data"},
    "citizen": {"citizen", "resident", "complaint", "service", "public", "community"},
    "health": {"health", "healthcare", "medical", "clinical", "hospital", "disease"},
    "agriculture": {"agriculture", "agri", "farming", "farm", "crop", "soil", "irrigation"},
    "water": {"water", "irrigation", "quality", "hydro", "river", "treatment", "supply"},
    "energy": {"energy", "power", "electricity", "solar", "wind", "grid", "renewable"},
    "traffic": {"traffic", "congestion", "signal", "road", "vehicle", "commute"},
    "efficiency": {"efficiency", "optimize", "reduce", "minimize", "improve", "enhance"},
    "fuel": {"fuel", "consumption", "emission", "carbon", "co2", "gas"},
    "urban": {"urban", "city", "municipal", "metro", "smart city"},
    "monitoring": {"monitoring", "monitor", "detect", "identify", "alert", "observe"},
}

# Capability groups and their related technologies
CAPABILITY_GROUPS = {
    "route optimization": {"routing", "optimization", "planning"},
    "fleet tracking": {"tracking", "gps", "realtime"},
    "real-time monitoring": {"realtime", "monitoring", "tracking"},
    "predictive analytics": {"analytics", "prediction", "forecasting"},
    "waste collection": {"waste", "collection", "monitoring"},
    "data processing": {"analytics", "realtime", "data"},
    "citizen engagement": {"citizen", "service", "monitoring"},
}

# Domain mappings for problem categories
DOMAIN_KEYWORDS = {
    "Waste Management": ["waste", "garbage", "refuse", "collection", "landfill"],
    "Smart Mobility": ["route", "routing", "traffic", "fleet", "transport"],
    "Water Management": ["water", "irrigation", "quality", "hydro"],
    "Urban Planning": ["urban", "city", "municipal", "smart city"],
    "Energy": ["energy", "power", "electricity", "solar"],
    "Public Health": ["health", "healthcare", "disease", "citizen"],
    "Agriculture": ["agriculture", "farming", "crop"],
    "Public Safety": ["safety", "security", "alert"],
}

DOMAIN_CAPABILITIES = {
    "Waste Management": {
        "Waste collection": ("waste", "garbage", "collection", "pickup"),
        "Route optimization": ("route", "routing", "logistics", "fleet"),
        "Fleet tracking": ("tracking", "gps", "vehicle", "fleet"),
        "Waste analytics": ("analytics", "data", "efficiency"),
    },
    "Smart Mobility": {
        "Traffic monitoring": ("traffic", "congestion", "monitoring"),
        "Route optimization": ("route", "routing", "logistics", "optimization"),
        "Fleet management": ("fleet", "vehicle", "transport"),
        "Mobility analytics": ("analytics", "data", "travel"),
    },
    "Water Management": {
        "Water quality monitoring": ("water", "quality", "monitoring"),
        "Water supply analytics": ("water", "supply", "analytics"),
        "Leak detection": ("leak", "loss", "detection"),
    },
    "Energy": {
        "Energy monitoring": ("energy", "power", "electricity", "monitoring"),
        "Energy analytics": ("energy", "analytics", "efficiency"),
        "Renewable integration": ("renewable", "solar", "wind", "grid"),
    },
    "Public Health": {
        "Health monitoring": ("health", "medical", "patient", "monitoring"),
        "Disease detection": ("disease", "detection", "diagnosis"),
        "Healthcare analytics": ("health", "analytics", "clinical"),
    },
    "Agriculture": {
        "Crop monitoring": ("crop", "farm", "agriculture", "monitoring"),
        "Crop stress detection": ("crop", "stress", "detection"),
        "Agricultural analytics": ("agriculture", "agricultural", "farm", "analytics"),
        "Remote sensing": ("remote", "satellite", "imagery", "sensing"),
        "Soil monitoring": ("soil", "moisture", "nutrient", "monitoring"),
    },
    "Public Safety": {
        "Incident detection": ("incident", "emergency", "detection", "alert"),
        "Safety monitoring": ("safety", "security", "monitoring"),
    },
}


def _tokens(value: str) -> set[str]:
    """Extract normalized tokens from text."""
    return set(re.findall(r"[a-z0-9]+", value.lower()))


def _concepts(words: set[str]) -> set[str]:
    """Map tokens to semantic concepts using aliases."""
    return {concept for concept, aliases in ALIASES.items() if words & aliases}


def _string_similarity(a: str, b: str) -> float:
    """Calculate string similarity using sequence matching."""
    return SequenceMatcher(None, a.lower(), b.lower()).ratio()


def _semantic_similarity(challenge_text: str, startup_text: str) -> float:
    """
    Calculate semantic similarity between challenge and startup using:
    - Conceptual overlap (semantic mapping)
    - Direct word overlap
    - String similarity as tiebreaker
    """
    challenge_concepts = _concepts(_tokens(challenge_text))
    startup_concepts = _concepts(_tokens(startup_text))
    
    # Conceptual overlap (60% weight)
    concept_overlap = len(challenge_concepts & startup_concepts) / max(len(challenge_concepts), 1)
    
    # Direct word overlap (30% weight)
    direct_words = _tokens(challenge_text) & _tokens(startup_text)
    word_overlap = len(direct_words) / max(len(_tokens(challenge_text)), 1)
    
    # String similarity (10% weight as tiebreaker)
    string_sim = _string_similarity(challenge_text, startup_text)
    
    similarity = min(1.0, concept_overlap * 0.6 + word_overlap * 0.3 + string_sim * 0.1)
    return similarity


def _extract_required_domains(challenge: Challenge) -> set[str]:
    """Extract problem domains from challenge text."""
    full_text = f"{challenge.title} {challenge.problem_description} {challenge.objectives} {challenge.expected_outcome}".lower()
    if any(keyword in full_text for keyword in ("agriculture", "agricultural", "farming", "farmer", "farmers", "crop", "soil")):
        return {"Agriculture"}
    domains = set()
    
    for domain, keywords in DOMAIN_KEYWORDS.items():
        if any(keyword in full_text for keyword in keywords):
            domains.add(domain)
    
    return domains


def _extract_required_capabilities(challenge: Challenge) -> set[str]:
    """Extract required capabilities from challenge."""
    full_text = f"{challenge.title} {challenge.problem_description} {challenge.objectives} {challenge.expected_outcome}"
    required = set()
    
    required_domains = _extract_required_domains(challenge)
    for domain in required_domains:
        for capability, keywords in DOMAIN_CAPABILITIES.get(domain, {}).items():
            if any(keyword in full_text.lower() for keyword in keywords):
                required.add(capability)

    for capability, keywords in CAPABILITY_GROUPS.items():
        if any(_semantic_similarity(full_text, keyword) > 0.3 for keyword in keywords):
            required.add(capability)
    
    return required


def _startup_matches_domain(challenge: Challenge, startup: Startup) -> bool:
    required_domains = _extract_required_domains(challenge)
    if not required_domains:
        return True
    startup_text = f"{startup.problem_domains} {startup.industry} {startup.description}".lower()
    return any(
        any(keyword in startup_text for keyword in DOMAIN_KEYWORDS[domain])
        for domain in required_domains
    )


def _documented_capabilities(challenge: Challenge, startup: Startup, required: set[str] | None = None, required_domains: set[str] | None = None) -> set[str]:
    required_domains = required_domains if required_domains is not None else _extract_required_domains(challenge)
    required = required if required is not None else _extract_required_capabilities(challenge)
    startup_text = f"{startup.problem_domains} {startup.industry} {startup.description} {startup.technologies}".lower()
    documented = set()
    for capability in required:
        keyword_groups = [
            keywords for domain in required_domains
            for name, keywords in DOMAIN_CAPABILITIES.get(domain, {}).items()
            if name == capability
        ]
        capability_tokens = _tokens(capability)
        startup_tokens = _tokens(startup_text)
        if capability == "Remote sensing":
            remote_sensing_terms = {"remote", "satellite", "imagery", "sensing"}
            if len(remote_sensing_terms & startup_tokens) >= 2:
                documented.add(capability)
        elif keyword_groups and all(
            token in startup_tokens or any(
                alias_token in startup_tokens
                for concept, aliases in ALIASES.items()
                if token in aliases
                for alias_token in aliases
            )
            for token in capability_tokens
        ):
            documented.add(capability)
        elif not keyword_groups and _semantic_similarity(startup_text, capability) > 0.35:
            documented.add(capability)
    return documented


def database_coverage(challenge: Challenge, startups: list[Startup]) -> dict[str, object]:
    required_domains = _extract_required_domains(challenge)
    required = {
        capability
        for domain in required_domains
        for capability, keywords in DOMAIN_CAPABILITIES.get(domain, {}).items()
        if any(keyword in f"{challenge.title} {challenge.problem_description} {challenge.objectives} {challenge.expected_outcome}".lower() for keyword in keywords)
    }
    if not required:
        required = _extract_required_capabilities(challenge)
    covered = set().union(*(_documented_capabilities(challenge, startup, required, required_domains) for startup in startups)) if startups else set()
    return {
        "required_capabilities": sorted(required),
        "capabilities_covered": sorted(covered),
        "database_coverage_percentage": round(len(covered) / len(required) * 100) if required else 0,
    }


def _score_problem_domain_fit(challenge: Challenge, startup: Startup) -> float:
    """
    Score problem domain fit (25% weight).
    Considers startup's problem_domains and industry against challenge requirements.
    """
    challenge_text = f"{challenge.title} {challenge.problem_description} {challenge.objectives} {challenge.expected_outcome}"
    startup_text = f"{startup.problem_domains} {startup.industry} {startup.description}"

    if not _startup_matches_domain(challenge, startup):
        return 0
    
    # Primary domain matching
    primary_similarity = _semantic_similarity(challenge_text, startup_text)
    
    # Check for explicit industry match
    challenge_domains = _extract_required_domains(challenge)
    startup_domain = startup.industry
    
    industry_bonus = 0
    if challenge_domains and any(domain.lower() in startup_domain.lower() for domain in challenge_domains):
        industry_bonus = 15
    
    score = min(100, 30 + primary_similarity * 70 + industry_bonus)
    return round(score)


def _score_capability_fit(challenge: Challenge, startup: Startup) -> float:
    """
    Score capability fit (20% weight).
    Evaluates whether startup's problem_domains cover needed capabilities.
    """
    required_capabilities = _extract_required_capabilities(challenge)
    full_text = f"{challenge.title} {challenge.problem_description} {challenge.objectives} {challenge.expected_outcome}"
    required_domains = _extract_required_domains(challenge)

    if required_domains:
        domain_capabilities = {
            capability
            for domain in required_domains
            for capability, keywords in DOMAIN_CAPABILITIES.get(domain, {}).items()
            if any(keyword in full_text.lower() for keyword in keywords)
        }
        if domain_capabilities:
            documented = _documented_capabilities(challenge, startup, domain_capabilities, required_domains)
            return round(len(documented) / len(domain_capabilities) * 100)
    
    startup_text = f"{startup.problem_domains} {startup.description} {startup.technologies}"
    
    if not required_capabilities:
        # No specific capabilities identified; use general matching
        challenge_text = f"{challenge.title} {challenge.problem_description}"
        return round(30 + _semantic_similarity(challenge_text, startup_text) * 70)
    
    # Score based on how many required capabilities are present
    matched_capabilities = 0
    for capability in required_capabilities:
        if _semantic_similarity(startup_text, capability) > 0.35:
            matched_capabilities += 1
    
    capability_coverage = matched_capabilities / len(required_capabilities)
    score = min(100, 40 + capability_coverage * 60)
    return round(score)


def _score_technology_fit(challenge: Challenge, startup: Startup) -> float:
    """
    Score technology fit (20% weight).
    Evaluates alignment between challenge's technical requirements and startup's tech stack.
    """
    challenge_text = f"{challenge.title} {challenge.problem_description} {challenge.expected_outcome}"
    startup_tech = startup.technologies
    
    # Direct technology matching
    tech_similarity = _semantic_similarity(challenge_text, startup_tech)
    
    # Bonus for key technologies (AI, IoT, etc.)
    key_tech_bonus = 0
    key_techs = ["ai", "ml", "iot", "gps", "analytics", "real-time", "sensor"]
    if any(tech in startup_tech.lower() for tech in key_techs):
        if any(_semantic_similarity(challenge_text, tech) > 0.2 for tech in key_techs):
            key_tech_bonus = 10
    
    score = min(100, 30 + tech_similarity * 70 + key_tech_bonus)
    return round(score)


def _score_industry_fit(challenge: Challenge, startup: Startup) -> float:
    """
    Score industry fit (10% weight).
    Checks industry relevance and sector expertise.
    """
    challenge_text = f"{challenge.title} {challenge.problem_description}"
    startup_industry = startup.industry

    required_domains = _extract_required_domains(challenge)
    if required_domains and any(domain.lower() in startup_industry.lower() for domain in required_domains):
        return 90
    
    similarity = _semantic_similarity(challenge_text, startup_industry)
    score = min(100, 25 + similarity * 75)
    return round(score)


def _score_government_experience(startup: Startup) -> float:
    """
    Score government experience (5% weight).
    Based on number of government deployments.
    """
    base_score = 30
    per_deployment_bonus = 14
    score = min(100, base_score + startup.government_experience * per_deployment_bonus)
    return round(score)


def _score_pilot_readiness(startup: Startup) -> float:
    """
    Score pilot readiness (5% weight).
    High score if pilot_ready is True, low otherwise.
    """
    return 100 if startup.pilot_ready else 25


def _score_budget_feasibility(challenge: Challenge, startup: Startup) -> float:
    """
    Score budget feasibility (5% weight).
    Evaluates cost compatibility between challenge budget and estimated pilot cost.
    """
    if startup.estimated_pilot_cost_lakh is None:
        return 80  # Assume reasonable if not specified
    
    budget_limit_lakh = challenge.budget / 100000
    
    if startup.estimated_pilot_cost_lakh > budget_limit_lakh:
        # Over budget - penalize
        overage_ratio = startup.estimated_pilot_cost_lakh / budget_limit_lakh
        score = max(10, 100 - overage_ratio * 30)
    else:
        # Within or under budget - bonus points
        remaining_ratio = (budget_limit_lakh - startup.estimated_pilot_cost_lakh) / budget_limit_lakh
        score = min(100, 50 + remaining_ratio * 50)
    
    return round(score)


def _score_technical_capability(startup: Startup) -> float:
    """
    Score technical capability (5% weight).
    Based on startup's documented technical capability score.
    """
    return round(min(100, max(0, startup.technical_capability_score)))


def _score_scalability(startup: Startup) -> float:
    """
    Score scalability (5% weight).
    Based on startup's documented scalability score.
    """
    return round(min(100, max(0, startup.scalability_score)))


def _score_security(startup: Startup) -> float:
    """
    Score security readiness.
    Based on security_readiness field.
    """
    security_map = {
        "basic": 40,
        "good": 65,
        "strong": 85,
        "advanced": 100,
    }
    return security_map.get(startup.security_readiness.strip().lower(), 35)


def _generate_strengths(challenge: Challenge, startup: Startup, scores: dict[str, float]) -> list[str]:
    """Generate list of strengths based on high-scoring components."""
    strengths = []
    
    if scores["problem_domain"] >= 75:
        strengths.append("Strong alignment with problem domain")
    
    if scores["capability"] >= 75:
        strengths.append("Relevant required capabilities")
    
    if scores["technology"] >= 75:
        strengths.append("Matching technology stack")
    
    if scores["pilot_readiness"] == 100:
        strengths.append("Pilot-ready solution")
    
    if scores["government_experience"] >= 70:
        strengths.append("Proven government deployment experience")
    
    if scores["technical_capability"] >= 80:
        strengths.append("Strong technical maturity")
    
    if scores["scalability"] >= 75:
        strengths.append("Excellent scalability potential")
    
    if scores["budget"] >= 75:
        strengths.append("Cost-effective for pilot scope")
    
    # Extract specific capabilities/technologies
    challenge_text = f"{challenge.title} {challenge.problem_description}".lower()
    startup_text = f"{startup.description} {startup.technologies}".lower()
    
    if "route" in challenge_text and "route" in startup_text:
        strengths.append("Route optimization expertise")
    if "fleet" in challenge_text and "gps" in startup_text:
        strengths.append("Fleet tracking capability")
    if "real" in challenge_text and "realtime" in startup_text:
        strengths.append("Real-time data processing")
    if "predict" in challenge_text and ("predictive" in startup_text or "analytics" in startup_text):
        strengths.append("Predictive analytics capability")
    
    return strengths[:5]  # Return top 5


def _generate_gaps(challenge: Challenge, startup: Startup, scores: dict[str, float]) -> list[str]:
    """Generate list of gaps based on lower-scoring components."""
    gaps = []
    
    if scores["problem_domain"] < 60:
        gaps.append("Limited direct problem domain experience")
    
    if scores["capability"] < 60:
        gaps.append("May lack some required capabilities")
    
    if scores["technology"] < 60:
        gaps.append("Technology stack not optimally aligned")
    
    if scores["pilot_readiness"] < 100 and startup.pilot_ready is False:
        gaps.append("Not currently pilot-ready")
    
    if scores["government_experience"] < 40:
        gaps.append("Limited government sector experience")
    
    if scores["budget"] < 50:
        gaps.append("Estimated pilot cost may exceed budget")
    
    if scores["technical_capability"] < 60:
        gaps.append("Technical capability documentation limited")
    
    if scores["scalability"] < 60:
        gaps.append("Scalability evidence unavailable")
    
    # Check location fit
    challenge_location = challenge.location.lower()
    startup_city = startup.city.lower()
    if challenge_location and startup_city and challenge_location not in startup_city:
        gaps.append(f"No demonstrated deployment in {challenge.location}")
    
    return gaps[:4]  # Return top 4


def _generate_explanation(startup: Startup, match_level: str, scores: dict[str, float], 
                         strengths: list[str], gaps: list[str]) -> str:
    """Generate a natural explanation of the match."""
    if match_level == "Strong Match":
        base = f"{startup.startup_name} is a strong candidate with solid capability and technology alignment."
    elif match_level == "Partial Match":
        base = f"{startup.startup_name} has partial alignment with some relevant capabilities."
    else:
        base = f"{startup.startup_name} is not suitable for this challenge based on the documented capabilities."
    
    # Add top strength if available
    if strengths:
        base += f" Key strength: {strengths[0].lower()}."
    
    # Mention if there are critical gaps
    if gaps:
        base += f" Consider: {gaps[0].lower()}."
    
    return base


def score_startup(challenge: Challenge, startup: Startup) -> dict[str, float | str | list[str] | dict[str, float]]:
    """
    Comprehensive scoring of startup match against challenge.
    Returns detailed scores, explanations, and reasoning.
    """
    # Calculate component scores
    scores = {
        "problem_domain": _score_problem_domain_fit(challenge, startup),
        "capability": _score_capability_fit(challenge, startup),
        "technology": _score_technology_fit(challenge, startup),
        "industry": _score_industry_fit(challenge, startup),
        "government_experience": _score_government_experience(startup),
        "pilot_readiness": _score_pilot_readiness(startup),
        "budget": _score_budget_feasibility(challenge, startup),
        "technical_capability": _score_technical_capability(startup),
        "scalability": _score_scalability(startup),
    }
    
    # Calculate weighted total score
    total_score = round(sum(scores[key] * WEIGHTS[key] for key in WEIGHTS), 2)
    
    # Determine match level
    if total_score >= 80:
        match_level = "Strong Match"
    elif total_score >= MIN_RECOMMENDATION_SCORE:
        match_level = "Partial Match"
    else:
        match_level = "Not Suitable"
    
    # Generate strengths and gaps
    strengths = _generate_strengths(challenge, startup, scores)
    gaps = _generate_gaps(challenge, startup, scores)
    
    # Generate explanation
    explanation = _generate_explanation(startup, match_level, scores, strengths, gaps)
    
    # Security score (not weighted in total but included for reference)
    security_score = _score_security(startup)
    
    return {
        "ai_match_score": total_score,
        "overall_match_score": total_score,
        "match_level": match_level,
        "score_breakdown": scores,
        "strengths": strengths,
        "gaps": gaps,
        "explanation": explanation,
        "security": security_score,
    }
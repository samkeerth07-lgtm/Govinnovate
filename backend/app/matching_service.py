from collections import Counter
import math
import re
from difflib import SequenceMatcher

from .ai_service import _resolve_openai_config, compute_text_embeddings, rerank_startup_candidates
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


def _token_list(value: str) -> list[str]:
    """Extract normalized token sequence including bigrams for TF-IDF vectorization."""
    words = re.findall(r"[a-z0-9]+", value.lower())
    bigrams = [f"{words[i]}_{words[i + 1]}" for i in range(len(words) - 1)]
    return words + bigrams


def _cosine_similarity(vec_a: dict[str, float], vec_b: dict[str, float]) -> float:
    """Compute cosine similarity between two sparse TF-IDF vectors."""
    if not vec_a or not vec_b:
        return 0.0
    shared = set(vec_a) & set(vec_b)
    if not shared:
        return 0.0
    dot = sum(vec_a[term] * vec_b[term] for term in shared)
    norm_a = math.sqrt(sum(val * val for val in vec_a.values()))
    norm_b = math.sqrt(sum(val * val for val in vec_b.values()))
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    return max(0.0, min(1.0, dot / (norm_a * norm_b)))


def _dense_cosine_similarity(vec_a: list[float], vec_b: list[float]) -> float:
    """Compute cosine similarity between two dense embedding vectors."""
    if not vec_a or not vec_b or len(vec_a) != len(vec_b):
        return 0.0
    dot = sum(a * b for a, b in zip(vec_a, vec_b))
    norm_a = math.sqrt(sum(a * a for a in vec_a))
    norm_b = math.sqrt(sum(b * b for b in vec_b))
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    return max(0.0, min(1.0, dot / (norm_a * norm_b)))


class TfidfCorpus:
    """Corpus-level TF-IDF index over startup documents for vector similarity ranking."""

    def __init__(self, startups: list[Startup]) -> None:
        self.doc_count = max(len(startups), 1)
        doc_freq: Counter[str] = Counter()
        self.startup_vectors: dict[int, dict[str, float]] = {}
        raw_counts: dict[int, Counter[str]] = {}
        for startup in startups:
            text = f"{startup.startup_name} {startup.problem_domains} {startup.industry} {startup.technologies} {startup.description} {startup.previous_deployments}"
            counts = Counter(_token_list(text))
            raw_counts[startup.id] = counts
            for term in counts:
                doc_freq[term] += 1
        self.idf = {
            term: math.log((1 + self.doc_count) / (1 + freq)) + 1.0
            for term, freq in doc_freq.items()
        }
        for startup_id, counts in raw_counts.items():
            total = sum(counts.values()) or 1
            self.startup_vectors[startup_id] = {
                term: (count / total) * self.idf.get(term, 1.0)
                for term, count in counts.items()
            }

    def vectorize(self, text: str) -> dict[str, float]:
        counts = Counter(_token_list(text))
        total = sum(counts.values()) or 1
        return {
            term: (count / total) * self.idf.get(term, 1.0)
            for term, count in counts.items()
        }

    def similarity(self, query_vec: dict[str, float], startup_id: int) -> float:
        return _cosine_similarity(query_vec, self.startup_vectors.get(startup_id, {}))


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


def score_startup(
    challenge: Challenge,
    startup: Startup,
    tfidf_corpus: TfidfCorpus | None = None,
    challenge_vec: dict[str, float] | None = None,
) -> dict[str, float | str | list[str] | dict[str, float]]:
    """
    Comprehensive scoring of startup match against challenge.
    Combines TF-IDF vector cosine similarity (when corpus is supplied) with
    domain, capability, technology, readiness, and cost factors.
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
    rule_score = round(sum(scores[key] * WEIGHTS[key] for key in WEIGHTS), 2)
    vector_similarity = 0.0
    if tfidf_corpus is not None and challenge_vec is not None:
        vector_similarity = round(tfidf_corpus.similarity(challenge_vec, startup.id) * 100, 2)
        # Blend corpus vector similarity with rule-based score while respecting domain gate
        domain_factor = 1.0 if scores["problem_domain"] > 0 else 0.35
        total_score = round(min(100.0, rule_score * 0.85 + vector_similarity * 0.15 * domain_factor), 2)
    else:
        total_score = rule_score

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
        "vector_similarity": vector_similarity,
        "match_level": match_level,
        "score_breakdown": scores,
        "strengths": strengths,
        "gaps": gaps,
        "explanation": explanation,
        "security": security_score,
    }


def rank_startups(
    challenge: Challenge,
    all_startups: list[Startup],
    filtered_startups: list[Startup],
    minimum_score: float,
    use_ai: bool = True,
) -> dict[str, object]:
    """
    Rank startups using a hybrid pipeline:
    1. Corpus TF-IDF cosine similarity + weighted domain/capability/readiness scoring.
    2. Optional OpenAI embeddings + LLM semantic reranking on top candidates when configured.
    """
    corpus = TfidfCorpus(all_startups)
    challenge_text = f"{challenge.title} {challenge.problem_description} {challenge.objectives} {challenge.expected_outcome}"
    challenge_vec = corpus.vectorize(challenge_text)

    scored_candidates: list[tuple[Startup, dict]] = []
    for startup in filtered_startups:
        result = score_startup(challenge, startup, tfidf_corpus=corpus, challenge_vec=challenge_vec)
        scored_candidates.append((startup, result))

    scored_candidates.sort(key=lambda item: item[1]["ai_match_score"], reverse=True)

    matching_mode = "vector_rule_fallback"
    matching_engine = "TF-IDF Vector Similarity + Weighted Rule Scoring (Fallback)"
    fallback_reason: str | None = None

    if not use_ai:
        fallback_reason = "disabled"
    elif _resolve_openai_config() is None:
        fallback_reason = "missing_api_key"
    else:
        top_slice = scored_candidates[:12]
        top_texts = [
            f"{startup.startup_name} | {startup.industry} | {startup.problem_domains} | {startup.technologies} | {startup.description}"
            for startup, _ in top_slice
        ]
        embeddings = compute_text_embeddings([challenge_text, *top_texts]) if top_slice else None
        if embeddings and len(embeddings) == len(top_slice) + 1:
            query_emb = embeddings[0]
            for (startup, result), doc_emb in zip(top_slice, embeddings[1:]):
                emb_sim = round(_dense_cosine_similarity(query_emb, doc_emb) * 100, 2)
                result["vector_similarity"] = emb_sim
                domain_factor = 1.0 if result["score_breakdown"]["problem_domain"] > 0 else 0.4
                result["ai_match_score"] = round(min(100.0, result["ai_match_score"] * 0.8 + emb_sim * 0.2 * domain_factor), 2)
                result["overall_match_score"] = result["ai_match_score"]

        challenge_summary = {
            "title": challenge.title,
            "problem_description": challenge.problem_description,
            "objectives": challenge.objectives,
            "expected_outcome": challenge.expected_outcome,
            "location": challenge.location,
            "budget_lakh": round(challenge.budget / 100000, 2),
        }
        candidate_payload = [
            {
                "startup_id": startup.startup_id,
                "startup_name": startup.startup_name,
                "industry": startup.industry,
                "problem_domains": startup.problem_domains,
                "technologies": startup.technologies,
                "description": startup.description[:350],
                "pilot_ready": startup.pilot_ready,
                "government_experience": startup.government_experience,
                "estimated_pilot_cost_lakh": startup.estimated_pilot_cost_lakh,
                "base_score": result["ai_match_score"],
            }
            for startup, result in top_slice
        ]
        reranked = rerank_startup_candidates(challenge_summary, candidate_payload)
        if reranked or embeddings:
            matching_mode = "ai_hybrid"
            if reranked and embeddings:
                matching_engine = "OpenAI Embeddings + LLM Reranking & Weighted Scoring"
            elif reranked:
                matching_engine = "LLM Semantic Reranking + TF-IDF Vector & Weighted Scoring"
            else:
                matching_engine = "OpenAI Embeddings + Weighted Scoring"
            if reranked:
                for startup, result in top_slice:
                    ai_eval = reranked.get(startup.startup_id)
                    if not ai_eval:
                        continue
                    blended = round(min(100.0, result["ai_match_score"] * 0.72 + ai_eval["semantic_score"] * 0.28), 2)
                    result["ai_match_score"] = blended
                    result["overall_match_score"] = blended
                    if blended >= 80:
                        result["match_level"] = "Strong Match"
                    elif blended >= MIN_RECOMMENDATION_SCORE:
                        result["match_level"] = "Partial Match"
                    else:
                        result["match_level"] = "Not Suitable"
                    if ai_eval["explanation"]:
                        result["explanation"] = ai_eval["explanation"]
                    if ai_eval["strengths"]:
                        result["strengths"] = ai_eval["strengths"]
                    if ai_eval["gaps"]:
                        result["gaps"] = ai_eval["gaps"]
        else:
            fallback_reason = "api_unavailable"

    ranked = [
        (startup, result)
        for startup, result in scored_candidates
        if result["ai_match_score"] >= minimum_score
    ]
    ranked.sort(key=lambda item: item[1]["ai_match_score"], reverse=True)
    return {
        "ranked": ranked,
        "matching_mode": matching_mode,
        "matching_engine": matching_engine,
        "fallback_reason": fallback_reason,
    }
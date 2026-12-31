const configuredApiBaseUrl = import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL;
export const API_BASE_URL = configuredApiBaseUrl
  ? (/^https?:\/\//i.test(configuredApiBaseUrl) ? configuredApiBaseUrl : `https://${configuredApiBaseUrl}`)
  : "http://127.0.0.1:8000";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = "ApiError";
  }
}

export async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const isFormData = options?.body instanceof FormData;
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      headers: { ...(isFormData ? {} : { "Content-Type": "application/json" }), ...(localStorage.getItem("govinnovate.token") ? { Authorization: `Bearer ${localStorage.getItem("govinnovate.token")}` } : {}), ...(options?.headers || {}) },
      ...options,
    });
  } catch {
    console.warn("GOVINNOVATE API network error", { url: `${API_BASE_URL}${path}` });
    throw new ApiError(0, "Unable to connect to the server.");
  }
  if (!response.ok) {
    let message = "Request failed.";
    try {
      const body = await response.json() as { detail?: string | Array<{ msg?: string }> };
      message = Array.isArray(body.detail) ? body.detail.map((item) => item.msg || "Invalid request").join(" ") : body.detail || message;
    } catch {
      // Keep the response opaque when the server does not return JSON.
    }
    if (response.status === 401 && path !== "/api/auth/login") window.dispatchEvent(new Event("govinnovate:session-expired"));
    console.warn("GOVINNOVATE API response error", { url: `${API_BASE_URL}${path}`, status: response.status });
    throw new ApiError(response.status, message);
  }
  return response.json() as Promise<T>;
}

export interface Startup {
  id: number;
  startup_id: string;
  startup_name: string;
  description: string;
  industry: string;
  technologies: string;
  funding_stage: string;
  city: string;
  team_size: number;
  pilot_ready: boolean;
  government_experience: number;
  previous_deployments: number;
  security_readiness: string;
  scalability_score: number;
  technical_capability_score: number;
  estimated_pilot_cost_lakh: number;
  data_source: string;
}

export interface StartupMatch extends Startup {
  ai_match_score: number;
  vector_similarity?: number;
}

export interface MatchResult {
  startup: Startup;
  ai_match_score: number;
  vector_similarity?: number;
  problem_fit: number;
  technology_fit: number;
  pilot_readiness: number;
  government_experience: number;
  security: number;
  cost_feasibility: number;
  scalability: number;
  explanation: string;
  match_level?: string;
  score_breakdown?: Record<string, number>;
  strengths?: string[];
  gaps?: string[];
}

export interface MatchResponse {
  status: "MATCH_FOUND" | "PARTIAL_MATCH" | "NO_MATCH";
  message: string;
  matching_mode?: "ai_hybrid" | "vector_rule_fallback" | string;
  matching_engine?: string;
  fallback_reason?: string | null;
  problem_domain: string[];
  required_capabilities: string[];
  database_coverage_percentage: number;
  recommended_startups: MatchResult[];
  partial_matches: MatchResult[];
  next_action: string;
}

export interface PilotInvitation {
  id: number;
  invitation_id: number;
  challenge_id: number;
  startup_id: number;
  pilot_id: number | null;
  status: "INVITED" | "ACCEPTED" | "DECLINED" | "CLARIFICATION_REQUESTED";
  message: string;
  created_at: string;
  responded_at: string | null;
  response_comment: string;
  government_response: string;
  government_name?: string;
  challenge: { id: number; title: string; problem_description: string; department: string; location: string; budget: number; pilot_duration: number; expected_outcome: string; kpis: { id: number; name: string; description: string; baseline: number | null; target: number | null; unit: string; direction: string }[] };
  startup: Startup;
}

export interface Notification {
  id: number;
  notification_id: number;
  type: string;
  title: string;
  message: string;
  related_entity_id: number | null;
  is_read: boolean;
  created_at: string;
}

const wait = (milliseconds: number) => new Promise((resolve) => window.setTimeout(resolve, milliseconds));

export async function waitForBackend(attempts = 6, intervalMilliseconds = 350): Promise<void> {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const response = await fetch(`${API_BASE_URL}/health`, { cache: "no-store" });
      if (response.ok) return;
    } catch {
      // The next probe handles a backend that is still starting.
    }
    if (attempt < attempts - 1) await wait(intervalMilliseconds);
  }
  throw new ApiError(0, "GOVINNOVATE server is unavailable.");
}
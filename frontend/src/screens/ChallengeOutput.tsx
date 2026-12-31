import { useEffect, useState } from "react";
import { Screen } from "../App";
import BackButton from "../components/BackButton";
import { api, type MatchResponse } from "../lib/api";

const S = {
  page: { padding: "32px 32px", minHeight: "100%" } as React.CSSProperties,
  card: { background: "#fff", borderRadius: 12, border: "1px solid #E5E7EB", boxShadow: "0 1px 4px rgba(0,0,0,0.05)" } as React.CSSProperties,
  section: { marginBottom: 20 } as React.CSSProperties,
  sectionTitle: { fontSize: 12, fontWeight: 700, color: "#6B7280", textTransform: "uppercase" as const, letterSpacing: 0.8, marginBottom: 8 },
  sectionContent: { fontSize: 14, color: "#374151", lineHeight: 1.7 },
};

interface Props { onNavigate: (s: Screen) => void; challengeId: number; }

function formatKpiUnit(unit: string) {
  return ["percentage", "percent", "%"].includes(unit.trim().toLowerCase()) ? "%" : unit;
}

export default function ChallengeOutput({ onNavigate, challengeId }: Props) {
  const [challenge, setChallenge] = useState<{ title: string; department: string; location: string; problem_description: string; objectives: string; expected_outcome: string; budget: number; pilot_duration: number; ai_generated?: boolean; kpis: { id: number; name: string; baseline: number | null; target: number | null; unit: string; direction: string }[] } | null>(null);
  const [matchData, setMatchData] = useState<MatchResponse | null>(null);
  const [regenerating, setRegenerating] = useState(false);
  const [error, setError] = useState("");
  const cachedAnalysis = (() => {
    try {
      const raw = sessionStorage.getItem(`govinnovate.analysis.${challengeId}`);
      return raw ? (JSON.parse(raw) as { mode?: string; label?: string; fallback_reason?: string | null }) : null;
    } catch {
      return null;
    }
  })();
  useEffect(() => {
    Promise.all([
      api<typeof challenge>(`/api/challenges/${challengeId}`),
      api<MatchResponse>(`/api/challenges/${challengeId}/matches`),
    ]).then(([challengeDetails, matches]) => {
      setChallenge(challengeDetails);
      setMatchData(matches);
    });
  }, [challengeId]);
  async function regenerate() {
    if (!challenge) return;
    setRegenerating(true);
    setError("");
    try {
      const analysis = await api<{ ai_generated?: boolean; analysis_mode?: string; analysis_label?: string; fallback_reason?: string | null; objectives?: string[]; suggested_kpis: { name: string; description?: string; direction?: string; unit?: string; baseline?: number | null; target?: number | null; measurement_method?: string; time_period?: string; approved?: boolean }[] }>("/api/challenges/analyze", { method: "POST", body: JSON.stringify(challenge) });
      await api(`/api/challenges/${challengeId}`, { method: "PUT", body: JSON.stringify({ ...challenge, objectives: (analysis.objectives || []).join(" "), kpis: analysis.suggested_kpis, ai_generated: Boolean(analysis.ai_generated) }) });
      sessionStorage.setItem(`govinnovate.analysis.${challengeId}`, JSON.stringify({
        mode: analysis.analysis_mode || (analysis.ai_generated ? "ai" : "fallback"),
        label: analysis.analysis_label || (analysis.ai_generated ? "AI-Powered Analysis" : "Deterministic Fallback Analysis"),
        fallback_reason: analysis.fallback_reason || null,
      }));
      onNavigate("ai-processing");
    } catch {
      setError("Challenge could not be regenerated.");
    } finally {
      setRegenerating(false);
    }
  }
  const topMatch = matchData?.recommended_startups[0];
  const matchCount = (matchData?.recommended_startups.length || 0) + (matchData?.partial_matches.length || 0);
  return (
    <div style={S.page}>
      <BackButton onNavigate={onNavigate} screen="challenges" />
      <div style={{ marginBottom: 24 }}>
        <div style={{ fontSize: 13, color: "#6B7280", marginBottom: 4 }}>Challenges → AI Challenge Output</div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div>
            <h1 style={{ fontSize: 24, fontWeight: 700, color: "#111827", margin: "0 0 4px" }}>Challenge Generated</h1>
            <p style={{ fontSize: 14, color: "#6B7280", margin: 0 }}>Review the generated challenge structure and KPIs before readiness checks.</p>
          </div>
          {challenge && (
            <span style={{ fontSize: 11, fontWeight: 700, padding: "5px 12px", borderRadius: 99, background: challenge.ai_generated ? "#ECFDF5" : "#FFFBEB", color: challenge.ai_generated ? "#047857" : "#B45309", border: `1px solid ${challenge.ai_generated ? "#A7F3D0" : "#FDE68A"}` }}>
              {challenge.ai_generated ? "AI-Powered Analysis" : cachedAnalysis?.label || "Deterministic Fallback Analysis"}
              {!challenge.ai_generated && cachedAnalysis?.fallback_reason ? ` (${cachedAnalysis.fallback_reason.replaceAll("_", " ")})` : ""}
            </span>
          )}
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 300px", gap: 24 }}>
        {/* Main content */}
        <div style={{ ...S.card, padding: 32 }}>
          {/* Title */}
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 24, paddingBottom: 20, borderBottom: "1px solid #F3F4F6" }}>
            <div style={{ width: 48, height: 48, borderRadius: 12, background: "#EEF0FF", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#5B4DFF" strokeWidth="2"><path d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17"/></svg>
            </div>
            <div>
              <div style={{ fontSize: 20, fontWeight: 800, color: "#111827", lineHeight: 1.3 }}>
                {challenge?.title || "Loading challenge..."}
              </div>
              <div style={{ fontSize: 13, color: "#6B7280", marginTop: 2 }}>{challenge?.department} · {challenge?.location}</div>
            </div>
          </div>

          <div style={S.section}>
            <div style={S.sectionTitle}>Problem Statement</div>
            <div style={S.sectionContent}>
              {challenge?.problem_description || "Loading challenge details..."}
            </div>
          </div>

          <div style={S.section}>
            <div style={S.sectionTitle}>Objective</div>
            <div style={S.sectionContent}>
              {challenge?.objectives || "Loading objective..."}
            </div>
          </div>

          <div style={S.section}>
            <div style={S.sectionTitle}>Expected Outcome</div>
            <div style={S.sectionContent}>
              {challenge?.expected_outcome || "Loading expected outcome..."}
            </div>
          </div>

          <div style={S.section}>
            <div style={S.sectionTitle}>Key Performance Indicators (KPIs)</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              {(challenge?.kpis || []).map((k, index) => {
                const color = ["#10B981", "#10B981", "#5B4DFF", "#5B4DFF", "#F59E0B", "#F59E0B", "#8B5CF6", "#8B5CF6"][index % 8];
                const prefix = k.direction === "decrease" ? "↓ " : "≥ ";
                return (
                <div key={k.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 14px", background: "#F9FAFB", borderRadius: 8, border: "1px solid #F3F4F6" }}>
                  <span style={{ fontSize: 12, color: "#374151", fontWeight: 500 }}>{k.name}</span>
                  <span style={{ fontSize: 11, fontWeight: 700, color, background: "white", padding: "4px 10px", borderRadius: 8, border: `1px solid ${color}30` }}>Baseline {k.baseline ?? "Not specified"} · {prefix}Target {k.target ?? "Not specified"}{formatKpiUnit(k.unit)}</span>
                </div>
                );
              })}
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16, marginBottom: 20 }}>
            <div style={{ padding: "14px 16px", background: "#F9FAFB", borderRadius: 8, border: "1px solid #E5E7EB" }}>
              <div style={{ fontSize: 11, color: "#6B7280", fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.6, marginBottom: 4 }}>Pilot Duration</div>
              <div style={{ fontSize: 16, fontWeight: 700, color: "#111827" }}>{challenge ? `${Math.round(challenge.pilot_duration / 30)} Months` : "Loading..."}</div>
            </div>
            <div style={{ padding: "14px 16px", background: "#F9FAFB", borderRadius: 8, border: "1px solid #E5E7EB" }}>
              <div style={{ fontSize: 11, color: "#6B7280", fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.6, marginBottom: 4 }}>Pilot Location</div>
              <div style={{ fontSize: 16, fontWeight: 700, color: "#111827" }}>{challenge?.location || "Loading..."}</div>
            </div>
            <div style={{ padding: "14px 16px", background: "#F9FAFB", borderRadius: 8, border: "1px solid #E5E7EB" }}>
              <div style={{ fontSize: 11, color: "#6B7280", fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.6, marginBottom: 4 }}>Budget</div>
              <div style={{ fontSize: 16, fontWeight: 700, color: "#111827" }}>{challenge ? `₹${(challenge.budget / 100000).toLocaleString("en-IN")} Lakhs` : "Loading..."}</div>
            </div>
          </div>

          <div style={{ display: "flex", gap: 12, paddingTop: 20, borderTop: "1px solid #F3F4F6" }}>
            <button disabled={regenerating || !challenge} onClick={regenerate} style={{ background: "#F3F4F6", color: "#374151", border: "none", borderRadius: 8, padding: "12px 24px", fontSize: 14, fontWeight: 600, cursor: regenerating ? "wait" : "pointer", fontFamily: "'Inter', sans-serif", display: "flex", alignItems: "center", gap: 8 }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 .49-3.5"/></svg>
              {regenerating ? "Regenerating..." : "Regenerate"}
            </button>
            <button onClick={() => onNavigate("readiness-check")} style={{ background: "#5B4DFF", color: "#fff", border: "none", borderRadius: 8, padding: "12px 24px", fontSize: 14, fontWeight: 700, cursor: "pointer", fontFamily: "'Inter', sans-serif" }}>
              Proceed to Readiness Check →
            </button>
          </div>
          {error && <div style={{ color: "#B91C1C", fontSize: 12, marginTop: 12 }}>{error}</div>}
        </div>

        {/* Sidebar info */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ ...S.card, padding: 20, background: matchData?.status === "NO_MATCH" ? "#FFF1F2" : "#ECFDF5", borderColor: matchData?.status === "NO_MATCH" ? "#FDA4AF" : "#6EE7B7" }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: matchData?.status === "NO_MATCH" ? "#991B1B" : "#065F46", marginBottom: 6 }}>
              {matchData?.status === "NO_MATCH" ? "No Suitable Startup Found" : matchData?.status === "PARTIAL_MATCH" ? "No Strong Match Found" : matchData ? `✓ ${matchCount} Startups Matched` : "Finding Startup Matches..."}
            </div>
            <div style={{ fontSize: 12, color: matchData?.status === "NO_MATCH" ? "#B91C1C" : "#047857", lineHeight: 1.5 }}>
              {matchData?.status === "NO_MATCH"
                ? matchData.message
                : topMatch
                  ? `Top match: ${topMatch.startup.startup_name} (${Math.round(topMatch.ai_match_score)}% compatibility)`
                  : matchData?.message || "AI is checking the startup database for relevant capabilities."}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

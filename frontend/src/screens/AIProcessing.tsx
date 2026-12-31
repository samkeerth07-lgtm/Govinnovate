import { useEffect, useState } from "react";
import { Screen } from "../App";
import BackButton from "../components/BackButton";
import { api, type MatchResponse } from "../lib/api";

const S = {
  page: { padding: "32px 32px", minHeight: "100%", display: "flex", flexDirection: "column" as const, alignItems: "center", justifyContent: "center" },
  card: { background: "#fff", borderRadius: 12, border: "1px solid #E5E7EB", boxShadow: "0 1px 4px rgba(0,0,0,0.05)" } as React.CSSProperties,
};

interface Props { onNavigate: (s: Screen) => void; challengeId: number; }

export default function AIProcessing({ onNavigate, challengeId }: Props) {
  const [challenge, setChallenge] = useState<{ title: string; problem_description: string; department: string; location: string; expected_outcome: string; budget: number; pilot_duration: number; ai_generated?: boolean; kpis: { id: number }[] } | null>(null);
  const [matchCount, setMatchCount] = useState(0);
  const [matchingEngine, setMatchingEngine] = useState("");
  const [readinessCompleted, setReadinessCompleted] = useState(0);
  const [readinessTotal, setReadinessTotal] = useState(9);
  const [error, setError] = useState("");
  const [processingStep, setProcessingStep] = useState(0);
  useEffect(() => {
    Promise.all([
      api<typeof challenge>(`/api/challenges/${challengeId}`),
      api<MatchResponse>(`/api/challenges/${challengeId}/matches`),
      api<{ completed: number; total: number }>(`/api/challenges/${challengeId}/readiness`),
    ]).then(([challengeDetails, matches, readiness]) => {
      setChallenge(challengeDetails);
      setMatchCount(matches.recommended_startups.length + matches.partial_matches.length);
      setMatchingEngine(matches.matching_engine || "");
      setReadinessCompleted(readiness.completed);
      setReadinessTotal(readiness.total);
    }).catch(() => setError("Unable to load AI processing status."));
  }, [challengeId]);
  const taskCount = challenge ? 7 : 0;
  useEffect(() => {
    setProcessingStep(0);
    if (!taskCount) return;
    const timer = window.setInterval(() => {
      setProcessingStep((step) => Math.min(step + 1, taskCount));
    }, 700);
    return () => window.clearInterval(timer);
  }, [challengeId, taskCount]);
  const complete = Boolean(challenge);
  const processingComplete = complete && processingStep >= taskCount;
  const parameterCount = challenge ? [challenge.title, challenge.problem_description, challenge.department, challenge.location, challenge.expected_outcome, challenge.budget, challenge.pilot_duration].filter(Boolean).length : 0;
  const tasks = challenge ? [
    { label: "Analyzing problem statement" },
    { label: "Identifying key challenge parameters" },
    { label: "Searching startup database" },
    { label: "Generating KPIs and success metrics" },
    { label: "Crafting challenge description" },
    { label: "Matching relevant startups" },
    { label: "Readiness assessment preparation" },
  ] : [];
  return (
    <div style={S.page}>
      <div style={{ width: "100%", maxWidth: 860 }}>
        <BackButton onNavigate={onNavigate} screen="create-challenge" />
        <div style={{ textAlign: "center", marginBottom: 40 }}>
          <div style={{
            width: 80, height: 80, borderRadius: "50%",
            background: "linear-gradient(135deg, #2563EB, #3B82F6)",
            display: "flex", alignItems: "center", justifyContent: "center",
            margin: "0 auto 20px",
            boxShadow: "0 8px 24px rgba(91,77,255,0.3)",
          }}>
            <BrainIcon />
          </div>
          <h1 style={{ fontSize: 26, fontWeight: 800, color: "#111827", margin: "0 0 8px" }}>AI Processing Live</h1>
          <p style={{ fontSize: 14, color: "#6B7280", margin: 0 }}>{challenge?.title || "Our AI engine is analyzing your problem and generating a tailored innovation challenge"}</p>
          {challenge && (
            <div style={{ marginTop: 10, display: "inline-flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
              <span style={{ fontSize: 11, fontWeight: 700, padding: "4px 10px", borderRadius: 99, background: challenge.ai_generated ? "#ECFDF5" : "#FFFBEB", color: challenge.ai_generated ? "#047857" : "#B45309", border: `1px solid ${challenge.ai_generated ? "#A7F3D0" : "#FDE68A"}` }}>
                {challenge.ai_generated ? "AI-Powered Analysis" : "Deterministic Fallback Analysis"}
              </span>
              {matchingEngine && (
                <span style={{ fontSize: 11, fontWeight: 600, padding: "4px 10px", borderRadius: 99, background: "#EFF6FF", color: "#2563EB", border: "1px solid #BFDBFE" }}>
                  {matchingEngine}
                </span>
              )}
            </div>
          )}
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
          {/* Checklist */}
          <div style={{ ...S.card, padding: 28 }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: "#111827", marginBottom: 20 }}>Processing Tasks</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {tasks.map((t, i) => {
                const done = i < processingStep;
                const active = i === processingStep && processingStep < tasks.length;
                return (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <div style={{
                    width: 24, height: 24, borderRadius: "50%", flexShrink: 0,
                    background: done ? "#10B981" : active ? "#EFF6FF" : "#F3F4F6",
                    border: active ? "2px solid #2563EB" : "none",
                    display: "flex", alignItems: "center", justifyContent: "center",
                  }}>
                    {done ? (
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>
                    ) : active ? (
                      <div style={{ width: 8, height: 8, borderRadius: "50%", background: "#2563EB", animation: "ai-processing-pulse 0.9s ease-in-out infinite" }}/>
                    ) : null}
                  </div>
                  <span style={{ fontSize: 13, color: done ? "#374151" : active ? "#2563EB" : "#9CA3AF", fontWeight: active ? 600 : 400 }}>
                    {t.label}
                  </span>
                  {active && (
                    <span style={{ marginLeft: "auto", fontSize: 11, background: "#EFF6FF", color: "#2563EB", padding: "2px 8px", borderRadius: 99, fontWeight: 600 }}>
                      Running...
                    </span>
                  )}
                </div>
                );
              })}
            </div>
          </div>

          {/* Brain + progress */}
          <div style={{ ...S.card, padding: 28, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
            {/* Brain SVG illustration */}
            <div style={{
              width: 160, height: 160,
              background: "radial-gradient(circle at 40% 40%, #EFF6FF, #DBEAFE)",
              borderRadius: "50%",
              display: "flex", alignItems: "center", justifyContent: "center",
              marginBottom: 28,
              position: "relative",
            }}>
              <svg width="80" height="80" viewBox="0 0 80 80" fill="none">
                <ellipse cx="40" cy="40" rx="32" ry="28" fill="#EFF6FF" stroke="#BFDBFE" strokeWidth="2"/>
                <path d="M25 30 Q30 20 40 22 Q50 20 55 30" stroke="#2563EB" strokeWidth="2" fill="none" strokeLinecap="round"/>
                <path d="M20 40 Q22 32 28 34 Q26 42 28 48 Q22 46 20 40Z" fill="#D4D0FF"/>
                <path d="M60 40 Q58 32 52 34 Q54 42 52 48 Q58 46 60 40Z" fill="#D4D0FF"/>
                <path d="M28 34 Q30 38 32 36 Q34 32 38 35 Q42 38 44 34 Q48 30 52 34" stroke="#2563EB" strokeWidth="1.5" fill="none"/>
                <path d="M28 48 Q32 52 38 50 Q44 48 52 48" stroke="#2563EB" strokeWidth="1.5" fill="none"/>
                <circle cx="40" cy="40" r="3" fill="#2563EB"/>
                <circle cx="32" cy="38" r="2" fill="#3B82F6"/>
                <circle cx="48" cy="38" r="2" fill="#3B82F6"/>
                <circle cx="36" cy="46" r="1.5" fill="#2563EB" opacity="0.6"/>
                <circle cx="44" cy="46" r="1.5" fill="#2563EB" opacity="0.6"/>
              </svg>
              {/* Orbit dots */}
              {[0, 60, 120, 180, 240, 300].map((deg, i) => (
                <div key={i} style={{
                  position: "absolute",
                  width: 8, height: 8, borderRadius: "50%",
                  background: i % 2 === 0 ? "#2563EB" : "#3B82F6",
                  opacity: 0.6 + (i * 0.05),
                  top: "50%", left: "50%",
                  transform: `rotate(${deg}deg) translateX(72px) translateY(-50%)`,
                }}/>
              ))}
            </div>

            <div style={{ width: "100%", marginBottom: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                <span style={{ fontSize: 13, color: "#374151", fontWeight: 600 }}>Overall Progress</span>
                <span style={{ fontSize: 13, fontWeight: 800, color: "#2563EB" }}>{tasks.length ? `${Math.round(processingStep / tasks.length * 100)}%` : "0%"}</span>
              </div>
              <div style={{ height: 10, background: "#E5E7EB", borderRadius: 5, overflow: "hidden" }}>
                <div style={{
                  width: `${tasks.length ? processingStep / tasks.length * 100 : 0}%`, height: "100%",
                  background: "linear-gradient(90deg, #2563EB, #3B82F6)",
                  borderRadius: 5,
                  transition: "width 0.5s ease",
                }}/>
              </div>
            </div>
            <div style={{ fontSize: 12, color: "#6B7280", textAlign: "center" }}>
              {error || (processingComplete ? `Analysis complete · ${challenge?.kpis.length ?? 0} KPI suggestion${challenge?.kpis.length === 1 ? "" : "s"} · Readiness ${readinessCompleted}/${readinessTotal}` : complete ? "Processing challenge data..." : "Analysis in progress...")}
            </div>
          </div>
        </div>

        {/* Stats row */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12, marginTop: 20 }}>
          {[
            { label: "Startups Scanned", value: processingComplete ? String(matchCount) : "..." },
            { label: "Parameters Analyzed", value: processingComplete ? String(parameterCount) : "..." },
            { label: "KPIs Generated", value: processingComplete ? String(challenge?.kpis.length ?? 0) : "..." },
          ].map((s) => (
            <div key={s.label} style={{ ...S.card, padding: "16px 20px", textAlign: "center" }}>
              <div style={{ fontSize: 22, fontWeight: 800, color: "#2563EB", marginBottom: 4 }}>{s.value}</div>
              <div style={{ fontSize: 12, color: "#6B7280" }}>{s.label}</div>
            </div>
          ))}
        </div>

        <div style={{ textAlign: "center", marginTop: 28 }}>
          <button disabled={!processingComplete} onClick={() => onNavigate("challenge-output")} style={{
            background: processingComplete ? "#2563EB" : "#D1D5DB", color: "#fff", border: "none", borderRadius: 8,
            padding: "12px 32px", fontSize: 14, fontWeight: 700, cursor: processingComplete ? "pointer" : "not-allowed", fontFamily: "'Inter', sans-serif",
          }}>
            {processingComplete ? "View Challenge Output →" : "Processing..."}
          </button>
          <div style={{ fontSize: 12, color: "#9CA3AF", marginTop: 8 }}>Processing stages complete before review</div>
        </div>
      </div>
    </div>
  );
}

function BrainIcon() {
  return (
    <svg width="36" height="36" viewBox="0 0 36 36" fill="none">
      <path d="M18 4C12 4 7 8.5 7 14c0 2.5 1 4.8 2.6 6.5L9 28h18l-.6-7.5C28 18.8 29 16.5 29 14c0-5.5-5-10-11-10z" fill="rgba(255,255,255,0.3)"/>
      <path d="M14 14c0-1.1.9-2 2-2s2 .9 2 2M20 14c0-1.1.9-2 2-2" stroke="white" strokeWidth="1.5" strokeLinecap="round"/>
      <circle cx="18" cy="14" r="2" fill="white"/>
    </svg>
  );
}

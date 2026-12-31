import { useEffect, useState } from "react";
import { Screen } from "../App";
import BackButton from "../components/BackButton";
import { api } from "../lib/api";

const S = {
  page: { padding: "28px 36px 48px", maxWidth: 1380, margin: "0 auto", minHeight: "100%" } as React.CSSProperties,
  card: { background: "#fff", borderRadius: 8, border: "1px solid var(--gi-border)", boxShadow: "var(--gi-shadow-sm)" } as React.CSSProperties,
};

interface Props { onNavigate: (s: Screen) => void; pilotId: number; }

function formatKpiUnit(unit: string) {
  return ["percentage", "percent", "%"].includes(unit.trim().toLowerCase()) ? "%" : unit;
}

export default function EvaluationScale({ onNavigate, pilotId }: Props) {
  const [evaluation, setEvaluation] = useState<{ overall_score: number; kpi_achievement_score: number; milestone_achievement_score: number; data_quality_score: number; operational_score: number; recommendation: string; decision: string | null; ai_summary: string; evaluation_mode?: string; key_findings?: string[]; risk_factors?: string[]; evaluated_at?: string } | null>(null);
  const [kpis, setKpis] = useState<{ name: string; baseline: number | null; target: number | null; current_value: number | null; unit: string; achievement_percentage: number | null; improvement: number | null; target_status: string; status: string }[]>([]);
  const [pilotContext, setPilotContext] = useState<{ pilot: { end_date: string; status: string }; challenge: { title: string; department: string; location: string; budget: number; pilot_duration: number }; startup: { startup_name: string }; milestones: { id: number; name: string; status: string; completion_date: string | null }[] } | null>(null);
  const [issues, setIssues] = useState<{ id: number; severity: string; date: string; status: string; details: string }[]>([]);
  const [error, setError] = useState("");
  const [savingDecision, setSavingDecision] = useState(false);
  const [decisionMessage, setDecisionMessage] = useState("");
  async function loadReport() {
    setError("");
    const [kpiDetails, evaluationDetails, pilotDetails, issueDetails] = await Promise.all([api<typeof kpis>(`/api/pilots/${pilotId}/kpis`), api<typeof evaluation>(`/api/pilots/${pilotId}/evaluation`).catch(() => api<typeof evaluation>(`/api/pilots/${pilotId}/evaluate`, { method: "POST" })), api<typeof pilotContext>(`/api/pilots/${pilotId}/plan`), api<typeof issues>(`/api/pilots/${pilotId}/issues`)]);
    setKpis(kpiDetails);
    setEvaluation(evaluationDetails);
    setPilotContext(pilotDetails);
    setIssues(issueDetails);
  }
  useEffect(() => { loadReport().catch(() => setError("Unable to load pilot evaluation.")); }, [pilotId]);
  const kpiResults = kpis.map((kpi) => ({ label: kpi.name, baseline: `${kpi.baseline ?? "Not specified"}${kpi.baseline === null ? "" : formatKpiUnit(kpi.unit)}`, target: `${kpi.target ?? "Not specified"}${kpi.target === null ? "" : formatKpiUnit(kpi.unit)}`, achieved: `${kpi.current_value ?? "Not Available"}${kpi.current_value === null ? "" : formatKpiUnit(kpi.unit)}`, improvement: kpi.improvement, targetStatus: kpi.target_status, status: kpi.status, met: kpi.target_status === "ACHIEVED" }));
  const metCount = kpiResults.filter(k => k.met).length;
  async function decide(decision: string) {
    setSavingDecision(true);
    setDecisionMessage("");
    try {
      await api(`/api/pilots/${pilotId}/decision`, { method: "POST", body: JSON.stringify({ decision, comments: "Recorded from evaluation report" }) });
      await loadReport();
      setDecisionMessage("Decision saved.");
    } catch { setDecisionMessage("Decision could not be saved."); } finally { setSavingDecision(false); }
  }
  if (error) return <div style={S.page}><div style={{ color: "#B91C1C" }}>{error}</div></div>;
  if (!evaluation) return <div style={S.page}><div style={{ color: "#6B7280" }}>Loading evaluation...</div></div>;

  return (
    <div style={S.page}>
      <BackButton onNavigate={onNavigate} screen="pilot-dashboard" />
      <div style={{ marginBottom: 24 }}>
        <div style={{ fontSize: 13, color: "#6B7280", marginBottom: 4 }}>Pilots → Evaluation & Scale Decision</div>
        <h1 style={{ fontSize: 24, fontWeight: 700, color: "#111827", margin: 0 }}>Evaluation & Scale Decision</h1>
        <p style={{ fontSize: 14, color: "#6B7280", margin: "4px 0 0" }}>{pilotContext ? `${pilotContext.startup.startup_name} × ${pilotContext.challenge.title} · ${pilotContext.challenge.location}` : "Loading pilot details..."}</p>
        {evaluation?.evaluated_at && <div style={{ fontSize: 11, color: "#9CA3AF", marginTop: 6 }}>Report generated {new Date(evaluation.evaluated_at).toLocaleString("en-IN")}</div>}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 340px", gap: 24 }}>
        {/* Left */}
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          {/* KPI Achievement */}
          <div style={{ ...S.card, padding: 28 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: "#111827" }}>KPI Achievement Checklist</div>
              <span style={{ fontSize: 13, fontWeight: 600, color: "#6B7280" }}>{metCount}/{kpiResults.length} Targets Met</span>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {kpiResults.map((kpi) => (
                <div key={kpi.label} style={{
                  display: "flex", alignItems: "center", gap: 14,
                  padding: "14px 16px", borderRadius: 10,
                  background: kpi.met ? "#F0FDF4" : "#FFF1F1",
                  border: `1px solid ${kpi.met ? "#BBF7D0" : "#FCA5A5"}`,
                }}>
                  <div style={{
                    width: 28, height: 28, borderRadius: "50%", flexShrink: 0,
                    background: kpi.met ? "#10B981" : "#EF4444",
                    display: "flex", alignItems: "center", justifyContent: "center",
                  }}>
                    {kpi.met ? (
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>
                    ) : (
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                    )}
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 14, fontWeight: 600, color: kpi.met ? "#065F46" : "#991B1B" }}>{kpi.label}</div>
                    <div style={{ fontSize: 12, color: "#6B7280", marginTop: 2 }}>Baseline: {kpi.baseline} · Target: {kpi.target}</div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontSize: 16, fontWeight: 800, color: kpi.met ? "#10B981" : "#EF4444" }}>{kpi.achieved}</div>
                    <div style={{ fontSize: 11, color: kpi.met ? "#10B981" : "#EF4444", fontWeight: 600 }}>{kpi.improvement === null ? "Waiting for data" : `${kpi.improvement}% improvement · ${kpi.targetStatus.replaceAll("_", " ")}`}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div style={{ ...S.card, padding: 28 }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: "#111827", marginBottom: 18 }}>Score Breakdown</div>
            {[
              { label: "KPI achievement", value: evaluation.kpi_achievement_score, color: "#5B4DFF" },
              { label: "Milestone achievement", value: evaluation.milestone_achievement_score, color: "#10B981" },
              { label: "Data quality", value: evaluation.data_quality_score, color: "#F59E0B" },
              { label: "Operational performance", value: evaluation.operational_score, color: "#F97316" },
            ].map((score) => (
              <div key={score.label} style={{ marginBottom: 14 }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "#374151", marginBottom: 6 }}><span>{score.label}</span><strong>{Math.round(score.value ?? 0)}%</strong></div>
                <div style={{ height: 7, background: "#E5E7EB", borderRadius: 4, overflow: "hidden" }}><div style={{ width: `${Math.min(100, Math.max(0, score.value ?? 0))}%`, height: "100%", background: score.color, borderRadius: 4 }} /></div>
              </div>
            ))}
          </div>

          <div style={{ ...S.card, padding: 28 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: "#111827" }}>Pilot Delivery</div>
              <span style={{ fontSize: 11, color: "#6B7280" }}>{pilotContext?.pilot.status || "Loading..."}</span>
            </div>
            {(pilotContext?.milestones || []).map((milestone) => (
              <div key={milestone.id} style={{ display: "flex", justifyContent: "space-between", padding: "9px 0", borderBottom: "1px solid #F3F4F6", fontSize: 12 }}>
                <span style={{ color: "#374151" }}>{milestone.name}</span><span style={{ color: milestone.status === "COMPLETED" ? "#059669" : "#6B7280", fontWeight: 600 }}>{milestone.status.replaceAll("_", " ")}</span>
              </div>
            ))}
            {issues.length > 0 && <div style={{ marginTop: 16, color: "#B45309", fontSize: 12, fontWeight: 600 }}>{issues.filter((issue) => issue.status === "OPEN").length} open issue(s) are included in the operational score.</div>}
          </div>

          {/* AI Summary */}
          <div style={{ ...S.card, padding: 28, background: "#FAFAFE", borderColor: "#C7C0FF" }}>
            <div style={{ display: "flex", gap: 10, marginBottom: 16, alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
              <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                <div style={{ width: 36, height: 36, borderRadius: 10, background: "#5B4DFF", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2"><path d="M12 2a10 10 0 1 0 10 10M12 8v4l3 3"/><circle cx="18" cy="6" r="3"/></svg>
                </div>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: "#5B4DFF" }}>Evaluation Summary</div>
                  <div style={{ fontSize: 12, color: "#6B7280" }}>
                    {evaluation.evaluation_mode === "ai" ? "AI-Assisted Evaluation + Quantitative Scoring" : "Rule-Based Evaluation Fallback (Deterministic Scoring)"}
                  </div>
                </div>
              </div>
              <span style={{ fontSize: 11, fontWeight: 700, padding: "4px 10px", borderRadius: 99, background: evaluation.evaluation_mode === "ai" ? "#ECFDF5" : "#FFFBEB", color: evaluation.evaluation_mode === "ai" ? "#047857" : "#B45309", border: `1px solid ${evaluation.evaluation_mode === "ai" ? "#A7F3D0" : "#FDE68A"}` }}>
                {evaluation.evaluation_mode === "ai" ? "AI-Assisted" : "Rule-Based Fallback"}
              </span>
            </div>
            <p style={{ fontSize: 14, color: "#374151", lineHeight: 1.8, margin: "0 0 16px" }}>
              {evaluation.ai_summary} Overall score: <strong>{evaluation.overall_score}%</strong>. {metCount} of {kpiResults.length} KPI targets are currently met.
            </p>
            {evaluation.key_findings && evaluation.key_findings.length > 0 && (
              <ul style={{ margin: "0 0 14px", paddingLeft: 18, color: "#374151", fontSize: 13, lineHeight: 1.6 }}>
                {evaluation.key_findings.map((finding) => <li key={finding}>{finding}</li>)}
              </ul>
            )}
            <p style={{ fontSize: 14, color: "#374151", lineHeight: 1.8, margin: 0 }}>
              <strong>Recommendation:</strong> {evaluation.recommendation}. This is decision support; government officials retain final legal and procurement authority.
            </p>
          </div>

          {/* Action buttons */}
          <div style={{ display: "flex", gap: 12 }}>
            <button disabled={savingDecision} onClick={() => decide("SCALE_UP")} style={{
              flex: 2, background: "#10B981", color: "#fff", border: "none", borderRadius: 10,
              padding: "16px", fontSize: 15, fontWeight: 700, cursor: "pointer", fontFamily: "'Inter', sans-serif",
              display: "flex", flexDirection: "column", alignItems: "center", gap: 4,
            }}>
              <span>✓ Proceed to Scale</span>
              <span style={{ fontSize: 12, fontWeight: 400, opacity: 0.9 }}>City-wide deployment</span>
            </button>
            <button disabled={savingDecision} onClick={() => decide("RETEST")} style={{
              flex: 1, background: "#F97316", color: "#fff", border: "none", borderRadius: 10,
              padding: "16px", fontSize: 15, fontWeight: 700, cursor: "pointer", fontFamily: "'Inter', sans-serif",
              display: "flex", flexDirection: "column", alignItems: "center", gap: 4,
            }}>
              <span>↺ Retest Pilot</span>
              <span style={{ fontSize: 12, fontWeight: 400, opacity: 0.9 }}>Fix & retry</span>
            </button>
            <button disabled={savingDecision} onClick={() => decide("STOP")} style={{
              flex: 1, background: "#EF4444", color: "#fff", border: "none", borderRadius: 10,
              padding: "16px", fontSize: 15, fontWeight: 700, cursor: "pointer", fontFamily: "'Inter', sans-serif",
              display: "flex", flexDirection: "column", alignItems: "center", gap: 4,
            }}>
              <span>✕ Stop Pilot</span>
              <span style={{ fontSize: 12, fontWeight: 400, opacity: 0.9 }}>Close challenge</span>
            </button>
          </div>
          {decisionMessage && <div style={{ fontSize: 12, color: decisionMessage === "Decision saved." ? "#047857" : "#B91C1C" }}>{decisionMessage}</div>}
        </div>

        {/* Right */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {/* Overall score */}
          <div style={{ ...S.card, padding: 28, display: "flex", flexDirection: "column", alignItems: "center" }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: "#111827", marginBottom: 20 }}>Overall Pilot Score</div>
            <div style={{ position: "relative", width: 180, height: 180, marginBottom: 16 }}>
              <svg width="180" height="180" viewBox="0 0 180 180">
                {(() => { const circumference = 2 * Math.PI * 78; const percentage = Math.max(0, Math.min(100, evaluation.overall_score)); return <>
                <circle cx="90" cy="90" r="78" fill="none" stroke="#E5E7EB" strokeWidth="14"/>
                <circle cx="90" cy="90" r="78" fill="none" stroke="#10B981" strokeWidth="14" strokeLinecap="round"
                  strokeDasharray={`${circumference} ${circumference}`}
                  strokeDashoffset={circumference * (1 - percentage / 100)}
                  transform="rotate(-90 90 90)"
                />
                </>; })()}
              </svg>
              <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
                <div style={{ fontSize: 48, fontWeight: 900, color: "#111827", lineHeight: 1 }}>{Math.round(evaluation.overall_score)}</div>
                <div style={{ fontSize: 16, color: "#6B7280" }}>%</div>
              </div>
            </div>
            <div style={{ fontSize: 16, fontWeight: 700, color: "#10B981", marginBottom: 4 }}>{evaluation.recommendation}</div>
            <div style={{ fontSize: 12, color: "#6B7280", textAlign: "center" }}>{metCount} of {kpiResults.length} KPIs achieved</div>
          </div>

          {/* Pilot stats */}
          <div style={{ ...S.card, padding: 20 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#111827", marginBottom: 14 }}>Pilot Summary</div>
            {[
              { label: "Duration", value: pilotContext ? `${pilotContext.challenge.pilot_duration} days` : "Loading..." },
              { label: "Challenge Budget", value: pilotContext ? `₹${(pilotContext.challenge.budget / 100000).toLocaleString("en-IN")}L` : "Loading..." },
              { label: "Pilot Location", value: pilotContext?.challenge.location || "Loading..." },
              { label: "Department", value: pilotContext?.challenge.department || "Loading..." },
              { label: "KPIs Tracked", value: String(kpis.length) },
              { label: "Pilot End Date", value: pilotContext?.pilot.end_date || "Loading..." },
            ].map((item) => (
              <div key={item.label} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid #F9FAFB" }}>
                <span style={{ fontSize: 12, color: "#6B7280" }}>{item.label}</span>
                <span style={{ fontSize: 12, fontWeight: 600, color: "#374151" }}>{item.value}</span>
              </div>
            ))}
          </div>

          {/* Pilot context */}
          <div style={{ ...S.card, padding: 20, background: "#F0FDF4", borderColor: "#6EE7B7" }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#065F46", marginBottom: 12 }}>Pilot Context</div>
            {[
              { label: "Startup", value: pilotContext?.startup.startup_name || "Loading..." },
              { label: "Challenge", value: pilotContext?.challenge.title || "Loading..." },
              { label: "Recommendation", value: evaluation.recommendation },
              { label: "Decision", value: evaluation.decision || "Pending" },
            ].map((item) => (
              <div key={item.label} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid #BBF7D0" }}>
                <span style={{ fontSize: 12, color: "#065F46" }}>{item.label}</span>
                <span style={{ fontSize: 12, fontWeight: 700, color: "#065F46" }}>{item.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

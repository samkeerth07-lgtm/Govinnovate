import { useEffect, useState } from "react";
import { Screen } from "../App";
import BackButton from "../components/BackButton";
import { api } from "../lib/api";

const S = {
  page: { padding: "32px 32px", minHeight: "100%" } as React.CSSProperties,
  card: { background: "#fff", borderRadius: 12, border: "1px solid #E5E7EB", boxShadow: "0 1px 4px rgba(0,0,0,0.05)" } as React.CSSProperties,
};

interface Props { onNavigate: (s: Screen) => void; challengeId: number; }

const categories: Record<string, string> = { problem: "Content", kpis: "Content", evaluation: "Content", budget: "Financial", scope: "Operational", legal: "Legal", ipr_data: "Legal", stakeholder: "Governance", review_board: "Governance" };

export default function ReadinessCheck({ onNavigate, challengeId }: Props) {
  const [checks, setChecks] = useState<{ key: string; label: string; done: boolean }[]>([]);
  const [canPublish, setCanPublish] = useState(false);
  const [challenge, setChallenge] = useState<{ title: string; department: string; budget: number; pilot_duration: number; location: string; kpis: { id: number; approved: boolean }[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [publishing, setPublishing] = useState(false);
  async function refresh() {
    const [readiness, details] = await Promise.all([api<{ items: typeof checks; can_publish: boolean }>(`/api/challenges/${challengeId}/readiness`), api<typeof challenge>(`/api/challenges/${challengeId}`)]);
    setChecks(readiness.items); setCanPublish(readiness.can_publish); setChallenge(details); setLoading(false);
  }
  useEffect(() => { refresh().catch(() => setLoading(false)); }, [challengeId]);
  async function complete(key: string) {
    if (key === "kpis") {
      await Promise.all((challenge?.kpis || []).filter((kpi) => !kpi.approved).map((kpi) => api(`/api/challenges/${challengeId}/kpis/${kpi.id}/approve`, { method: "POST" })));
    } else {
      const approvalTypes: Record<string, string> = { budget: "BUDGET", legal: "LEGAL", ipr_data: "IPR_DATA", stakeholder: "STAKEHOLDER", review_board: "REVIEW_BOARD" };
      if (approvalTypes[key]) await api(`/api/challenges/${challengeId}/approvals`, { method: "POST", body: JSON.stringify({ approval_type: approvalTypes[key], status: "APPROVED", approved_by: "Demo Officer" }) });
    }
    await refresh();
  }
  async function publish() {
    setPublishing(true);
    try { await api(`/api/challenges/${challengeId}/publish`, { method: "POST" }); onNavigate("startup-discovery"); } finally { setPublishing(false); }
  }
  const doneCount = checks.filter(c => c.done).length;
  const score = Math.round((doneCount / checks.length) * 100);

  return (
    <div style={S.page}>
      <BackButton onNavigate={onNavigate} screen="challenge-output" />
      <div style={{ marginBottom: 24 }}>
        <div style={{ fontSize: 13, color: "#6B7280", marginBottom: 4 }}>Challenges → Readiness Check</div>
        <h1 style={{ fontSize: 24, fontWeight: 700, color: "#111827", margin: 0 }}>Challenge Readiness Check</h1>
        <p style={{ fontSize: 14, color: "#6B7280", margin: "4px 0 0" }}>Verify all prerequisites before publishing your challenge</p>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 320px", gap: 24 }}>
        {/* Checklist */}
        <div style={{ ...S.card, padding: 32 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: "#111827" }}>Readiness Checklist</div>
            <span style={{ fontSize: 13, fontWeight: 600, color: "#6B7280" }}>{doneCount}/{checks.length} Completed</span>
          </div>

          {/* Category grouping */}
          {["Content", "Financial", "Operational", "Legal", "Governance"].map((cat) => {
            const catChecks = checks.filter(c => categories[c.key] === cat);
            if (!catChecks.length) return null;
            return (
              <div key={cat} style={{ marginBottom: 24 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#9CA3AF", textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 10 }}>{cat}</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {catChecks.map((check) => (
                    <div key={check.key} style={{
                      display: "flex", alignItems: "center", gap: 14,
                      padding: "14px 16px", borderRadius: 10,
                      background: check.done ? "#F0FDF4" : "#FFF7ED",
                      border: `1px solid ${check.done ? "#BBF7D0" : "#FED7AA"}`,
                    }}>
                      <div style={{
                        width: 28, height: 28, borderRadius: "50%",
                        background: check.done ? "#10B981" : "#FEF3C7",
                        border: check.done ? "none" : "2px solid #F59E0B",
                        display: "flex", alignItems: "center", justifyContent: "center",
                        flexShrink: 0,
                      }}>
                        {check.done ? (
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>
                        ) : (
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#F59E0B" strokeWidth="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                        )}
                      </div>
                      <span style={{ fontSize: 14, color: check.done ? "#065F46" : "#92400E", fontWeight: check.done ? 500 : 600, flex: 1 }}>
                        {check.label}
                      </span>
                      {!check.done && (
                        <button onClick={() => complete(check.key).catch(() => undefined)} style={{ fontSize: 12, color: "#F59E0B", background: "#FFFBEB", border: "1px solid #FDE68A", borderRadius: 6, padding: "4px 12px", cursor: "pointer", fontFamily: "'Inter', sans-serif", fontWeight: 600 }}>
                          Complete
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}

          <div style={{ paddingTop: 20, borderTop: "1px solid #F3F4F6", display: "flex", gap: 12 }}>
            <button onClick={() => onNavigate("challenge-output")} style={{ background: "#F3F4F6", color: "#374151", border: "none", borderRadius: 8, padding: "12px 20px", fontSize: 14, fontWeight: 600, cursor: "pointer", fontFamily: "'Inter', sans-serif" }}>
              ← Back
            </button>
            <button disabled={!canPublish || publishing} onClick={publish} style={{ background: canPublish ? "#10B981" : "#D1D5DB", color: "#fff", border: "none", borderRadius: 8, padding: "12px 28px", fontSize: 14, fontWeight: 700, cursor: canPublish ? "pointer" : "not-allowed", fontFamily: "'Inter', sans-serif", display: "flex", alignItems: "center", gap: 8 }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
              {publishing ? "Publishing..." : "Publish Challenge"}
            </button>
          </div>
        </div>

        {/* Score + summary */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {/* Circular score */}
          <div style={{ ...S.card, padding: 28, display: "flex", flexDirection: "column", alignItems: "center" }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: "#111827", marginBottom: 24 }}>Readiness Score</div>
            <div style={{ position: "relative", width: 160, height: 160, marginBottom: 20 }}>
              <svg width="160" height="160" viewBox="0 0 160 160">
                {(() => { const circumference = 2 * Math.PI * 68; const percentage = Math.max(0, Math.min(100, score)); return <>
                <circle cx="80" cy="80" r="68" fill="none" stroke="#E5E7EB" strokeWidth="12"/>
                <circle
                  cx="80" cy="80" r="68"
                  fill="none"
                  stroke="#10B981"
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeDasharray={`${circumference} ${circumference}`}
                  strokeDashoffset={circumference * (1 - percentage / 100)}
                  transform="rotate(-90 80 80)"
                />
                </>; })()}
              </svg>
              <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
                <div style={{ fontSize: 36, fontWeight: 800, color: "#111827" }}>{score}</div>
                <div style={{ fontSize: 14, color: "#6B7280" }}>%</div>
              </div>
            </div>
            <div style={{ fontSize: 14, fontWeight: 700, color: canPublish ? "#10B981" : "#F59E0B", marginBottom: 4 }}>{canPublish ? "Ready to Publish" : "Needs Attention"}</div>
            <div style={{ fontSize: 12, color: "#6B7280", textAlign: "center" }}>
              {checks.length - doneCount} items remaining for perfect score
            </div>
          </div>

          {/* Summary */}
          <div style={{ ...S.card, padding: 20 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#111827", marginBottom: 14 }}>Challenge Summary</div>
            {[
              { label: "Title", value: challenge?.title || "Loading..." },
              { label: "Dept", value: challenge?.department || "Loading..." },
              { label: "Budget", value: challenge ? `₹${challenge.budget / 100000} Lakhs` : "Loading..." },
              { label: "Duration", value: challenge ? `${Math.round(challenge.pilot_duration / 30)} Months` : "Loading..." },
              { label: "Location", value: challenge?.location || "Loading..." },
              { label: "KPIs", value: challenge ? `${challenge.kpis.length} defined` : "Loading..." },
            ].map((item) => (
              <div key={item.label} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid #F9FAFB" }}>
                <span style={{ fontSize: 12, color: "#6B7280" }}>{item.label}</span>
                <span style={{ fontSize: 12, fontWeight: 600, color: "#374151" }}>{item.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

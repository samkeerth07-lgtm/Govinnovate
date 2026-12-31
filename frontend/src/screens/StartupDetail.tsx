import { useEffect, useState } from "react";
import { Screen } from "../App";
import BackButton from "../components/BackButton";
import { api, type MatchResponse, type PilotInvitation, type Startup } from "../lib/api";

const S = {
  page: { padding: "28px 36px 48px", maxWidth: 1380, margin: "0 auto", minHeight: "100%" } as React.CSSProperties,
  card: { background: "#fff", borderRadius: 8, border: "1px solid var(--gi-border)", boxShadow: "var(--gi-shadow-sm)" } as React.CSSProperties,
};

interface Props { onNavigate: (s: Screen) => void; startupId: string; challengeId: number; }

export default function StartupDetail({ onNavigate, startupId, challengeId }: Props) {
  const [startup, setStartup] = useState<Startup | null>(null);
  const [match, setMatch] = useState<MatchResponse["recommended_startups"][number] | MatchResponse["partial_matches"][number] | null>(null);
  const [error, setError] = useState("");
  const [invitation, setInvitation] = useState<PilotInvitation | null>(null);
  const [inviting, setInviting] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (!challengeId) {
      api<Startup>(`/api/startups/${startupId}`)
        .then((startupDetails) => {
          setStartup(startupDetails);
          setMatch(null);
          setInvitation(null);
        })
        .catch(() => setError("Unable to load startup details."));
      return;
    }
    Promise.all([
      api<Startup>(`/api/startups/${startupId}`),
      api<MatchResponse>(`/api/challenges/${challengeId}/matches?minimum_score=0`),
      api<PilotInvitation[]>(`/api/pilot-invitations`),
    ]).then(([startupDetails, matchDetails, invitations]) => {
      setStartup(startupDetails);
      setMatch([...matchDetails.recommended_startups, ...matchDetails.partial_matches].find((item) => item.startup.startup_id === startupId) || null);
      setInvitation(invitations.find((item) => item.challenge_id === challengeId && item.startup_id === startupDetails.id) || null);
    }).catch(() => setError("Unable to load startup details."));
  }, [startupId, challengeId]);
  async function inviteStartup() {
    if (!startup) return;
    setInviting(true);
    setError("");
    try {
      await api(`/api/challenges/${challengeId}/startup-selection?startup_id=${startup.id}`, { method: "POST" });
      const created = await api<PilotInvitation>(`/api/challenges/${challengeId}/startup-invitations?startup_id=${startup.id}`, { method: "POST", body: JSON.stringify({ message }) });
      setInvitation(created);
    } catch {
      setError("Unable to send pilot invitation.");
    } finally {
      setInviting(false);
    }
  }
  async function respondToClarification() {
    if (!invitation) return;
    const response = window.prompt("Reply to the startup's clarification", "") || "";
    if (!response.trim()) return;
    setError("");
    try {
      const updated = await api<PilotInvitation>(`/api/pilot-invitations/${invitation.id}/clarification-response`, { method: "POST", body: JSON.stringify({ message: response }) });
      setInvitation(updated);
    } catch { setError("Unable to send clarification response."); }
  }
  if (error) return <div style={S.page}><div style={{ color: "#B91C1C" }}>{error}</div></div>;
  if (!startup) return <div style={S.page}><div style={{ color: "#6B7280" }}>Loading startup details...</div></div>;
  const evalScores = [
    { label: "Technical Capability", score: startup.technical_capability_score, color: "#2563EB" },
    { label: "Scalability Potential", score: startup.scalability_score, color: "#10B981" },
    { label: "Government Experience", score: Math.min(100, 35 + startup.government_experience * 13), color: "#F59E0B" },
  ];
  return (
    <div style={S.page}>
      <BackButton onNavigate={onNavigate} screen="startup-discovery" />
      <div style={{ marginBottom: 24 }}>
        <div style={{ fontSize: 13, color: "#6B7280", marginBottom: 4 }}>Startups → {startup.startup_name}</div>
        <h1 style={{ fontSize: 24, fontWeight: 700, color: "#111827", margin: 0 }}>Startup Detail & Evaluation</h1>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 320px", gap: 24 }}>
        {/* Left: Profile + Scorecard */}
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          {/* Profile card */}
          <div style={{ ...S.card, padding: 28 }}>
            <div style={{ display: "flex", gap: 20, marginBottom: 24 }}>
              <div style={{
                width: 60, height: 60, borderRadius: 8,
                background: "#2563EB",
                display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: 20, fontWeight: 700, color: "#fff",
                flexShrink: 0,
              }}>{startup.startup_name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "ST"}</div>
              <div style={{ flex: 1 }}>
                 <div style={{ fontSize: 22, fontWeight: 800, color: "#111827", marginBottom: 4 }}>{startup.startup_name}</div>
                 <div style={{ fontSize: 14, color: "#6B7280", marginBottom: 8 }}>{startup.description}</div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {[startup.funding_stage, startup.city, `${startup.team_size} employees`, `Source: ${startup.data_source}`].map((tag) => (
                    <span key={tag} style={{ fontSize: 11, background: "#F3F4F6", color: "#374151", padding: "4px 10px", borderRadius: 99, fontWeight: 500 }}>{tag}</span>
                  ))}
                </div>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12, marginBottom: 24 }}>
                  {[
                  { label: "Pilot ready", value: startup.pilot_ready ? "Yes" : "No" },
                  { label: "Govt projects", value: String(startup.government_experience) },
                  { label: "Security", value: startup.security_readiness },
                  { label: "Pilot cost", value: `₹${startup.estimated_pilot_cost_lakh}L` },
              ].map((s) => (
                <div key={s.label} style={{ textAlign: "center", padding: "12px", background: "#F9FAFB", borderRadius: 8 }}>
                  <div style={{ fontSize: 18, fontWeight: 800, color: "#111827", marginBottom: 2 }}>{s.value}</div>
                  <div style={{ fontSize: 11, color: "#6B7280" }}>{s.label}</div>
                </div>
              ))}
            </div>

            <div style={{ fontSize: 14, color: "#374151", lineHeight: 1.7, marginBottom: 20 }}>
                {startup.description} Previous deployments recorded: {startup.previous_deployments}.
            </div>

            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                {startup.technologies.split(";").map((t) => (
                <span key={t} style={{ fontSize: 11, background: "#EFF6FF", color: "#2563EB", padding: "5px 12px", borderRadius: 99, fontWeight: 600 }}>{t}</span>
              ))}
            </div>
          </div>

          {/* Evaluation Scorecard */}
          <div style={{ ...S.card, padding: 28 }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: "#111827", marginBottom: 24 }}>Evaluation Scorecard</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {evalScores.map((item) => (
                <div key={item.label}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                    <span style={{ fontSize: 14, color: "#374151", fontWeight: 500 }}>{item.label}</span>
                    <span style={{ fontSize: 14, fontWeight: 700, color: item.color }}>{item.score}%</span>
                  </div>
                  <div style={{ height: 8, background: "#E5E7EB", borderRadius: 4, overflow: "hidden" }}>
                    <div style={{
                      width: `${item.score}%`, height: "100%",
                      background: item.color, borderRadius: 4,
                      transition: "width 0.6s ease",
                    }}/>
                  </div>
                </div>
              ))}
            </div>

            <div style={{ marginTop: 24, display: "flex", gap: 12, flexWrap: "wrap" }}>
              <button onClick={() => onNavigate("startup-discovery")} style={{ background: "#F3F4F6", color: "#374151", border: "none", borderRadius: 8, padding: "11px 20px", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "'Inter', sans-serif" }}>
                View Other Startups
              </button>
              {challengeId > 0 ? (
                <>
                  {(!invitation || invitation.status === "DECLINED") && <textarea value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Optional message for the startup" rows={2} style={{ minWidth: 240, padding: 10, border: "1px solid #E5E7EB", borderRadius: 8, fontFamily: "inherit", fontSize: 12 }} />}
                  <button onClick={inviteStartup} disabled={inviting || Boolean(invitation && invitation.status !== "DECLINED")} style={{ background: inviting || (invitation && invitation.status !== "DECLINED") ? "#93C5FD" : "#2563EB", color: "#fff", border: "none", borderRadius: 8, padding: "11px 24px", fontSize: 13, fontWeight: 700, cursor: inviting || (invitation && invitation.status !== "DECLINED") ? "default" : "pointer", fontFamily: "'Inter', sans-serif" }}>
                    {inviting ? "Sending invitation..." : invitation && invitation.status !== "DECLINED" ? "Invitation Sent" : invitation ? "Invite Again" : "Invite to Pilot"}
                  </button>
                  {invitation && <span style={{ alignSelf: "center", fontSize: 12, fontWeight: 700, color: invitation.status === "ACCEPTED" ? "#047857" : "#92400E" }}>Status: {invitation.status}</span>}
                  {invitation?.status === "CLARIFICATION_REQUESTED" && <button type="button" onClick={respondToClarification} style={{ background: "#FFF7ED", color: "#9A3412", border: "1px solid #FED7AA", borderRadius: 8, padding: "11px 16px", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>Respond to Clarification</button>}
                </>
              ) : (
                <button onClick={() => onNavigate("challenges")} style={{ background: "#2563EB", color: "#fff", border: "none", borderRadius: 8, padding: "11px 20px", fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: "'Inter', sans-serif" }}>
                  Select a Challenge to Invite
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Right: Overall + Case studies */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {/* Overall score */}
          <div style={{ ...S.card, padding: 28, display: "flex", flexDirection: "column", alignItems: "center" }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: "#111827", marginBottom: 20 }}>Overall AI Score</div>
            <div style={{ position: "relative", width: 160, height: 160, marginBottom: 16 }}>
              <svg width="160" height="160" viewBox="0 0 160 160">
                {(() => { const circumference = 2 * Math.PI * 68; const percentage = Math.round(match?.ai_match_score || 0); return <>
                <circle cx="80" cy="80" r="68" fill="none" stroke="#E5E7EB" strokeWidth="12"/>
                <circle cx="80" cy="80" r="68" fill="none" stroke="#10B981" strokeWidth="12" strokeLinecap="round"
                  strokeDasharray={`${circumference} ${circumference}`}
                  strokeDashoffset={circumference * (1 - percentage / 100)}
                  transform="rotate(-90 80 80)"
                />
                </>; })()}
              </svg>
              <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
                <div style={{ fontSize: 40, fontWeight: 900, color: "#111827" }}>{match ? Math.round(match.ai_match_score) : "—"}</div>
                <div style={{ fontSize: 14, color: "#6B7280" }}>%</div>
              </div>
            </div>
            <div style={{ fontSize: 14, fontWeight: 700, color: match && match.ai_match_score >= 80 ? "#10B981" : "#F59E0B" }}>{match?.match_level || "Match score unavailable"}</div>
            <div style={{ fontSize: 12, color: "#6B7280", textAlign: "center", marginTop: 4 }}>{match ? "Score for the selected challenge" : "This startup is not matched to the selected challenge"}</div>
          </div>

          {/* Past performance */}
          <div style={{ ...S.card, padding: 20 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#111827", marginBottom: 14 }}>Past Deployments</div>
            <div style={{ fontSize: 13, color: "#374151", lineHeight: 1.7 }}>{startup.previous_deployments || "No previous deployments recorded."}</div>
          </div>

        </div>
      </div>
    </div>
  );
}

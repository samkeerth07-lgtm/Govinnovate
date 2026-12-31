import { useEffect, useState } from "react";
import { Screen } from "../App";
import BackButton from "../components/BackButton";
import { api, type PilotInvitation } from "../lib/api";

const card = { background: "#fff", border: "1px solid #E2E8F0", borderRadius: 16, padding: 24, boxShadow: "var(--gi-shadow-sm)" } as React.CSSProperties;

export default function PilotInvitations({ onNavigate }: { onNavigate: (screen: Screen) => void }) {
  const [invitations, setInvitations] = useState<PilotInvitation[]>([]);
  const [selected, setSelected] = useState<PilotInvitation | null>(null);
  const [error, setError] = useState("");

  async function refresh() {
    const entries = await api<PilotInvitation[]>("/api/pilot-invitations");
    setInvitations(entries);
    const requestedId = Number(localStorage.getItem("govinnovate.invitationId"));
    if (requestedId) setSelected(entries.find((item) => item.id === requestedId) || null);
    localStorage.removeItem("govinnovate.invitationId");
  }
  useEffect(() => { refresh().catch(() => setError("Unable to load pilot invitations.")); }, []);

  async function respond(action: "accept" | "decline" | "clarification") {
    if (!selected) return;
    const comment = action === "accept" ? "" : window.prompt(action === "clarification" ? "Question or comment" : "Optional reason", "") || "";
    if (action === "clarification" && !comment.trim()) return;
    try {
      const updated = await api<PilotInvitation>(`/api/pilot-invitations/${selected.id}/${action}`, { method: "POST", body: JSON.stringify({ comment }) });
      setSelected(updated);
      await refresh();
    } catch { setError("Unable to update this invitation."); }
  }

  return <div className="gi-page">
    <BackButton onNavigate={onNavigate} screen="dashboard" />
    <div style={{ marginBottom: 24 }}><div style={{ color: "#6B7280", fontSize: 13 }}>Pilot opportunities</div><h1 style={{ margin: "4px 0", color: "#111827", fontSize: 26 }}>Government Invitations</h1><p style={{ margin: 0, color: "#6B7280", fontSize: 14 }}>Review opportunities selected for your startup.</p></div>
    {error && <div style={{ ...card, color: "#B91C1C", marginBottom: 16 }}>{error}</div>}
    {!invitations.length && !error && <div style={{ ...card, color: "#6B7280" }}>No pilot invitations yet.</div>}
    <div style={{ display: "grid", gridTemplateColumns: selected ? "minmax(280px, 0.8fr) minmax(0, 1.2fr)" : "minmax(280px, 760px)", gap: 20 }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {invitations.map((item) => <button key={item.id} type="button" onClick={() => setSelected(item)} style={{ ...card, textAlign: "left", cursor: "pointer", borderColor: selected?.id === item.id ? "#5B4DFF" : "#E5E7EB" }}><div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}><strong style={{ color: "#111827" }}>{item.challenge.title}</strong><span style={{ color: item.status === "ACCEPTED" ? "#047857" : "#92400E", fontSize: 11, fontWeight: 800 }}>{item.status}</span></div><div style={{ marginTop: 6, color: "#6B7280", fontSize: 13 }}>{item.challenge.department} · {item.challenge.location}</div></button>)}
      </div>
      {selected && <article style={card}><div style={{ color: "#B45309", fontSize: 11, fontWeight: 800, letterSpacing: 0.6 }}>NEW GOVERNMENT OPPORTUNITY</div><h2 style={{ color: "#111827", margin: "8px 0" }}>{selected.challenge.title}</h2><div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, color: "#374151", fontSize: 13 }}><div><b>Department</b><br />{selected.challenge.department}</div><div><b>Location</b><br />{selected.challenge.location}</div><div><b>Duration</b><br />{selected.challenge.pilot_duration} days</div><div><b>Budget</b><br />₹{selected.challenge.budget.toLocaleString("en-IN")}</div></div><p style={{ color: "#374151", lineHeight: 1.6 }}>{selected.challenge.problem_description}</p><div style={{ padding: 14, background: "#F9FAFB", borderRadius: 8, color: "#374151", fontSize: 13 }}><b>Government message</b><br />{selected.message || "No additional message was provided."}</div>{selected.government_response && <div style={{ marginTop: 10, padding: 14, background: "#ECFDF5", borderRadius: 8, color: "#065F46", fontSize: 13 }}><b>Government clarification response</b><br />{selected.government_response}</div>}<div style={{ marginTop: 16, color: "#6B7280", fontSize: 12 }}>Invited {new Date(selected.created_at).toLocaleString()}</div>{selected.response_comment && <div style={{ marginTop: 8, color: "#374151", fontSize: 13 }}><b>Your response</b>: {selected.response_comment}</div>}{["INVITED", "CLARIFICATION_REQUESTED"].includes(selected.status) && <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 20 }}><button type="button" onClick={() => respond("accept")} style={{ background: "#047857", color: "#fff", border: 0, borderRadius: 8, padding: "10px 14px", fontWeight: 700 }}>Accept Pilot Invitation</button><button type="button" onClick={() => respond("decline")} style={{ background: "#F3F4F6", color: "#374151", border: 0, borderRadius: 8, padding: "10px 14px", fontWeight: 700 }}>Decline</button><button type="button" onClick={() => respond("clarification")} style={{ background: "#FFF7ED", color: "#9A3412", border: "1px solid #FED7AA", borderRadius: 8, padding: "10px 14px", fontWeight: 700 }}>Request Clarification</button></div>}</article>}
    </div>
  </div>;
}

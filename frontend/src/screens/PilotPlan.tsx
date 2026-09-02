import { useEffect, useState } from "react";
import { Screen } from "../App";
import BackButton from "../components/BackButton";
import { api, type Startup } from "../lib/api";

const S = {
  page: { padding: "32px 32px", minHeight: "100%" } as React.CSSProperties,
  card: { background: "#fff", borderRadius: 12, border: "1px solid #E5E7EB", boxShadow: "0 1px 4px rgba(0,0,0,0.05)" } as React.CSSProperties,
  th: { fontSize: 11, fontWeight: 700, color: "#6B7280", textTransform: "uppercase" as const, letterSpacing: 0.6, padding: "10px 14px", background: "#F9FAFB", textAlign: "left" as const },
  td: { fontSize: 13, color: "#374151", padding: "12px 14px", borderBottom: "1px solid #F3F4F6" },
};

interface Props { onNavigate: (s: Screen) => void; challengeId: number; startupId: string; onSelectPilot: (pilotId: number) => void; }

function formatKpiUnit(unit: string) {
  return ["percentage", "percent", "%"].includes(unit.trim().toLowerCase()) ? "%" : unit;
}

export default function PilotPlan({ onNavigate, challengeId, startupId, onSelectPilot }: Props) {
  const [startup, setStartup] = useState<Startup | null>(null);
  const [challenge, setChallenge] = useState<{ title: string; department: string; location: string; budget: number; pilot_duration: number; expected_outcome: string; kpis: { id: number; name: string; baseline: number | null; target: number | null; unit: string; direction: string }[] } | null>(null);
  const [launching, setLaunching] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    Promise.all([api<Startup>(`/api/startups/${startupId}`), api<typeof challenge>(`/api/challenges/${challengeId}`)]).then(([startupDetails, challengeDetails]) => { setStartup(startupDetails); setChallenge(challengeDetails); });
  }, [startupId, challengeId]);
  async function launchPilot() {
    setLaunching(true);
    try {
      const pilot = await api<{ id: number }>("/api/pilots", { method: "POST", body: JSON.stringify({ challenge_id: challengeId, startup_id: startup?.id, location: challenge?.location || "Demo location", budget: challenge?.budget || 1250000, duration: challenge?.pilot_duration || 90, start_date: new Date().toISOString().slice(0, 10) }) });
      onSelectPilot(pilot.id);
      onNavigate("pilot-dashboard");
    } catch { setError("Pilot could not be created. Please try again."); } finally { setLaunching(false); }
  }
  return (
    <div style={S.page}>
      <BackButton onNavigate={onNavigate} screen="startup-detail" />
      <div style={{ marginBottom: 24 }}>
        <div style={{ fontSize: 13, color: "#6B7280", marginBottom: 4 }}>Pilots → Pilot Plan</div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div>
            <h1 style={{ fontSize: 24, fontWeight: 700, color: "#111827", margin: 0 }}>Pilot Plan</h1>
            <p style={{ fontSize: 14, color: "#6B7280", margin: "4px 0 0" }}>{startup?.startup_name || "Loading startup..."} × {challenge?.department || "Loading challenge..."}, {challenge?.location || ""}</p>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <span style={{ fontSize: 12, background: "#EEF0FF", color: "#5B4DFF", padding: "6px 14px", borderRadius: 99, fontWeight: 700 }}>Draft</span>
          </div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 300px", gap: 24 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          {/* Pilot Overview Table */}
          <div style={{ ...S.card, overflow: "hidden" }}>
            <div style={{ padding: "20px 24px", borderBottom: "1px solid #E5E7EB" }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: "#111827" }}>Pilot Overview</div>
            </div>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr>
                  <th style={S.th}>Parameter</th>
                  <th style={S.th}>Details</th>
                  <th style={S.th}>Status</th>
                </tr>
              </thead>
              <tbody>
                {[
                  { param: "Startup Partner", detail: startup?.startup_name || "Loading...", status: "Confirmed", statusColor: "#10B981" },
                  { param: "Pilot Location", detail: challenge?.location || "Loading...", status: "Confirmed", statusColor: "#10B981" },
                  { param: "Duration", detail: challenge ? `${challenge.pilot_duration} days` : "Loading...", status: "Confirmed", statusColor: "#10B981" },
                  { param: "Technology Stack", detail: startup?.technologies || "Loading...", status: "From startup record", statusColor: "#10B981" },
                  { param: "Pilot Budget", detail: challenge ? `₹${(challenge.budget / 100000).toLocaleString("en-IN")}L` : "Loading...", status: "From challenge", statusColor: "#10B981" },
                ].map((row) => (
                  <tr key={row.param}>
                    <td style={{ ...S.td, fontWeight: 600, color: "#111827" }}>{row.param}</td>
                    <td style={S.td}>{row.detail}</td>
                    <td style={S.td}>
                      <span style={{ fontSize: 11, fontWeight: 700, color: row.statusColor, background: `${row.statusColor}15`, padding: "3px 10px", borderRadius: 99 }}>{row.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* KPI Targets */}
          <div style={{ ...S.card, padding: 24 }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: "#111827", marginBottom: 20 }}>KPI Targets</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              {(challenge?.kpis || []).map((k) => (
                <div key={k.id} style={{ padding: "14px 16px", border: "1px solid #E5E7EB", borderRadius: 10 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: "#111827", marginBottom: 6 }}>{k.name}</div>
                  <div style={{ fontSize: 11, color: "#6B7280", marginBottom: 2 }}>Baseline: {k.baseline === null || k.baseline === 0 ? "Not provided" : `${k.baseline}${formatKpiUnit(k.unit)}`}</div>
                  <div style={{ fontSize: 12, color: "#5B4DFF", fontWeight: 600, marginBottom: 4 }}>Target: {k.target ?? "—"}{formatKpiUnit(k.unit)}</div>
                  <span style={{ fontSize: 11, background: "#EEF0FF", color: "#5B4DFF", padding: "2px 8px", borderRadius: 99, fontWeight: 600 }}>{k.direction === "decrease" ? "Decrease" : "Increase"}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Milestones & Payments */}
          <div style={{ ...S.card, overflow: "hidden" }}>
            <div style={{ padding: "20px 24px", borderBottom: "1px solid #E5E7EB" }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: "#111827" }}>Milestones</div>
            </div>
            <div style={{ padding: "20px 24px", color: "#6B7280", fontSize: 13, lineHeight: 1.6 }}>Milestones and their dates are created and tracked when the pilot is launched.</div>

            <div style={{ padding: "16px 24px", display: "flex", gap: 12 }}>
              <button onClick={() => onNavigate("startup-detail")} style={{ background: "#F3F4F6", color: "#374151", border: "none", borderRadius: 8, padding: "11px 20px", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "'Inter', sans-serif" }}>← Back</button>
              <button onClick={launchPilot} disabled={launching || !startup} style={{ background: "#5B4DFF", color: "#fff", border: "none", borderRadius: 8, padding: "11px 28px", fontSize: 14, fontWeight: 700, cursor: launching ? "wait" : "pointer", fontFamily: "'Inter', sans-serif", display: "flex", alignItems: "center", gap: 8 }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><circle cx="12" cy="12" r="10"/><polyline points="10 8 16 12 10 16"/></svg>
                {launching ? "Launching..." : "Launch Pilot"}
              </button>
              {error && <span style={{ color: "#B91C1C", fontSize: 12, alignSelf: "center" }}>{error}</span>}
            </div>
          </div>
        </div>

        {/* Summary sidebar */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ ...S.card, padding: 20 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#111827", marginBottom: 16 }}>Pilot Summary</div>
            {[
              { label: "Total Budget", value: challenge ? `₹${(challenge.budget / 100000).toLocaleString("en-IN")}L` : "Loading...", highlight: true },
              { label: "Duration", value: challenge ? `${challenge.pilot_duration} days` : "Loading..." },
              { label: "Location", value: challenge?.location || "Loading..." },
              { label: "Department", value: challenge?.department || "Loading..." },
              { label: "KPIs", value: challenge ? String(challenge.kpis.length) : "Loading..." },
              { label: "Technologies", value: startup?.technologies || "Loading..." },
            ].map((item) => (
              <div key={item.label} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid #F9FAFB" }}>
                <span style={{ fontSize: 12, color: "#6B7280" }}>{item.label}</span>
                <span style={{ fontSize: 12, fontWeight: item.highlight ? 800 : 600, color: item.highlight ? "#5B4DFF" : "#374151" }}>{item.value}</span>
              </div>
            ))}
          </div>

          <div style={{ ...S.card, padding: 20, background: "#FFFBEB", borderColor: "#FDE68A" }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#92400E", marginBottom: 8 }}>{startup?.pilot_ready ? "Pilot readiness" : "Pilot preparation"}</div>
            <div style={{ fontSize: 12, color: "#92400E", lineHeight: 1.6 }}>
              {startup?.pilot_ready ? "The selected startup is marked pilot-ready. Operational milestones become available after launch." : "The selected startup is not marked pilot-ready. Confirm preparation before launch. Operational milestones become available after launch."}
            </div>
          </div>

          <div style={{ ...S.card, padding: 20 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#111827", marginBottom: 12 }}>Evaluation Criteria</div>
            <div style={{ fontSize: 12, color: "#374151", lineHeight: 1.7 }}>
              Pilot evaluation becomes available after {challenge?.pilot_duration || "the configured"} days and uses the {challenge?.kpis.length || 0} KPI target{challenge?.kpis.length === 1 ? "" : "s"}, milestone completion, data quality, and operational issues.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

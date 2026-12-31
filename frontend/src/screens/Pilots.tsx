import { useEffect, useState } from "react";
import type { NavigateOptions, Screen } from "../App";
import BackButton from "../components/BackButton";
import { api } from "../lib/api";

const S = {
  page: { padding: "28px 36px 48px", maxWidth: 1380, margin: "0 auto", minHeight: "100%" } as React.CSSProperties,
  card: { background: "#fff", borderRadius: 8, border: "1px solid var(--gi-border)", boxShadow: "var(--gi-shadow-sm)" } as React.CSSProperties,
  button: (background: string, color: string) => ({ background: background === "#2563EB" ? "#2563EB" : background, color, border: background === "#F3F4F6" ? "1px solid var(--gi-border-strong)" : "none", borderRadius: 6, padding: "8px 14px", fontSize: 12.5, fontWeight: 500, cursor: "pointer" } as React.CSSProperties),
};

type Pilot = { id: number; challenge_id: number; startup_id: number; challenge_title: string; startup_name: string; location: string; start_date: string; end_date: string; days_remaining: number; status: string; current_stage: string; kpi_health: string; issues_flagged: number; progress_percentage: number; evaluation_available: boolean };
type PilotPlan = { pilot: { current_day: number; days_remaining: number; progress_percentage: number; milestones_completed: number; total_milestones: number; issues_flagged: number }; challenge: { title: string; department: string; location: string }; startup: { startup_name: string } };
type PilotRow = Pilot & { plan?: PilotPlan };

interface Props { onNavigate: (screen: Screen, options?: NavigateOptions) => void; onSelectPilot: (pilotId: number) => void; }

export default function Pilots({ onNavigate, onSelectPilot }: Props) {
  const [pilots, setPilots] = useState<PilotRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api<Pilot[]>("/api/pilots")
      .then(async (pilotList) => {
        const rows = await Promise.all(pilotList.map(async (pilot) => ({ ...pilot, plan: await api<PilotPlan>(`/api/pilots/${pilot.id}/plan`) })));
        setPilots(rows);
      })
      .catch(() => setError("Unable to load pilots."))
      .finally(() => setLoading(false));
  }, []);

  function openPilot(pilotId: number, screen: Screen = "pilot-dashboard") {
    onSelectPilot(pilotId);
    onNavigate(screen, { pilotId });
  }

  return (
    <div style={S.page}>
      <BackButton onNavigate={onNavigate} screen="dashboard" />
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 20, marginBottom: 28, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: 13, color: "#6B7280", marginBottom: 4 }}>Pilots</div>
          <h1 style={{ fontSize: 26, fontWeight: 800, color: "#111827", margin: 0 }}>Pilot Analysis</h1>
          <p style={{ fontSize: 14, color: "#6B7280", margin: "6px 0 0" }}>Review every active and completed pilot from one place.</p>
        </div>
        <div style={{ ...S.card, padding: "10px 16px", color: "#374151", fontSize: 13, fontWeight: 700 }}>{pilots.length} pilot{pilots.length === 1 ? "" : "s"}</div>
      </div>

      {loading && <div style={{ ...S.card, padding: 32, color: "#6B7280" }}>Loading pilot analysis...</div>}
      {!loading && error && <div style={{ ...S.card, padding: 32, color: "#B91C1C" }}>{error}</div>}
      {!loading && !error && pilots.length === 0 && <div style={{ ...S.card, padding: 48, textAlign: "center", color: "#6B7280" }}>No pilots have been launched yet.</div>}

      {!loading && !error && pilots.length > 0 && <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16 }}>
        {pilots.map((pilot) => {
          const plan = pilot.plan;
          const details = plan?.pilot;
          return (
            <article key={pilot.id} className="gi-card-hover" style={{ ...S.card, padding: 22, display: "flex", flexDirection: "column", gap: 18 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start" }}>
                <div>
                  <div style={{ fontSize: 17, fontWeight: 800, color: "#111827" }}>{pilot.startup_name || plan?.startup.startup_name || "Loading startup..."}</div>
                  <div style={{ fontSize: 13, color: "#6B7280", marginTop: 4 }}>{pilot.challenge_title || plan?.challenge.title || "Loading challenge..."}</div>
                </div>
                <span style={{ flexShrink: 0, fontSize: 11, fontWeight: 800, color: pilot.status === "COMPLETED" ? "#047857" : "#2563EB", background: pilot.status === "COMPLETED" ? "#ECFDF5" : "#EFF6FF", padding: "5px 9px", borderRadius: 99 }}>{pilot.status}</span>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, fontSize: 12 }}>
                <div style={{ padding: 10, background: "#F9FAFB", borderRadius: 8 }}><div style={{ color: "#9CA3AF" }}>Location</div><strong style={{ color: "#374151" }}>{pilot.location || plan?.challenge.location || "—"}</strong></div>
                <div style={{ padding: 10, background: "#F9FAFB", borderRadius: 8 }}><div style={{ color: "#9CA3AF" }}>Days remaining</div><strong style={{ color: pilot.days_remaining <= 14 && pilot.status === "ACTIVE" ? "#B45309" : "#374151" }}>{pilot.days_remaining}</strong></div>
                <div style={{ padding: 10, background: "#F9FAFB", borderRadius: 8 }}><div style={{ color: "#9CA3AF" }}>Milestones</div><strong style={{ color: "#374151" }}>{details?.milestones_completed ?? 0}/{details?.total_milestones ?? 0}</strong></div>
                <div style={{ padding: 10, background: "#F9FAFB", borderRadius: 8 }}><div style={{ color: "#9CA3AF" }}>KPI health</div><strong style={{ color: pilot.kpi_health === "ON_TRACK" ? "#047857" : "#B45309" }}>{pilot.kpi_health.replaceAll("_", " ")}</strong></div>
              </div>

              <div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "#6B7280", marginBottom: 7 }}><span>{pilot.current_stage}</span><strong style={{ color: "#2563EB" }}>{Math.round(pilot.progress_percentage)}%</strong></div>
                <div style={{ height: 8, background: "#E5E7EB", borderRadius: 99, overflow: "hidden" }}><div style={{ width: `${Math.min(100, pilot.progress_percentage)}%`, height: "100%", background: "#2563EB", borderRadius: 99 }} /></div>
              </div>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: "auto" }}>
                <button onClick={() => openPilot(pilot.id)} style={S.button("#2563EB", "#fff")}>View Pilot Dashboard</button>
                {pilot.evaluation_available && <button onClick={() => openPilot(pilot.id, "evaluation-scale")} style={S.button("#F3F4F6", "#374151")}>View Evaluation</button>}
              </div>
            </article>
          );
        })}
      </div>}
    </div>
  );
}

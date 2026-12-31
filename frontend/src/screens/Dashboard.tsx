import { useEffect, useState } from "react";
import type { NavigateOptions, Screen } from "../App";
import { api } from "../lib/api";

interface Props {
  onNavigate: (s: Screen, options?: NavigateOptions) => void;
  onSelectChallenge: (challengeId: number) => void;
  onSelectPilot?: (pilotId: number) => void;
  userName?: string;
}

type Challenge = {
  id: number;
  title: string;
  department: string;
  location: string;
  status: string;
  budget: number;
  pilot_duration: number;
  created_at: string;
  problem_description?: string;
};

type Pilot = {
  id: number;
  challenge_id: number;
  startup_id: number;
  start_date: string;
  end_date: string;
  status: string;
  progress_percentage: number;
  current_day: number;
};

type DashboardStats = {
  active_challenges: number;
  startups_in_database: number;
  active_pilots: number;
  successful_pilots: number;
};

type DashboardActivity = {
  id: number;
  event_type: string;
  message: string;
  challenge_id: number | null;
  pilot_id: number | null;
  created_at: string;
};

function statusTagStyle(status: string): React.CSSProperties {
  if (status === "PILOT_ACTIVE") return { background: "#FFFBEB", color: "#92400E", borderColor: "#FDE68A" };
  if (status === "COMPLETED") return { background: "#F0FDF4", color: "#166534", borderColor: "#BBF7D0" };
  if (status === "PUBLISHED") return { background: "#EBF3F5", color: "#0F4C5C", borderColor: "#C5DDE2" };
  return { background: "#F2F2EE", color: "#52524E", borderColor: "#E4E4E0" };
}

export default function Dashboard({ onNavigate, onSelectChallenge, onSelectPilot, userName = "Officer" }: Props) {
  const [stats, setStats] = useState<DashboardStats>({
    active_challenges: 0,
    startups_in_database: 0,
    active_pilots: 0,
    successful_pilots: 0,
  });
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [pilots, setPilots] = useState<Pilot[]>([]);
  const [activities, setActivities] = useState<DashboardActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadDashboard = async () => {
      try {
        setLoading(true);
        setError(null);
        const [dashboardStats, challengeList, pilotList, activityList] = await Promise.all([
          api<DashboardStats>("/api/dashboard"),
          api<Challenge[]>("/api/challenges"),
          api<Pilot[]>("/api/pilots"),
          api<DashboardActivity[]>("/api/dashboard/activities").catch(() => [] as DashboardActivity[]),
        ]);
        setStats(dashboardStats);
        setChallenges(challengeList);
        setPilots(pilotList);
        setActivities(activityList);
      } catch (err) {
        setError("Failed to load dashboard data. Please try again.");
        console.error(err);
      } finally {
        setLoading(false);
      }
    };

    loadDashboard();
    const interval = window.setInterval(loadDashboard, 30000);
    window.addEventListener("focus", loadDashboard);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", loadDashboard);
    };
  }, []);

  const activeChallenges = challenges.filter(c => ["PUBLISHED", "PILOT_ACTIVE"].includes(c.status));
  const latestChallenges = activeChallenges.slice(0, 5);

  const formatBudget = (budget: number) => `₹${(budget / 100000).toLocaleString("en-IN")}L`;
  const formatDuration = (days: number) => `${Math.round(days / 30)} mo`;

  const pilotStatusCounts = [
    { key: "ACTIVE", label: "Active", count: pilots.filter(p => p.status === "ACTIVE").length, color: "#D97706" },
    { key: "COMPLETED", label: "Completed", count: pilots.filter(p => p.status === "COMPLETED").length, color: "#15803D" },
    { key: "STOPPED", label: "Stopped", count: pilots.filter(p => p.status === "STOPPED").length, color: "#B91C1C" },
  ];
  const totalPilots = pilotStatusCounts.reduce((acc, item) => acc + item.count, 0);

  if (error) {
    return (
      <div className="gi-page" style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div className="gi-panel" style={{ textAlign: "center", padding: 32, maxWidth: 420 }}>
          <p style={{ fontSize: 14, color: "#52524E", marginBottom: 16 }}>{error}</p>
          <button onClick={() => window.location.reload()} className="gi-btn-primary">
            Retry
          </button>
        </div>
      </div>
    );
  }

  const metrics = [
    {
      label: "Active challenges",
      meta: "Published & running",
      value: stats.active_challenges,
      onActivate: () => onNavigate("challenges", { challengeFilter: "PUBLISHED" }),
    },
    {
      label: "Verified startups",
      meta: "In vendor directory",
      value: stats.startups_in_database,
      onActivate: () => onNavigate("startup-discovery", { directoryMode: true }),
    },
    {
      label: "Active pilots",
      meta: "In field execution",
      value: stats.active_pilots,
      onActivate: () => onNavigate("pilots"),
    },
    {
      label: "Scaled pilots",
      meta: "Approved for scale-up",
      value: stats.successful_pilots,
      onActivate: () => onNavigate("reports"),
    },
  ];

  return (
    <div className="gi-page">
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 16, flexWrap: "wrap", paddingBottom: 20, borderBottom: "1px solid var(--gi-border)", marginBottom: 24 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 600, color: "#141413", margin: 0 }}>
            Overview
          </h1>
          <p style={{ fontSize: 13.5, color: "#52524E", margin: "4px 0 0" }}>
            Signed in as {userName}. Monitor active challenges, pilot telemetry, and procurement reviews.
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button onClick={() => onNavigate("startup-discovery", { directoryMode: true })} className="gi-btn-secondary">
            Startup Directory
          </button>
          <button onClick={() => onNavigate("reports")} className="gi-btn-secondary">
            Evaluation Reports
          </button>
          <button onClick={() => onNavigate("create-challenge")} className="gi-btn-primary">
            + New Challenge
          </button>
        </div>
      </div>

      {/* Unified Hairline KPI Strip */}
      <div className="gi-panel gi-kpi-strip" style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", marginBottom: 24, overflow: "hidden" }}>
        {metrics.map((metric, idx) => (
          <button
            key={metric.label}
            type="button"
            onClick={metric.onActivate}
            className="gi-kpi-cell"
            style={{
              textAlign: "left",
              padding: "18px 20px",
              background: "#FFFFFF",
              border: 0,
              borderRight: idx < metrics.length - 1 ? "1px solid var(--gi-border)" : "none",
              cursor: "pointer",
              transition: "background-color 0.14s ease",
            }}
            onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "#FAFAF8"; }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "#FFFFFF"; }}
          >
            <div style={{ fontSize: 12, fontWeight: 500, color: "#52524E", marginBottom: 8 }}>
              {metric.label}
            </div>
            <div className="gi-mono" style={{ fontSize: 28, fontWeight: 600, color: "#141413", lineHeight: 1.1, marginBottom: 6 }}>
              {loading ? "—" : metric.value}
            </div>
            <div style={{ fontSize: 11.5, color: "#787873", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span>{metric.meta}</span>
              <span style={{ color: "#0F4C5C", fontWeight: 600 }}>→</span>
            </div>
          </button>
        ))}
      </div>

      {/* Asymmetrical Main Ledger */}
      <div className="gi-dashboard-grid" style={{ display: "grid", gridTemplateColumns: "1.7fr 1fr", gap: 20, marginBottom: 24, alignItems: "start" }}>
        {/* Active Challenges Table/Ledger */}
        <section className="gi-panel" style={{ overflow: "hidden" }}>
          <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--gi-border)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <h2 style={{ fontSize: 14.5, fontWeight: 600, color: "#141413", margin: 0 }}>Active Challenges</h2>
              <p style={{ fontSize: 12, color: "#787873", margin: "2px 0 0" }}>Published and pilot-active public initiatives</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("challenges")}
              style={{ fontSize: 12.5, color: "#0F4C5C", background: "none", border: "none", cursor: "pointer", fontWeight: 600, padding: 0 }}
            >
              All challenges →
            </button>
          </div>

          {latestChallenges.length === 0 ? (
            <div style={{ padding: "36px 20px", color: "#787873", fontSize: 13, textAlign: "center" }}>
              No active challenges yet. Create a challenge to begin startup matching.
            </div>
          ) : (
            <div>
              {latestChallenges.map((challenge, idx) => {
                const pilotForChallenge = pilots.find(p => p.challenge_id === challenge.id);
                const totalDays = pilotForChallenge
                  ? Math.max(1, Math.round((new Date(pilotForChallenge.end_date).getTime() - new Date(pilotForChallenge.start_date).getTime()) / 86400000))
                  : 0;
                return (
                  <div
                    key={challenge.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      onSelectChallenge(challenge.id);
                      onNavigate("challenge-output", { challengeId: challenge.id });
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onSelectChallenge(challenge.id);
                        onNavigate("challenge-output", { challengeId: challenge.id });
                      }
                    }}
                    style={{
                      padding: "14px 20px",
                      borderBottom: idx < latestChallenges.length - 1 ? "1px solid #EFEFEA" : "none",
                      cursor: "pointer",
                      transition: "background-color 0.12s ease",
                    }}
                    onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "#FAFAF8"; }}
                    onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "#FFFFFF"; }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: 14, fontWeight: 600, color: "#141413", marginBottom: 3 }}>
                          {challenge.title}
                        </div>
                        <div style={{ fontSize: 12.5, color: "#52524E" }}>
                          {challenge.department} · {challenge.location}
                        </div>
                      </div>
                      <span className="gi-tag" style={statusTagStyle(challenge.status)}>
                        {challenge.status.replace(/_/g, " ")}
                      </span>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, marginTop: 10, flexWrap: "wrap" }}>
                      <div className="gi-mono" style={{ fontSize: 12, color: "#52524E", display: "flex", gap: 14 }}>
                        <span>{formatBudget(challenge.budget)}</span>
                        <span>{formatDuration(challenge.pilot_duration)}</span>
                      </div>

                      {pilotForChallenge?.status === "ACTIVE" ? (
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          <span className="gi-mono" style={{ fontSize: 11.5, color: "#52524E" }}>
                            Day {pilotForChallenge.current_day}/{totalDays}
                          </span>
                          <div style={{ width: 80, height: 5, backgroundColor: "#E4E4E0", borderRadius: 2, overflow: "hidden" }}>
                            <div style={{ height: "100%", backgroundColor: "#0F4C5C", width: `${pilotForChallenge.progress_percentage}%` }} />
                          </div>
                        </div>
                      ) : pilotForChallenge?.status === "COMPLETED" ? (
                        <span style={{ fontSize: 12, fontWeight: 500, color: "#166534" }}>Pilot completed</span>
                      ) : (
                        <span style={{ fontSize: 12, color: "#787873" }}>Awaiting pilot launch</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right Column: Pilot Status + Audit Feed */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <section className="gi-panel" style={{ padding: 20 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <h2 style={{ fontSize: 14.5, fontWeight: 600, color: "#141413", margin: 0 }}>Pilot Portfolio</h2>
              <button
                type="button"
                onClick={() => onNavigate("pilots")}
                style={{ fontSize: 12, color: "#0F4C5C", background: "none", border: "none", cursor: "pointer", fontWeight: 600, padding: 0 }}
              >
                View pilots →
              </button>
            </div>

            {totalPilots === 0 ? (
              <div style={{ fontSize: 13, color: "#787873" }}>No pilots recorded yet.</div>
            ) : (
              <>
                <div style={{ display: "flex", height: 8, borderRadius: 3, overflow: "hidden", background: "#EFEFEA", marginBottom: 14 }}>
                  {pilotStatusCounts.map((item) => item.count > 0 ? (
                    <div
                      key={item.key}
                      title={`${item.label}: ${item.count}`}
                      style={{ width: `${(item.count / totalPilots) * 100}%`, background: item.color }}
                    />
                  ) : null)}
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  {pilotStatusCounts.map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => onNavigate(item.key === "COMPLETED" ? "reports" : "pilots")}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        padding: "7px 8px",
                        border: 0,
                        borderRadius: 5,
                        background: "transparent",
                        cursor: "pointer",
                        fontSize: 13,
                      }}
                      onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "#F2F2EE"; }}
                      onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "transparent"; }}
                    >
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 8, color: "#141413" }}>
                        <span style={{ width: 8, height: 8, borderRadius: 2, background: item.color }} />
                        {item.label}
                      </span>
                      <span className="gi-mono" style={{ fontWeight: 600, color: "#141413" }}>{item.count}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </section>

          <section className="gi-panel" style={{ padding: 20 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <h2 style={{ fontSize: 14.5, fontWeight: 600, color: "#141413", margin: 0 }}>Recent Activity</h2>
              <button
                type="button"
                onClick={() => onNavigate("settings")}
                style={{ fontSize: 12, color: "#0F4C5C", background: "none", border: "none", cursor: "pointer", fontWeight: 600, padding: 0 }}
              >
                Audit log →
              </button>
            </div>
            {activities.length === 0 ? (
              <div style={{ color: "#787873", fontSize: 13 }}>No recent activity recorded.</div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column" }}>
                {activities.slice(0, 5).map((activity, idx) => (
                  <button
                    key={activity.id}
                    type="button"
                    onClick={() => {
                      if (activity.pilot_id) {
                        onSelectPilot?.(activity.pilot_id);
                        onNavigate("pilot-dashboard", { pilotId: activity.pilot_id });
                      } else if (activity.challenge_id) {
                        onSelectChallenge(activity.challenge_id);
                        onNavigate("challenge-output", { challengeId: activity.challenge_id });
                      }
                    }}
                    style={{
                      width: "100%",
                      textAlign: "left",
                      padding: "9px 4px",
                      border: 0,
                      borderBottom: idx < Math.min(activities.length, 5) - 1 ? "1px solid #EFEFEA" : "none",
                      background: "transparent",
                      cursor: activity.pilot_id || activity.challenge_id ? "pointer" : "default",
                    }}
                  >
                    <div style={{ fontSize: 12.5, fontWeight: 500, color: "#141413" }}>{activity.message}</div>
                    <div className="gi-mono" style={{ fontSize: 11, color: "#787873", marginTop: 2 }}>
                      {new Date(activity.created_at).toLocaleString("en-IN")}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Footer */}
      <div style={{ paddingTop: 16, borderTop: "1px solid var(--gi-border)", color: "#787873", fontSize: 12, display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
        <span>GOVINNOVATE • Public-Sector Innovation & Pilot Operations</span>
        <span>Decision support only; government officials retain final procurement authority.</span>
      </div>
    </div>
  );
}

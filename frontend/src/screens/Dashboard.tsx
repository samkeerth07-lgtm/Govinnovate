import { useEffect, useState } from "react";
import { Screen } from "../App";
import { api } from "../lib/api";
import { getChallengeIcon, getActivityIcon, formatRelativeTime } from "../lib/iconMapping";

const S = {
  page: { padding: "32px 40px", minHeight: "100vh", backgroundColor: "#FAFBFC" } as React.CSSProperties,
  card: {
    background: "#fff",
    borderRadius: 12,
    border: "1px solid #E5E7EB",
    boxShadow: "0 1px 4px rgba(0,0,0,0.05)",
  } as React.CSSProperties,
  btn: (bg: string, color: string) =>
    ({
      background: bg,
      color,
      border: "none",
      borderRadius: 8,
      padding: "10px 16px",
      fontSize: 13,
      fontWeight: 600,
      cursor: "pointer",
      fontFamily: "'Inter', sans-serif",
      transition: "all 0.2s ease",
    } as React.CSSProperties),
};

interface Props {
  onNavigate: (s: Screen) => void;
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

type Activity = {
  id: number;
  event_type: string;
  message: string;
  challenge_id?: number;
  pilot_id?: number;
  created_at: string;
};

// Simple Donut Chart Component
function DonutChart({ data }: { data: Record<string, number> }) {
  const total = Object.values(data).reduce((a, b) => a + b, 0);
  if (total === 0) return <div style={{ color: "#9CA3AF", fontSize: 14 }}>No pilots available</div>;

  const colors: Record<string, string> = {
    ACTIVE: "#F59E0B",
    COMPLETED: "#10B981",
    STOPPED: "#EF4444",
  };

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
      <svg width="120" height="120" viewBox="0 0 120 120">
        {(() => {
          let currentAngle = -90;
          return Object.entries(data).map(([status, count]) => {
            const percentage = count / total;
            const sliceAngle = 360 * percentage;
            const startAngle = currentAngle;
            const endAngle = currentAngle + sliceAngle;
            const startRad = (startAngle * Math.PI) / 180;
            const endRad = (endAngle * Math.PI) / 180;

            const x1 = 60 + 40 * Math.cos(startRad);
            const y1 = 60 + 40 * Math.sin(startRad);
            const x2 = 60 + 40 * Math.cos(endRad);
            const y2 = 60 + 40 * Math.sin(endRad);
            const largeArc = sliceAngle > 180 ? 1 : 0;

            const path = `M 60 60 L ${x1} ${y1} A 40 40 0 ${largeArc} 1 ${x2} ${y2} Z`;
            currentAngle = endAngle;

            return (
              <path key={status} d={path} fill={colors[status] || "#CCCCCC"} />
            );
          });
        })()}
      </svg>

      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {Object.entries(data).map(([status, count]) => (
          <div key={status} style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div
              style={{
                width: 12,
                height: 12,
                borderRadius: 2,
                backgroundColor: colors[status] || "#CCCCCC",
              }}
            />
            <span style={{ fontSize: 13, color: "#374151", fontWeight: 500 }}>
              {status}: {count}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// Horizontal Bar Chart Component
function BarChart({ data }: { data: Array<{ label: string; value: number }> }) {
  if (data.length === 0) return <div style={{ color: "#9CA3AF", fontSize: 14 }}>No data available</div>;

  const maxValue = Math.max(...data.map(d => d.value));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {data.map((item, idx) => (
        <div key={idx}>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 500, color: "#374151" }}>{item.label}</span>
            <span style={{ fontSize: 12, fontWeight: 600, color: "#111827" }}>{item.value}</span>
          </div>
          <div style={{ width: "100%", height: 24, backgroundColor: "#F3F4F6", borderRadius: 4, overflow: "hidden" }}>
            <div
              style={{
                height: "100%",
                backgroundColor: "#5B4DFF",
                width: `${(item.value / maxValue) * 100}%`,
                transition: "width 0.3s ease",
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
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
  const [activities, setActivities] = useState<Activity[]>([]);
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
          api<Activity[]>("/api/dashboard/activities"),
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
    const interval = window.setInterval(loadDashboard, 30000); // Refresh every 30 seconds
    window.addEventListener("focus", loadDashboard);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", loadDashboard);
    };
  }, []);

  const activeChallenges = challenges.filter(c => ["PUBLISHED", "PILOT_ACTIVE"].includes(c.status));
  const latestChallenges = activeChallenges.slice(0, 3); // Only show 3 latest

  const formatBudget = (budget: number) => `₹${(budget / 100000).toLocaleString("en-IN")}L`;
  const formatDuration = (days: number) => `${Math.round(days / 30)} Months`;

  // Aggregate pilot statuses
  const pilotStatusCounts: Record<string, number> = {
    ACTIVE: pilots.filter(p => p.status === "ACTIVE").length,
    COMPLETED: pilots.filter(p => p.status === "COMPLETED").length,
    STOPPED: pilots.filter(p => p.status === "STOPPED").length,
  };

  // Aggregate challenges by department
  const challengesByDept: Record<string, number> = {};
  activeChallenges.forEach(c => {
    const departmentName = c.department.trim();
    const department = /^department of public works$/i.test(departmentName) || /^public works$/i.test(departmentName)
      ? "Public Works"
      : departmentName || "Unassigned";
    challengesByDept[department] = (challengesByDept[department] || 0) + 1;
  });

  const departmentData = Object.entries(challengesByDept)
    .map(([dept, count]) => ({ label: dept, value: count }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 5);

  const activityFeed = activities.slice(0, 5);

  if (error) {
    return (
      <div style={{ ...S.page, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ textAlign: "center", color: "#6B7280" }}>
          <p style={{ fontSize: 16, marginBottom: 8 }}>{error}</p>
          <button onClick={() => window.location.reload()} style={{ ...S.btn("#5B4DFF", "#fff") }}>
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={S.page}>
      {/* Header */}
      <div style={{ marginBottom: 32 }}>
        <h1 style={{ fontSize: 28, fontWeight: 700, color: "#111827", margin: 0, marginBottom: 4 }}>
          Welcome back, {userName} 👋
        </h1>
        <p style={{ fontSize: 14, color: "#6B7280", margin: 0 }}>
          Here's what's happening with your government innovation initiatives today
        </p>
      </div>

      {/* KPI Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 16, marginBottom: 32 }}>
        {[
          { label: "Active Challenges", subtitle: "Published Challenges", value: stats.active_challenges, color: "#5B4DFF", bg: "#EEF0FF" },
          { label: "Startups in Database", subtitle: "Verified Startups", value: stats.startups_in_database, color: "#10B981", bg: "#ECFDF5" },
          { label: "Active Pilots", subtitle: "Ongoing Pilots", value: stats.active_pilots, color: "#F59E0B", bg: "#FFFBEB" },
          { label: "Successful Pilots", subtitle: "Completed Successfully", value: stats.successful_pilots, color: "#8B5CF6", bg: "#F5F3FF" },
        ].map(stat => (
          <div
            key={stat.label}
            role={stat.label === "Active Pilots" ? "button" : undefined}
            tabIndex={stat.label === "Active Pilots" ? 0 : undefined}
            onClick={stat.label === "Active Pilots" ? () => onNavigate("pilots") : undefined}
            style={{ ...S.card, padding: 20, minHeight: 140, cursor: stat.label === "Active Pilots" ? "pointer" : "default" }}
          >
            <div
              style={{
                fontSize: 13,
                fontWeight: 500,
                color: "#6B7280",
                marginBottom: 12,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <span>{stat.label}</span>
              <div
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 8,
                  backgroundColor: stat.bg,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 16,
                }}
              >
                {stat.label.includes("Challenge") && "📋"}
                {stat.label.includes("Startup") && "🚀"}
                {stat.label.includes("Active Pilot") && "▶"}
                {stat.label.includes("Successful") && "🏆"}
              </div>
            </div>
            <div style={{ fontSize: 32, fontWeight: 700, color: "#111827", marginBottom: 4, lineHeight: 1 }}>
              {loading ? "—" : stat.value}
            </div>
            <div style={{ fontSize: 12, color: "#9CA3AF", fontWeight: 500 }}>{stat.subtitle}</div>
          </div>
        ))}
      </div>

      {/* Main Content Grid */}
      <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 24, marginBottom: 24 }}>
        {/* Latest Active Challenges */}
        <div style={{ ...S.card, padding: 24 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
            <h2 style={{ fontSize: 16, fontWeight: 700, color: "#111827", margin: 0 }}>Latest Active Challenges</h2>
            <button
              onClick={() => onNavigate("challenges")}
              style={{
                fontSize: 13,
                color: "#5B4DFF",
                background: "none",
                border: "none",
                cursor: "pointer",
                fontWeight: 600,
                padding: 0,
              }}
            >
              View All Challenges →
            </button>
          </div>

          {latestChallenges.length === 0 ? (
            <div style={{ padding: "24px 0", color: "#9CA3AF", fontSize: 13, textAlign: "center" }}>
              No active challenges yet
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {latestChallenges.map(challenge => {
                const pilotForChallenge = pilots.find(p => p.challenge_id === challenge.id);
                return (
                  <div
                    key={challenge.id}
                    style={{
                      border: "1px solid #E5E7EB",
                      borderRadius: 10,
                      padding: 16,
                      cursor: "pointer",
                      transition: "all 0.2s ease",
                    }}
                    onClick={() => {
                      onSelectChallenge(challenge.id);
                      onNavigate("challenge-output");
                    }}
                    onMouseEnter={e => ((e.currentTarget as HTMLElement).style.backgroundColor = "#F9FAFB")}
                    onMouseLeave={e => ((e.currentTarget as HTMLElement).style.backgroundColor = "#fff")}
                  >
                    <div style={{ display: "flex", gap: 12, marginBottom: 12 }}>
                      <div
                        style={{
                          width: 40,
                          height: 40,
                          borderRadius: 8,
                          backgroundColor: "#EEF0FF",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: 20,
                          flexShrink: 0,
                        }}
                      >
                        {getChallengeIcon(challenge)}
                      </div>
                      <div style={{ flex: 1 }}>
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "flex-start",
                            marginBottom: 4,
                          }}
                        >
                          <div style={{ fontSize: 14, fontWeight: 600, color: "#111827", flex: 1 }}>{challenge.title}</div>
                          <span
                            style={{
                              fontSize: 11,
                              fontWeight: 700,
                              padding: "4px 10px",
                              borderRadius: 99,
                              backgroundColor: "#EEF0FF",
                              color: "#5B4DFF",
                              whiteSpace: "nowrap",
                              marginLeft: 8,
                            }}
                          >
                            {challenge.status.replace(/_/g, " ")}
                          </span>
                        </div>
                        <div style={{ fontSize: 12, color: "#6B7280", marginBottom: 8 }}>
                          {challenge.department} • {challenge.location}
                        </div>
                        <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
                          <span
                            style={{
                              fontSize: 11,
                              background: "#ECFDF5",
                              color: "#10B981",
                              padding: "4px 10px",
                              borderRadius: 99,
                              fontWeight: 600,
                            }}
                          >
                            {formatBudget(challenge.budget)}
                          </span>
                          <span
                            style={{
                              fontSize: 11,
                              background: "#F3F4F6",
                              color: "#374151",
                              padding: "4px 10px",
                              borderRadius: 99,
                              fontWeight: 500,
                            }}
                          >
                            {formatDuration(challenge.pilot_duration)}
                          </span>
                        </div>

                        {/* Pilot Progress */}
                        {pilotForChallenge?.status === "ACTIVE" ? (
                          <div
                            style={{
                              backgroundColor: "#F9FAFB",
                              borderRadius: 6,
                              padding: 8,
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                            }}
                          >
                            <span style={{ fontSize: 12, fontWeight: 600, color: "#111827 " }}>PILOT RUNNING</span>
                              <span style={{ fontSize: 12, color: "#6B7280" }}>
                              Day {pilotForChallenge.current_day} / {Math.max(1, Math.round((new Date(pilotForChallenge.end_date).getTime() - new Date(pilotForChallenge.start_date).getTime()) / 86400000))}
                            </span>
                            <div style={{ width: 60, height: 6, backgroundColor: "#E5E7EB", borderRadius: 3, overflow: "hidden" }}>
                              <div
                                style={{
                                  height: "100%",
                                  backgroundColor: "#F59E0B",
                                  width: `${pilotForChallenge.progress_percentage}%`,
                                }}
                              />
                            </div>
                          </div>
                        ) : pilotForChallenge?.status === "COMPLETED" ? (
                          <div
                            style={{
                              backgroundColor: "#F9FAFB",
                              borderRadius: 6,
                              padding: 8,
                              fontSize: 12,
                              fontWeight: 600,
                              color: "#6B7280",
                            }}
                          >
                            Completed
                          </div>
                        ) : (
                          <div
                            style={{
                              backgroundColor: "#F9FAFB",
                              borderRadius: 6,
                              padding: 8,
                              fontSize: 12,
                              fontWeight: 600,
                              color: "#6B7280",
                            }}
                          >
                            No pilot launched
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent Activity */}
        <div style={{ ...S.card, padding: 20, display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
            <h2 style={{ fontSize: 16, fontWeight: 700, color: "#111827", margin: 0 }}>Recent Activity</h2>
            <button
              onClick={() => onNavigate("challenges")}
              style={{
                fontSize: 13,
                color: "#5B4DFF",
                background: "none",
                border: "none",
                cursor: "pointer",
                fontWeight: 600,
                padding: 0,
              }}
            >
              View All →
            </button>
          </div>

          {activityFeed.length === 0 ? (
            <div style={{ color: "#9CA3AF", fontSize: 13, textAlign: "center", padding: "16px 0" }}>
              No recent activity
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 12, flex: 1 }}>
              {activityFeed.map(activity => {
                const iconConfig = getActivityIcon(activity);
                return (
                  <div key={activity.id} style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
                    <div
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 6,
                        backgroundColor: iconConfig.bgColor,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 16,
                        flexShrink: 0,
                      }}
                    >
                      {iconConfig.icon}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 12, fontWeight: 500, color: "#374151", lineHeight: 1.4 }}>{activity.message}</div>
                      <div style={{ fontSize: 11, color: "#9CA3AF", marginTop: 2 }}>{formatRelativeTime(activity.created_at)}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Analytics Cards Grid */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24, marginBottom: 24 }}>
        {/* Pilots Status Overview */}
        <div style={{ ...S.card, padding: 24 }}>
          <h2 style={{ fontSize: 16, fontWeight: 700, color: "#111827", margin: 0, marginBottom: 20 }}>
            Pilots Status Overview
          </h2>
          <DonutChart data={pilotStatusCounts} />
        </div>

        {/* Challenges by Department */}
        <div style={{ ...S.card, padding: 24 }}>
          <h2 style={{ fontSize: 16, fontWeight: 700, color: "#111827", margin: 0, marginBottom: 20 }}>
            Challenges by Department
          </h2>
          <BarChart data={departmentData} />
        </div>
      </div>

      {/* Quick Actions */}
      <div style={{ ...S.card, padding: 24, marginBottom: 24 }}>
        <h2 style={{ fontSize: 16, fontWeight: 700, color: "#111827", margin: 0, marginBottom: 16 }}>Quick Actions</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 12 }}>
          {[
            { label: "Create New Challenge", icon: "➕", action: "create-challenge" as Screen },
            { label: "Discover Startups", icon: "🔍", action: "startup-discovery" as Screen },
            { label: "View Pilot Dashboard", icon: "▶", action: "pilot-dashboard" as Screen },
            { label: "View Reports", icon: "📊", action: "reports" as Screen },
          ].map(action => (
            <button
              key={action.label}
              onClick={() => onNavigate(action.action)}
              style={{
                ...S.btn("#F3F4F6", "#374151"),
                display: "flex",
                alignItems: "center",
                gap: 8,
                justifyContent: "center",
                flexDirection: "column",
                padding: "16px 12px",
                textAlign: "center",
                border: "1px solid #E5E7EB",
                transition: "all 0.2s ease",
              }}
              onMouseEnter={e => {
                (e.currentTarget as HTMLElement).style.backgroundColor = "#EEF0FF";
                (e.currentTarget as HTMLElement).style.color = "#5B4DFF";
              }}
              onMouseLeave={e => {
                (e.currentTarget as HTMLElement).style.backgroundColor = "#F3F4F6";
                (e.currentTarget as HTMLElement).style.color = "#374151";
              }}
            >
              <span style={{ fontSize: 18 }}>{action.icon}</span>
              <span style={{ fontSize: 12, fontWeight: 500 }}>{action.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Support Card */}
      <div style={{ ...S.card, padding: 20, marginBottom: 24, display: "flex", alignItems: "center", justifyContent: "space-between", backgroundColor: "#F0F4FF" }}>
        <div>
          <h3 style={{ fontSize: 14, fontWeight: 700, color: "#111827", margin: 0, marginBottom: 4 }}>Need Help?</h3>
          <p style={{ fontSize: 12, color: "#6B7280", margin: 0 }}>
            Contact our support team for assistance with challenges, pilots, or reporting
          </p>
        </div>
        <button style={{ ...S.btn("#5B4DFF", "#fff"), fontSize: 12 }}>Contact Support</button>
      </div>

      {/* Footer */}
      <div style={{ textAlign: "center", padding: "24px 0", borderTop: "1px solid #E5E7EB", color: "#9CA3AF", fontSize: 12 }}>
        GOVINNOVATE AI Platform • Empowering Government Innovation Through AI
      </div>
    </div>
  );
}

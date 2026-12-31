import { useEffect, useState } from "react";
import { Screen } from "../App";
import BackButton from "../components/BackButton";
import { api } from "../lib/api";

const S = {
  page: { padding: "28px 36px 48px", maxWidth: 1380, margin: "0 auto", minHeight: "100%" } as React.CSSProperties,
  card: { background: "#fff", borderRadius: 8, border: "1px solid var(--gi-border)", boxShadow: "var(--gi-shadow-sm)" } as React.CSSProperties,
  button: (background: string, color: string) => ({ background: background === "#5B4DFF" ? "#0F4C5C" : background, color, border: background === "#F3F4F6" ? "1px solid var(--gi-border-strong)" : "none", borderRadius: 6, padding: "8px 14px", fontSize: 12.5, fontWeight: 500, cursor: "pointer" } as React.CSSProperties),
};

type ReportSummary = {
  report_id: number;
  pilot_id: number;
  challenge_id: number;
  challenge_title: string;
  department: string;
  location: string;
  startup_id: number;
  startup_name: string;
  pilot_status: string;
  overall_score: number;
  recommendation: string;
  decision: string | null;
  evaluation_mode?: string;
  evaluated_at: string;
  decision_at: string | null;
  completion_date: string;
};

type ReportDetail = ReportSummary & {
  kpi_achievement_score: number;
  milestone_achievement_score: number;
  data_quality_score: number;
  operational_score: number;
  decision_comments: string;
  ai_summary: string;
  pilot: { id: number; status: string; start_date: string; end_date: string; budget: number };
  challenge: { title: string; department: string; location: string; budget: number; pilot_duration: number; problem_description: string; expected_outcome: string };
  startup: { startup_name: string; description: string; industry: string; city: string; country: string };
  kpis: { kpi_id: number; name: string; baseline: number | null; target: number | null; current_value: number | null; unit: string; achievement_percentage: number | null }[];
  milestones: { id: number; name: string; status: string; completion_date: string | null }[];
  issues: { id: number; severity: string; date: string; status: string; details: string }[];
};

interface Props { onNavigate: (screen: Screen) => void; }

function formatDate(value: string | null | undefined) {
  return value ? new Date(value).toLocaleDateString("en-IN") : "Pending";
}

function formatValue(value: number | null, unit: string) {
  return value === null ? "Not available" : `${value}${unit ? ` ${unit}` : ""}`;
}

export default function Reports({ onNavigate }: Props) {
  const [reports, setReports] = useState<ReportSummary[]>([]);
  const [selectedPilotId, setSelectedPilotId] = useState<number | null>(null);
  const [detail, setDetail] = useState<ReportDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api<ReportSummary[]>("/api/reports")
      .then(setReports)
      .catch(() => setError("Unable to load reports. Please try again."))
      .finally(() => setLoading(false));
  }, []);

  async function viewReport(pilotId: number) {
    setSelectedPilotId(pilotId);
    setDetailLoading(true);
    setError("");
    try {
      const report = await api<ReportDetail>(`/api/pilots/${pilotId}/evaluation`);
      setDetail(report);
    } catch {
      setError("Unable to load reports. Please try again.");
    } finally {
      setDetailLoading(false);
    }
  }

  async function downloadReport(pilotId: number) {
    setSelectedPilotId(pilotId);
    setDetailLoading(true);
    setError("");
    try {
      const report = await api<ReportDetail>(`/api/pilots/${pilotId}/evaluation`);
      setDetail(report);
      setTimeout(() => {
        const previousTitle = document.title;
        document.title = `GOVINNOVATE Report - Pilot ${report.pilot.id}`;
        window.print();
        document.title = previousTitle;
      }, 0);
    } catch {
      setError("Unable to load reports. Please try again.");
    } finally {
      setDetailLoading(false);
    }
  }

  function downloadPdf() {
    const previousTitle = document.title;
    document.title = detail ? `GOVINNOVATE Report - Pilot ${detail.pilot.id}` : "GOVINNOVATE Report";
    window.print();
    document.title = previousTitle;
  }

  if (loading) return <div style={S.page}><div style={{ color: "#6B7280" }}>Loading reports...</div></div>;
  if (error && !detail) return <div style={S.page}><div style={{ ...S.card, padding: 32, color: "#B91C1C" }}>{error}</div></div>;

  if (detailLoading) return <div style={S.page}><BackButton onNavigate={onNavigate} screen="reports" /><div style={{ color: "#6B7280" }}>Loading report...</div></div>;

  if (detail) {
    const scoreRows = [
      ["KPI achievement score", detail.kpi_achievement_score],
      ["Milestone achievement score", detail.milestone_achievement_score],
      ["Data quality score", detail.data_quality_score],
      ["Operational score", detail.operational_score],
      ["Overall score", detail.overall_score],
    ];
    return (
      <div style={S.page}>
        <BackButton onNavigate={onNavigate} screen="reports" />
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, marginBottom: 24, flexWrap: "wrap" }}>
          <div><div style={{ fontSize: 13, color: "#6B7280", marginBottom: 4 }}>Reports</div><h1 style={{ fontSize: 26, fontWeight: 800, color: "#111827", margin: 0 }}>Final Pilot Report</h1><p style={{ fontSize: 14, color: "#6B7280", margin: "6px 0 0" }}>{detail.challenge.title} · {detail.startup.startup_name}</p></div>
          <button onClick={downloadPdf} style={S.button("#F3F4F6", "#374151")}>Download PDF</button>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16, marginBottom: 20 }}>
          <div style={{ ...S.card, padding: 20 }}><div style={{ color: "#6B7280", fontSize: 12 }}>Challenge</div><strong style={{ color: "#111827" }}>{detail.challenge.title}</strong><div style={{ color: "#6B7280", fontSize: 12, marginTop: 6 }}>{detail.challenge.department} · {detail.challenge.location}</div></div>
          <div style={{ ...S.card, padding: 20 }}><div style={{ color: "#6B7280", fontSize: 12 }}>Startup</div><strong style={{ color: "#111827" }}>{detail.startup.startup_name}</strong><div style={{ color: "#6B7280", fontSize: 12, marginTop: 6 }}>{detail.startup.industry || "Startup partner"}</div></div>
          <div style={{ ...S.card, padding: 20 }}><div style={{ color: "#6B7280", fontSize: 12 }}>Pilot duration</div><strong style={{ color: "#111827" }}>{detail.challenge.pilot_duration} days</strong><div style={{ color: "#6B7280", fontSize: 12, marginTop: 6 }}>{detail.pilot.start_date} to {detail.pilot.end_date}</div></div>
          <div style={{ ...S.card, padding: 20 }}><div style={{ color: "#6B7280", fontSize: 12 }}>Budget</div><strong style={{ color: "#111827" }}>₹{detail.pilot.budget.toLocaleString("en-IN")}</strong><div style={{ color: "#6B7280", fontSize: 12, marginTop: 6 }}>Completed {formatDate(detail.pilot.end_date)}</div></div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.5fr) minmax(280px, 1fr)", gap: 20 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <section style={{ ...S.card, padding: 24 }}><h2 style={{ fontSize: 15, color: "#111827", margin: "0 0 16px" }}>KPIs</h2>{detail.kpis.map((kpi) => <div key={kpi.kpi_id} style={{ display: "grid", gridTemplateColumns: "1.5fr 1fr 1fr 1fr", gap: 10, padding: "12px 0", borderBottom: "1px solid #F3F4F6", fontSize: 12 }}><strong style={{ color: "#374151" }}>{kpi.name}</strong><span>Baseline<br/><b>{formatValue(kpi.baseline, kpi.unit)}</b></span><span>Target<br/><b>{formatValue(kpi.target, kpi.unit)}</b></span><span>Actual<br/><b>{formatValue(kpi.current_value, kpi.unit)}</b><br/>{kpi.achievement_percentage === null ? "Waiting" : `${kpi.achievement_percentage}% achieved`}</span></div>)}</section>
            <section style={{ ...S.card, padding: 24 }}><h2 style={{ fontSize: 15, color: "#111827", margin: "0 0 16px" }}>Milestones</h2>{detail.milestones.map((milestone) => <div key={milestone.id} style={{ display: "flex", justifyContent: "space-between", padding: "9px 0", borderBottom: "1px solid #F3F4F6", fontSize: 12 }}><span>{milestone.name}</span><span style={{ color: milestone.status === "COMPLETED" ? "#047857" : "#6B7280", fontWeight: 700 }}>{milestone.status.replaceAll("_", " ")} {milestone.completion_date ? `· ${milestone.completion_date}` : ""}</span></div>)}</section>
            <section style={{ ...S.card, padding: 24 }}><h2 style={{ fontSize: 15, color: "#111827", margin: "0 0 16px" }}>Issues</h2>{detail.issues.length === 0 ? <div style={{ color: "#6B7280", fontSize: 13 }}>No issues recorded.</div> : detail.issues.map((issue) => <div key={issue.id} style={{ padding: "10px 0", borderBottom: "1px solid #F3F4F6", fontSize: 12 }}><strong>{issue.severity} · {issue.status}</strong><div style={{ color: "#6B7280", marginTop: 4 }}>{issue.details}</div></div>)}</section>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <section style={{ ...S.card, padding: 24 }}><h2 style={{ fontSize: 15, color: "#111827", margin: "0 0 16px" }}>Score Summary</h2>{scoreRows.map(([label, value]) => <div key={label as string} style={{ display: "flex", justifyContent: "space-between", padding: "10px 0", borderBottom: "1px solid #F3F4F6", fontSize: 12 }}><span>{label}</span><strong style={{ color: label === "Overall score" ? "#5B4DFF" : "#374151" }}>{Math.round(value as number)}%</strong></div>)}</section>
            <section style={{ ...S.card, padding: 24, background: "#FAFAFE", borderColor: "#C7C0FF" }}><div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, gap: 8 }}><h2 style={{ fontSize: 15, color: "#5B4DFF", margin: 0 }}>Evaluation Summary</h2><span style={{ fontSize: 10, fontWeight: 700, padding: "3px 8px", borderRadius: 99, background: detail.evaluation_mode === "ai" ? "#ECFDF5" : "#FFFBEB", color: detail.evaluation_mode === "ai" ? "#047857" : "#B45309" }}>{detail.evaluation_mode === "ai" ? "AI-Assisted" : "Rule-Based Fallback"}</span></div><strong style={{ color: "#111827" }}>{detail.recommendation}</strong><p style={{ color: "#374151", fontSize: 13, lineHeight: 1.6 }}>{detail.ai_summary}</p></section>
            <section style={{ ...S.card, padding: 24 }}><h2 style={{ fontSize: 15, color: "#111827", margin: "0 0 12px" }}>Officer Decision</h2><strong style={{ color: "#047857" }}>{detail.decision || "Pending"}</strong><p style={{ color: "#6B7280", fontSize: 13 }}>{detail.decision_comments || "No officer comments recorded."}</p><div style={{ color: "#6B7280", fontSize: 12 }}>Evaluated {formatDate(detail.evaluated_at)} · Decision {formatDate(detail.decision_at)}</div></section>
          </div>
        </div>
      </div>
    );
  }

  if (reports.length === 0) return <div style={S.page}><BackButton onNavigate={onNavigate} screen="dashboard" /><div style={{ ...S.card, padding: 48, textAlign: "center" }}><h1 style={{ fontSize: 24, color: "#111827", margin: "0 0 12px" }}>No reports available yet.</h1><p style={{ color: "#6B7280", fontSize: 14, margin: "0 0 24px" }}>Final reports are generated after a pilot is completed and evaluated.</p><button onClick={() => onNavigate("pilots")} style={S.button("#5B4DFF", "#fff")}>View Active Pilots</button></div></div>;

  return <div style={S.page}><BackButton onNavigate={onNavigate} screen="dashboard" /><div style={{ marginBottom: 28 }}><div style={{ fontSize: 13, color: "#6B7280", marginBottom: 4 }}>Reports</div><h1 style={{ fontSize: 26, fontWeight: 800, color: "#111827", margin: 0 }}>Final Pilot Reports</h1><p style={{ fontSize: 14, color: "#6B7280", margin: "6px 0 0" }}>Completed pilots with recorded evaluation evidence.</p></div><div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16 }}>{reports.map((report) => <article key={report.report_id} style={{ ...S.card, padding: 22, display: "flex", flexDirection: "column", gap: 16 }}><div><div style={{ fontSize: 17, fontWeight: 800, color: "#111827" }}>{report.challenge_title}</div><div style={{ color: "#6B7280", fontSize: 13, marginTop: 5 }}>{report.department} · {report.location}</div><div style={{ color: "#374151", fontSize: 13, marginTop: 10 }}>Startup: <strong>{report.startup_name}</strong></div></div><div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, fontSize: 12 }}><div style={{ background: "#F9FAFB", padding: 10, borderRadius: 8 }}>Pilot status<br/><strong>{report.pilot_status}</strong></div><div style={{ background: "#F9FAFB", padding: 10, borderRadius: 8 }}>Overall score<br/><strong>{Math.round(report.overall_score)}%</strong></div><div style={{ background: "#F9FAFB", padding: 10, borderRadius: 8 }}>Recommendation ({report.evaluation_mode === "ai" ? "AI" : "Rule-based"})<br/><strong>{report.recommendation}</strong></div><div style={{ background: "#F9FAFB", padding: 10, borderRadius: 8 }}>Officer decision<br/><strong>{report.decision || "Pending"}</strong></div></div><div style={{ color: "#6B7280", fontSize: 12 }}>Completed {formatDate(report.completion_date)}</div><div style={{ display: "flex", gap: 8, marginTop: "auto" }}><button onClick={() => viewReport(report.pilot_id)} style={S.button("#5B4DFF", "#fff")}>View Report</button><button onClick={() => downloadReport(report.pilot_id)} style={S.button("#F3F4F6", "#374151")}>Download PDF</button></div></article>)}</div>{selectedPilotId && error && <div style={{ color: "#B91C1C", fontSize: 12, marginTop: 16 }}>{error}</div>}</div>;
}

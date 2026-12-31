import { useEffect, useState } from "react";
import { Screen } from "../App";
import type { Role } from "../App";
import BackButton from "../components/BackButton";
import { API_BASE_URL, api } from "../lib/api";

const S = {
  page: { padding: "28px 36px 48px", maxWidth: 1380, margin: "0 auto", minHeight: "100%" } as React.CSSProperties,
  card: { background: "#fff", borderRadius: 8, border: "1px solid var(--gi-border)", boxShadow: "var(--gi-shadow-sm)" } as React.CSSProperties,
};

interface Props { onNavigate: (s: Screen) => void; pilotId: number; role: Role; }
function formatKpiUnit(unit: string) {
  return ["percentage", "percent", "%"].includes(unit.trim().toLowerCase()) ? "%" : unit;
}

function formatFileSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function TrendLine({ data, color, max }: { data: number[]; color: string; max: number }) {
  if (!data.length) return <div style={{ height: 80, display: "flex", alignItems: "center", justifyContent: "center", color: "#9CA3AF", fontSize: 12 }}>No measurements yet</div>;
  const w = 480, h = 80;
  const pts = data.map((v, i) => ({
    x: (i / (data.length - 1)) * w,
    y: h - (v / max) * (h - 10),
  }));
  const d = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
  const area = `${d} L ${pts[pts.length - 1].x} ${h} L 0 ${h} Z`;
  return (
    <svg width="100%" height={h} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
      <defs>
        <linearGradient id={`g${color.replace("#", "")}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.2"/>
          <stop offset="100%" stopColor={color} stopOpacity="0"/>
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#g${color.replace("#", "")})`}/>
      <path d={d} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
      {pts.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r="3.5" fill={color} stroke="white" strokeWidth="1.5"/>
      ))}
    </svg>
  );
}

export default function PilotDashboard({ onNavigate, pilotId, role }: Props) {
  const isPilotRole = role === "pilot";
  const [pilot, setPilot] = useState<{ status: string; start_date: string; end_date: string; current_day: number; days_remaining: number; progress_percentage: number; milestones_completed: number; total_milestones: number; issues_flagged: number; evaluation_available: boolean } | null>(null);
  const [pilotContext, setPilotContext] = useState<{ challenge: { title: string; location: string }; startup: { startup_name: string }; milestones: { id: number; name: string; status: string }[] } | null>(null);
  const [kpis, setKpis] = useState<{ kpi_id: number; name: string; baseline: number | null; target: number | null; current_value: number | null; unit: string; achievement_percentage: number | null; improvement: number | null; target_status: string; status: string; direction: string; trend: number[]; sources?: string[]; measurement_count?: number; last_measured_at?: string | null }[]>([]);
  const [issues, setIssues] = useState<{ details: string; severity: string; status: string }[]>([]);
  const [error, setError] = useState("");
  const [starting, setStarting] = useState(false);
  const [telemetryCsv, setTelemetryCsv] = useState<File | null>(null);
  const [telemetryStatus, setTelemetryStatus] = useState("");
  const [manualKpiId, setManualKpiId] = useState<number>(0);
  const [manualDate, setManualDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [manualValue, setManualValue] = useState("");
  const [manualNotes, setManualNotes] = useState("");
  const [savingTelemetry, setSavingTelemetry] = useState(false);
  const [checkpoints, setCheckpoints] = useState<{ id: number; checkpoint_number: number; checkpoint_day: number; title: string; objective: string; target: string; scheduled_date: string; status: string; verification_status: string; required_evidence_count: number; evidence_count: number; submitted_evidence_count: number; verified_evidence_count: number; decision: string | null; reason: string; comments: string; intervention: string }[]>([]);
  const [decidingId, setDecidingId] = useState<number | null>(null);
  const [evidenceFiles, setEvidenceFiles] = useState<Record<number, File>>({});
  const [evidenceStatus, setEvidenceStatus] = useState<Record<number, string>>({});
  const [selectedCheckpointId, setSelectedCheckpointId] = useState<number | null>(null);
  const [evidence, setEvidence] = useState<Record<number, { id: number; file_name: string; file_type: string; uploaded_by: string; uploaded_at: string; submission_status: string; verification_status: string; reviewer_comments: string; description: string }[]>>({});

  async function refreshDashboard() {
    const [pilotDetails, kpiDetails, issueDetails, contextDetails, checkpointDetails] = await Promise.all([api<typeof pilot>(`/api/pilots/${pilotId}`), api<typeof kpis>(`/api/pilots/${pilotId}/kpis`), api<typeof issues>(`/api/pilots/${pilotId}/issues`), api<typeof pilotContext>(`/api/pilots/${pilotId}/plan`), api<typeof checkpoints>(`/api/pilots/${pilotId}/checkpoints`)]);
    setPilot(pilotDetails);
    setKpis(kpiDetails);
    if (kpiDetails.length) setManualKpiId((current) => current || kpiDetails[0].kpi_id);
    setIssues(issueDetails);
    setPilotContext(contextDetails);
    setCheckpoints(checkpointDetails);
    const evidenceEntries = await Promise.all(checkpointDetails.map(async (checkpoint) => [checkpoint.id, await api<{ id: number; file_name: string; file_type: string; uploaded_by: string; uploaded_at: string; submission_status: string; verification_status: string; reviewer_comments: string; description: string }[]>(`/api/pilots/${pilotId}/checkpoints/${checkpoint.id}/evidence`)] as const));
    setEvidence(Object.fromEntries(evidenceEntries));
  }

  useEffect(() => {
    refreshDashboard().catch(() => setError("Unable to load pilot data."));
  }, [pilotId]);

  async function startConfirmedPilot() {
    setStarting(true);
    setError("");
    try {
      await api(`/api/pilots/${pilotId}/start`, { method: "POST" });
      await refreshDashboard();
    } catch { setError("Unable to start the confirmed pilot."); } finally { setStarting(false); }
  }

  async function reviewEvidence(evidenceId: number, decision: "verify" | "clarification" | "reject") {
    const comments = decision === "verify" ? window.prompt("Optional verification comments", "") || "" : window.prompt(decision === "clarification" ? "Clarification comments are required" : "Rejection reason is required", "") || "";
    if (decision !== "verify" && !comments.trim()) return;
    setDecidingId(evidenceId);
    setError("");
    try {
      await api(`/api/evidence/${evidenceId}/${decision}`, { method: "POST", body: JSON.stringify({ comments }) });
      await refreshDashboard();
    } catch {
      setError("Unable to update evidence review.");
    } finally {
      setDecidingId(null);
    }
  }

  async function uploadEvidence(checkpointId: number) {
    const file = evidenceFiles[checkpointId];
    if (!file) return;
    const formData = new FormData();
    formData.append("file", file);
    formData.append("description", "Checkpoint evidence submitted by pilot team");
    setEvidenceStatus((current) => ({ ...current, [checkpointId]: "Uploading..." }));
    try {
      await api(`/api/pilots/${pilotId}/checkpoints/${checkpointId}/evidence`, { method: "POST", body: formData });
      setEvidenceStatus((current) => ({ ...current, [checkpointId]: "Evidence uploaded" }));
      setEvidenceFiles((current) => { const next = { ...current }; delete next[checkpointId]; return next; });
      await refreshDashboard();
    } catch {
      setEvidenceStatus((current) => ({ ...current, [checkpointId]: "Evidence upload failed" }));
    }
  }

  async function openEvidence(evidenceId: number) {
    const previewWindow = window.open("about:blank", "_blank");
    try {
      const response = await fetch(`${API_BASE_URL}/api/evidence/${evidenceId}/download`, { headers: { Authorization: `Bearer ${localStorage.getItem("govinnovate.token") || ""}` } });
      if (!response.ok) { previewWindow?.close(); setError("Unable to open evidence."); return; }
      const url = URL.createObjectURL(await response.blob());
      if (previewWindow) previewWindow.location.href = url;
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      previewWindow?.close();
      setError("Unable to open evidence.");
    }
  }

  async function submitCheckpoint(checkpointId: number) {
    setDecidingId(checkpointId);
    setError("");
    try {
      await api(`/api/pilots/${pilotId}/checkpoints/${checkpointId}/submit`, { method: "POST", body: JSON.stringify({ comments: "Submitted by pilot team for verification" }) });
      await refreshDashboard();
    } catch {
      setError("Unable to submit checkpoint for verification.");
    } finally {
      setDecidingId(null);
    }
  }

  async function uploadTelemetryCsv() {
    if (!telemetryCsv) return;
    setSavingTelemetry(true);
    setTelemetryStatus("");
    try {
      const formData = new FormData();
      formData.append("file", telemetryCsv);
      const result = await api<{ measurements_stored: number; affected_kpis: string[] }>(`/api/pilots/${pilotId}/data`, { method: "POST", body: formData });
      setTelemetryStatus(`Uploaded ${result.measurements_stored} measurement(s) across ${result.affected_kpis.length} KPI(s).`);
      setTelemetryCsv(null);
      await refreshDashboard();
    } catch (err) {
      setTelemetryStatus(err instanceof Error ? err.message : "CSV upload failed.");
    } finally {
      setSavingTelemetry(false);
    }
  }

  async function downloadCsvTemplate() {
    try {
      const response = await fetch(`${API_BASE_URL}/api/pilots/${pilotId}/data/template`, {
        headers: { Authorization: `Bearer ${localStorage.getItem("govinnovate.token") || ""}` },
      });
      if (!response.ok) throw new Error("Template download failed");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `pilot-${pilotId}-kpi-template.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setTelemetryStatus("Unable to download CSV template.");
    }
  }

  async function submitManualMeasurement(event: React.FormEvent) {
    event.preventDefault();
    if (!manualKpiId || manualValue.trim() === "") return;
    setSavingTelemetry(true);
    setTelemetryStatus("");
    try {
      await api(`/api/pilots/${pilotId}/kpis/measurements`, {
        method: "POST",
        body: JSON.stringify({
          kpi_id: manualKpiId,
          date: manualDate,
          value: Number(manualValue),
          notes: manualNotes,
        }),
      });
      setManualValue("");
      setManualNotes("");
      setTelemetryStatus("Measurement recorded.");
      await refreshDashboard();
    } catch (err) {
      setTelemetryStatus(err instanceof Error ? err.message : "Unable to record measurement.");
    } finally {
      setSavingTelemetry(false);
    }
  }

  function exportReport() {
    const report = { pilot, challenge: pilotContext?.challenge, startup: pilotContext?.startup, kpis, issues, milestones: pilotContext?.milestones };
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `govinnovate-pilot-${pilotId}-report.json`;
    link.click();
    URL.revokeObjectURL(url);
  }
  if (!pilot) return <div style={S.page}><div style={{ color: "#6B7280" }}>Loading pilot data...</div></div>;
  const selectedCheckpoint = checkpoints.find((checkpoint) => checkpoint.id === selectedCheckpointId) || null;
  const selectedEvidence = selectedCheckpoint ? evidence[selectedCheckpoint.id] || [] : [];
  const currentCheckpoint = checkpoints.find((checkpoint) => ["IN_PROGRESS", "NEEDS_CORRECTION", "SUBMITTED"].includes(checkpoint.status)) || checkpoints.find((checkpoint) => !["COMPLETED", "VERIFIED"].includes(checkpoint.status));
  const trendColors = ["#10B981", "#2563EB", "#F59E0B", "#0284C7"];
  const chartedKpis = kpis.slice(0, 4).map((kpi, idx) => ({
    ...kpi,
    color: trendColors[idx % trendColors.length],
    series: kpi.trend.length === 1 ? [kpi.trend[0], kpi.trend[0]] : kpi.trend,
    maxScale: Math.max(100, ...(kpi.trend.length ? kpi.trend : [0]), kpi.target || 0, kpi.baseline || 0),
  }));
  const maxTrendPoints = Math.max(0, ...chartedKpis.map((item) => item.series.length));
  return (
    <div style={S.page}>
      <BackButton onNavigate={onNavigate} screen="pilots" />
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 24 }}>
        <div>
          <div style={{ fontSize: 13, color: "#6B7280", marginBottom: 4 }}>Pilots → Active Pilots</div>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <h1 style={{ fontSize: 24, fontWeight: 700, color: "#111827", margin: 0 }}>Pilot Dashboard</h1>
            <span style={{ fontSize: 12, background: "#ECFDF5", color: "#10B981", padding: "5px 14px", borderRadius: 99, fontWeight: 700, border: "1px solid #6EE7B7" }}>● {pilot.status}</span>
          </div>
          <p style={{ fontSize: 14, color: "#6B7280", margin: "4px 0 0" }}>{pilotContext ? `${pilotContext.startup.startup_name} × ${pilotContext.challenge.title} · ${pilotContext.challenge.location}` : "Loading pilot details..."}</p>
          <div style={{ display: "flex", gap: 18, flexWrap: "wrap", marginTop: 12, color: "#6B7280", fontSize: 12 }}><span><strong style={{ color: "#374151" }}>Pilot ID</strong> {pilotId}</span><span><strong style={{ color: "#374151" }}>Location</strong> {pilotContext?.challenge.location || "—"}</span><span><strong style={{ color: "#374151" }}>Duration</strong> {pilot.start_date} to {pilot.end_date}</span></div>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <button onClick={exportReport} style={{ background: "#F3F4F6", color: "#374151", border: "none", borderRadius: 8, padding: "10px 16px", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "'Inter', sans-serif" }}>
            Export Report
          </button>
          {isPilotRole && pilot.status === "CONFIRMED" && <button disabled={starting} onClick={startConfirmedPilot} style={{ background: starting ? "#93C5FD" : "#047857", color: "#fff", border: "none", borderRadius: 8, padding: "10px 16px", fontSize: 13, fontWeight: 700, cursor: starting ? "wait" : "pointer", fontFamily: "'Inter', sans-serif" }}>{starting ? "Starting..." : "Start Confirmed Pilot"}</button>}
          {!isPilotRole && <button disabled={!pilot.evaluation_available} onClick={() => onNavigate("evaluation-scale")} style={{ background: pilot.evaluation_available ? "#2563EB" : "#D1D5DB", color: "#fff", border: "none", borderRadius: 8, padding: "10px 20px", fontSize: 13, fontWeight: 700, cursor: pilot.evaluation_available ? "pointer" : "not-allowed", fontFamily: "'Inter', sans-serif" }}>
            Evaluate Pilot →
          </button>}
        </div>
      </div>

      <div style={{ ...S.card, padding: 26, marginBottom: 20, borderColor: "#BFDBFE", background: "#F8FAFC" }}>
        <div style={{ color: "#2563EB", fontSize: 11, fontWeight: 800, letterSpacing: 1, textTransform: "uppercase" }}>Current checkpoint</div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 20, flexWrap: "wrap", marginTop: 8 }}>
          <div><h2 style={{ margin: 0, color: "#111827", fontSize: 24 }}>{currentCheckpoint?.title || (pilot.status === "COMPLETED" ? "All checkpoints completed" : "Checkpoint work pending")}</h2><p style={{ margin: "8px 0 0", color: "#4B5563", fontSize: 14 }}>{currentCheckpoint?.objective || "Every mandatory checkpoint has been completed."}</p></div>
          {currentCheckpoint && <button onClick={() => setSelectedCheckpointId(currentCheckpoint.id)} style={{ background: "#2563EB", color: "#fff", border: 0, borderRadius: 7, padding: "11px 18px", fontWeight: 700, cursor: "pointer" }}>Open checkpoint</button>}
        </div>
        {currentCheckpoint && <div style={{ display: "flex", gap: 24, marginTop: 18, color: "#6B7280", fontSize: 12, flexWrap: "wrap" }}><span>Target: <strong style={{ color: "#374151" }}>{currentCheckpoint.target || "Configured pilot target"}</strong></span><span>Due: <strong style={{ color: "#374151" }}>{currentCheckpoint.scheduled_date}</strong></span><span>Evidence: <strong style={{ color: "#374151" }}>{currentCheckpoint.verified_evidence_count}/{currentCheckpoint.evidence_count} verified</strong></span><span>Status: <strong style={{ color: "#374151" }}>{currentCheckpoint.status.replaceAll("_", " ")}</strong></span></div>}
      </div>

      {/* Progress overview */}
      <div style={{ ...S.card, padding: 24, marginBottom: 20 }}>
        <div style={{ display: "flex", gap: 40, alignItems: "center" }}>
          <div style={{ flex: 1 }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 10 }}>
              <span style={{ fontSize: 14, fontWeight: 600, color: "#374151" }}>Pilot Progress</span>
              <span style={{ fontSize: 14, fontWeight: 800, color: "#2563EB" }}>{Math.round(pilot.progress_percentage)}%</span>
            </div>
            <div style={{ height: 12, background: "#E5E7EB", borderRadius: 6, overflow: "hidden" }}>
              <div style={{ width: `${pilot.progress_percentage}%`, height: "100%", background: "linear-gradient(90deg, #2563EB, #3B82F6)", borderRadius: 6 }}/>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6, fontSize: 11, color: "#9CA3AF" }}>
              <span>{pilot.start_date}</span>
              <span>Day {pilot.current_day} of {pilot.current_day + pilot.days_remaining}</span>
              <span>{pilot.end_date}</span>
            </div>
          </div>
          <div style={{ display: "flex", gap: 32 }}>
            {[
              { label: "Days Remaining", value: String(pilot.days_remaining), color: "#2563EB" },
              { label: "Issues Flagged", value: String(pilot.issues_flagged), color: "#F59E0B" },
            ].map((s) => (
              <div key={s.label} style={{ textAlign: "center" }}>
                <div style={{ fontSize: 26, fontWeight: 800, color: s.color }}>{s.value}</div>
                <div style={{ fontSize: 11, color: "#6B7280" }}>{s.label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="checkpoint-experience" style={{ ...S.card, padding: 24, marginBottom: 20, display: "grid", gridTemplateColumns: selectedCheckpoint ? "minmax(0, 1fr) minmax(320px, 390px)" : "1fr", gap: 24, alignItems: "start" }}>
        <div style={{ gridColumn: "1 / -1", fontSize: 15, fontWeight: 700, color: "#111827", marginBottom: -8 }}>Pilot Checkpoints</div>
        {checkpoints.length === 0 ? <div style={{ color: "#6B7280", fontSize: 13 }}>No checkpoints available.</div> : <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {checkpoints.map((checkpoint) => (
            <div key={checkpoint.id} style={{ border: selectedCheckpointId === checkpoint.id ? "1px solid #93C5FD" : "1px solid #E5E7EB", borderRadius: 8, padding: 14, background: selectedCheckpointId === checkpoint.id ? "#F8FAFC" : "#fff" }}>
              <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", gap: 14, alignItems: "center" }}>
                  <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 700, color: "#111827" }}><span style={{ color: "#2563EB", fontSize: 12 }}>{String.fromCharCode(9312 + checkpoint.checkpoint_number - 1)}</span>{checkpoint.title || `Checkpoint ${checkpoint.checkpoint_number}`}</div>
                  <div style={{ fontSize: 11, color: "#6B7280", marginTop: 3 }}>{checkpoint.objective || "Checkpoint activities"}</div>
                  <div style={{ fontSize: 11, color: "#6B7280", marginTop: 6 }}>Due {checkpoint.scheduled_date}</div>
                  <div style={{ fontSize: 11, color: "#6B7280", marginTop: 5 }}>Evidence: {checkpoint.required_evidence_count ? `${checkpoint.submitted_evidence_count} submitted · ${checkpoint.verified_evidence_count} verified` : "No evidence required"}</div>
                  {evidence[checkpoint.id]?.[0] && <div style={{ fontSize: 11, color: "#374151", marginTop: 5 }}>📄 {evidence[checkpoint.id][0].file_name}</div>}
                </div>
                {false && isPilotRole && ["IN_PROGRESS", "NEEDS_CORRECTION"].includes(checkpoint.status) && <div style={{ width: "100%", display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginTop: 10, paddingTop: 10, borderTop: "1px solid #F3F4F6" }}>
                  <input type="file" accept=".pdf,.jpg,.jpeg,.png,.csv,.xls,.xlsx,.doc,.docx" onChange={(event) => { const file = event.target.files?.[0]; if (file) setEvidenceFiles((current) => ({ ...current, [checkpoint.id]: file })); }} style={{ fontSize: 11, maxWidth: 230 }} />
                  <button disabled={!evidenceFiles[checkpoint.id]} onClick={() => uploadEvidence(checkpoint.id)} style={{ background: "#F3F4F6", color: "#374151", border: "1px solid #D1D5DB", borderRadius: 6, padding: "6px 10px", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>Upload evidence</button>
                  <button disabled={decidingId === checkpoint.id} onClick={() => submitCheckpoint(checkpoint.id)} style={{ background: "#2563EB", color: "#fff", border: "none", borderRadius: 6, padding: "6px 10px", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>Submit for Government Review</button>
                  {evidenceStatus[checkpoint.id] && <span style={{ fontSize: 11, color: evidenceStatus[checkpoint.id].includes("failed") ? "#B91C1C" : "#047857" }}>{evidenceStatus[checkpoint.id]}</span>}
                </div>}
                <div style={{ textAlign: "right" }}><div style={{ color: checkpoint.status === "COMPLETED" || checkpoint.status === "VERIFIED" ? "#047857" : checkpoint.status === "NEEDS_CORRECTION" ? "#B45309" : checkpoint.status === "SUBMITTED" ? "#2563EB" : "#6B7280", fontSize: 11, fontWeight: 800 }}>{checkpoint.status === "COMPLETED" || checkpoint.status === "VERIFIED" ? "✓ " : checkpoint.status === "NEEDS_CORRECTION" ? "⚠ " : checkpoint.status === "SUBMITTED" ? "⏳ " : "○ "}{checkpoint.status.replaceAll("_", " ")}</div>{isPilotRole && !["COMPLETED", "VERIFIED"].includes(checkpoint.status) ? <label style={{ display: "inline-block", background: "#2563EB", color: "#fff", borderRadius: 6, padding: "7px 12px", fontSize: 11, fontWeight: 700, cursor: "pointer", marginTop: 10 }}><input type="file" accept=".pdf,.csv,.xlsx,.png,.jpg,.jpeg,.docx" onChange={(event) => { const file = event.target.files?.[0]; setSelectedCheckpointId(checkpoint.id); if (file) setEvidenceFiles((current) => ({ ...current, [checkpoint.id]: file })); }} style={{ display: "none" }} />Upload Evidence</label> : <button onClick={() => setSelectedCheckpointId(checkpoint.id)} style={{ background: isPilotRole ? "#2563EB" : "#EFF6FF", color: isPilotRole ? "#fff" : "#2563EB", border: isPilotRole ? "none" : "1px solid #BFDBFE", borderRadius: 6, padding: "7px 12px", fontSize: 11, fontWeight: 700, cursor: "pointer", marginTop: 10 }}>{isPilotRole ? "View" : "View Evidence"}</button>}</div>
              </div>
            </div>
          ))}
        </div>}
        {selectedCheckpoint && <aside className="checkpoint-drawer" style={{ borderLeft: "1px solid #E5E7EB", paddingLeft: 24, minWidth: 0 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, marginBottom: 18 }}>
            <div><div style={{ color: "#6B7280", fontSize: 11, fontWeight: 800, letterSpacing: 1, textTransform: "uppercase" }}>Checkpoint {selectedCheckpoint.checkpoint_number}</div><h2 style={{ margin: "5px 0 0", color: "#111827", fontSize: 21 }}>{selectedCheckpoint.title}</h2></div>
            <button aria-label="Close checkpoint details" onClick={() => setSelectedCheckpointId(null)} style={{ border: "1px solid #D1D5DB", background: "#fff", color: "#6B7280", borderRadius: 6, padding: "4px 9px", cursor: "pointer", fontSize: 16 }}>×</button>
          </div>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 6, background: selectedCheckpoint.status === "COMPLETED" || selectedCheckpoint.status === "VERIFIED" ? "#ECFDF5" : selectedCheckpoint.status === "SUBMITTED" ? "#EFF6FF" : selectedCheckpoint.status === "NEEDS_CORRECTION" ? "#FFFBEB" : "#F3F4F6", color: selectedCheckpoint.status === "COMPLETED" || selectedCheckpoint.status === "VERIFIED" ? "#047857" : selectedCheckpoint.status === "NEEDS_CORRECTION" ? "#B45309" : "#2563EB", borderRadius: 99, padding: "6px 10px", fontSize: 11, fontWeight: 800 }}>{selectedCheckpoint.status === "COMPLETED" || selectedCheckpoint.status === "VERIFIED" ? "✓ " : "● "}{selectedCheckpoint.status.replaceAll("_", " ")}</div>
          <div style={{ marginTop: 20 }}><div style={{ color: "#9CA3AF", fontSize: 10, fontWeight: 800, letterSpacing: 1, textTransform: "uppercase" }}>Objective</div><p style={{ margin: "6px 0 0", color: "#4B5563", fontSize: 13, lineHeight: 1.55 }}>{selectedCheckpoint.objective || "Complete the required checkpoint activities."}</p></div>
          <div style={{ marginTop: 18 }}><div style={{ color: "#9CA3AF", fontSize: 10, fontWeight: 800, letterSpacing: 1, textTransform: "uppercase" }}>Due date</div><div style={{ marginTop: 6, color: "#374151", fontSize: 13, fontWeight: 700 }}>{selectedCheckpoint.scheduled_date}</div></div>
          <div style={{ marginTop: 18 }}><div style={{ color: "#9CA3AF", fontSize: 10, fontWeight: 800, letterSpacing: 1, textTransform: "uppercase" }}>Evidence</div><div style={{ marginTop: 6, color: "#374151", fontSize: 13 }}>{selectedCheckpoint.required_evidence_count ? `${selectedCheckpoint.submitted_evidence_count} submitted · ${selectedCheckpoint.verified_evidence_count} verified` : "No evidence required"}</div></div>
          {isPilotRole && !["COMPLETED", "VERIFIED"].includes(selectedCheckpoint.status) && <div style={{ marginTop: 20, paddingTop: 18, borderTop: "1px solid #E5E7EB" }}><div style={{ color: "#111827", fontSize: 13, fontWeight: 800, marginBottom: 10 }}>Upload Evidence</div><label style={{ display: "block", border: "1px dashed #93C5FD", borderRadius: 8, padding: "18px 14px", textAlign: "center", background: "#F8F9FF", color: "#2563EB", cursor: "pointer" }}><input type="file" accept=".pdf,.csv,.xlsx,.png,.jpg,.jpeg,.docx" onChange={(event) => { const file = event.target.files?.[0]; if (file) setEvidenceFiles((current) => ({ ...current, [selectedCheckpoint.id]: file })); }} style={{ display: "none" }} /><div style={{ fontSize: 22 }}>↑</div><strong style={{ fontSize: 13 }}>Choose a file from your computer</strong><div style={{ marginTop: 5, color: "#6B7280", fontSize: 11 }}>PDF, CSV, XLSX, PNG, JPG</div></label>{evidenceFiles[selectedCheckpoint.id] && <div style={{ marginTop: 10, padding: 10, background: "#F9FAFB", borderRadius: 7, fontSize: 12, color: "#374151" }}>📄 <strong>{evidenceFiles[selectedCheckpoint.id].name}</strong><div style={{ marginTop: 3, color: "#6B7280" }}>{formatFileSize(evidenceFiles[selectedCheckpoint.id].size)}</div></div>}<button disabled={!evidenceFiles[selectedCheckpoint.id] || evidenceStatus[selectedCheckpoint.id] === "Uploading..."} onClick={() => uploadEvidence(selectedCheckpoint.id)} style={{ width: "100%", marginTop: 10, background: "#2563EB", color: "#fff", border: 0, borderRadius: 7, padding: "10px 14px", fontWeight: 700, cursor: "pointer" }}>{evidenceStatus[selectedCheckpoint.id] === "Uploading..." ? "Uploading..." : "Upload Evidence"}</button>{evidenceStatus[selectedCheckpoint.id] && evidenceStatus[selectedCheckpoint.id] !== "Uploading..." && <div style={{ marginTop: 8, color: evidenceStatus[selectedCheckpoint.id].includes("failed") ? "#B91C1C" : "#047857", fontSize: 12 }}>{evidenceStatus[selectedCheckpoint.id].includes("uploaded") ? "✓ " : ""}{evidenceStatus[selectedCheckpoint.id]}</div>}</div>}
          {isPilotRole && selectedEvidence.length > 0 && !["COMPLETED", "VERIFIED"].includes(selectedCheckpoint.status) && <button disabled={decidingId === selectedCheckpoint.id} onClick={() => submitCheckpoint(selectedCheckpoint.id)} style={{ width: "100%", marginTop: 12, background: "#111827", color: "#fff", border: 0, borderRadius: 7, padding: "10px 14px", fontWeight: 700, cursor: "pointer" }}>Submit for Review</button>}
          <div style={{ marginTop: 20, paddingTop: 16, borderTop: "1px solid #E5E7EB" }}><div style={{ color: "#111827", fontSize: 13, fontWeight: 800, marginBottom: 10 }}>{isPilotRole ? "Uploaded Evidence" : "Evidence Submitted"}</div>{selectedEvidence.length === 0 ? <div style={{ color: "#9CA3AF", fontSize: 12 }}>No evidence submitted yet.</div> : selectedEvidence.map((item) => <div key={item.id} style={{ padding: "10px 0", borderBottom: "1px solid #F3F4F6", fontSize: 12, color: "#4B5563" }}><div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><strong>📄 {item.file_name}</strong><span style={{ color: item.verification_status === "VERIFIED" ? "#047857" : item.verification_status === "REJECTED" ? "#B91C1C" : "#B45309", fontWeight: 800 }}>{item.verification_status === "PENDING" ? item.submission_status.replaceAll("_", " ") : item.verification_status.replaceAll("_", " ")}</span></div><div style={{ marginTop: 4, color: "#9CA3AF" }}>Uploaded by {item.uploaded_by} · {new Date(item.uploaded_at).toLocaleDateString("en-IN")}</div><button onClick={() => openEvidence(item.id)} style={{ marginTop: 7, background: "#F3F4F6", color: "#374151", border: "1px solid #D1D5DB", borderRadius: 6, padding: "5px 9px", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>View / Download</button>{item.reviewer_comments && <div style={{ marginTop: 6, color: "#B45309" }}>Government comment: {item.reviewer_comments}</div>}{!isPilotRole && item.verification_status === "PENDING" && item.submission_status === "PENDING_GOVERNMENT_REVIEW" && <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}><button disabled={decidingId === item.id} onClick={() => reviewEvidence(item.id, "verify")} style={{ background: "#ECFDF5", color: "#047857", border: "1px solid #A7F3D0", borderRadius: 6, padding: "5px 9px", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>Verify</button><button disabled={decidingId === item.id} onClick={() => reviewEvidence(item.id, "clarification")} style={{ background: "#FFFBEB", color: "#B45309", border: "1px solid #FDE68A", borderRadius: 6, padding: "5px 9px", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>Request Clarification</button><button disabled={decidingId === item.id} onClick={() => reviewEvidence(item.id, "reject")} style={{ background: "#FFF1F2", color: "#B91C1C", border: "1px solid #FECDD3", borderRadius: 6, padding: "5px 9px", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>Reject</button></div>}</div>)}</div>
          {!isPilotRole && <div style={{ marginTop: 18, padding: 12, background: selectedCheckpoint.status === "COMPLETED" || selectedCheckpoint.status === "VERIFIED" ? "#ECFDF5" : selectedCheckpoint.status === "NEEDS_CORRECTION" ? "#FFFBEB" : "#F8F9FF", borderRadius: 8, color: selectedCheckpoint.status === "COMPLETED" || selectedCheckpoint.status === "VERIFIED" ? "#047857" : selectedCheckpoint.status === "NEEDS_CORRECTION" ? "#B45309" : "#2563EB", fontSize: 12, fontWeight: 800 }}>{selectedCheckpoint.status === "COMPLETED" || selectedCheckpoint.status === "VERIFIED" ? "✓ CHECKPOINT COMPLETED" : selectedCheckpoint.status === "NEEDS_CORRECTION" ? "⚠ CLARIFICATION REQUIRED" : selectedCheckpoint.status === "SUBMITTED" ? "⏳ PENDING GOVERNMENT REVIEW" : "○ AWAITING EVIDENCE"}</div>}
        </aside>}
      </div>

      {/* KPI Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 16, marginBottom: 20 }}>
        {kpis.slice(0, 4).map((kpi, index) => (
          <div key={kpi.name} style={{ ...S.card, minWidth: 0, minHeight: 268, padding: 20, display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
              <div style={{ width: "100%", minHeight: 36, display: "flex", alignItems: "flex-start", fontSize: 13, color: "#111827", fontWeight: 700, lineHeight: 1.35 }}>{kpi.name}</div>
            </div>
            <div style={{ minHeight: 52 }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 4, color: "#111827" }}>
                <span style={{ fontSize: 32, fontWeight: 850, lineHeight: 1 }}>{kpi.current_value ?? "Not Available"}</span>
                <span style={{ fontSize: 12, color: "#6B7280", fontWeight: 600 }}>{formatKpiUnit(kpi.unit)}</span>
              </div>
              <div style={{ fontSize: 11, color: "#6B7280", marginTop: 6 }}>Current result</div>
            </div>
            <div style={{ paddingTop: 12, borderTop: "1px solid #F3F4F6", display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div>
                <div style={{ fontSize: 10, color: "#9CA3AF", textTransform: "uppercase", letterSpacing: 0.5 }}>Target</div>
                <div style={{ fontSize: 13, color: "#374151", fontWeight: 700, marginTop: 3 }}>{kpi.target ?? "Not specified"}{kpi.target === null ? "" : formatKpiUnit(kpi.unit)}</div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div style={{ fontSize: 10, color: "#9CA3AF", textTransform: "uppercase", letterSpacing: 0.5 }}>Achievement</div>
                <div style={{ fontSize: 13, color: index % 2 ? "#2563EB" : "#10B981", fontWeight: 700, marginTop: 3 }}>{kpi.achievement_percentage === null ? "Waiting" : `${kpi.achievement_percentage}%`}</div>
              </div>
            </div>
            <div>
              <div style={{ height: 7, background: "#E5E7EB", borderRadius: 99, overflow: "hidden" }}>
                <div style={{ width: `${Math.min(100, kpi.achievement_percentage || 0)}%`, height: "100%", background: ["SUCCESS", "ON_TRACK", "NEAR_TARGET"].includes(kpi.status) ? "#10B981" : "#F59E0B", borderRadius: 99, transition: "width 0.4s ease" }}/>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6, fontSize: 10, color: "#9CA3AF" }}>
                <span>Baseline {kpi.baseline ?? "Not specified"}{kpi.baseline === null ? "" : formatKpiUnit(kpi.unit)}</span>
                <span>{kpi.improvement === null ? "Waiting for pilot data" : `${kpi.improvement}% improvement · ${kpi.status.replaceAll("_", " ")}`}</span>
              </div>
              <div style={{ marginTop: 4, fontSize: 10, color: "#6B7280" }}>
                Telemetry: {kpi.measurement_count || 0} reading(s){kpi.sources?.length ? ` (${kpi.sources.join(", ")})` : ""}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Pilot Telemetry & Data Ingestion */}
      <div style={{ ...S.card, padding: 24, marginBottom: 20 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
          <div>
            <div style={{ fontSize: 15, fontWeight: 700, color: "#111827" }}>Pilot Telemetry & KPI Measurements</div>
            <div style={{ fontSize: 12, color: "#6B7280", marginTop: 3 }}>
              {isPilotRole
                ? "Upload real KPI telemetry CSVs or log individual measurements for government review."
                : "Live KPI measurements ingested from pilot coordinator CSV uploads and manual entries."}
            </div>
          </div>
          <button type="button" onClick={downloadCsvTemplate} style={{ background: "#F3F4F6", color: "#374151", border: "1px solid #E5E7EB", borderRadius: 8, padding: "8px 12px", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
            Download KPI CSV Template
          </button>
        </div>

        {isPilotRole && kpis.length > 0 && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1.4fr", gap: 16, paddingTop: 12, borderTop: "1px solid #F3F4F6" }}>
            <div style={{ background: "#F9FAFB", padding: 14, borderRadius: 8, border: "1px solid #E5E7EB" }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: "#374151", marginBottom: 8 }}>Upload Telemetry CSV</div>
              <input type="file" accept=".csv" onChange={(e) => setTelemetryCsv(e.target.files?.[0] || null)} style={{ fontSize: 12, width: "100%", marginBottom: 10 }} />
              <button type="button" disabled={!telemetryCsv || savingTelemetry} onClick={uploadTelemetryCsv} style={{ background: telemetryCsv ? "#2563EB" : "#D1D5DB", color: "#fff", border: 0, borderRadius: 6, padding: "8px 14px", fontSize: 12, fontWeight: 700, cursor: telemetryCsv ? "pointer" : "not-allowed" }}>
                {savingTelemetry ? "Uploading..." : "Ingest CSV Measurements"}
              </button>
            </div>
            <form onSubmit={submitManualMeasurement} style={{ background: "#F9FAFB", padding: 14, borderRadius: 8, border: "1px solid #E5E7EB", display: "grid", gridTemplateColumns: "1.4fr 1fr 0.8fr auto", gap: 8, alignItems: "end" }}>
              <div>
                <label style={{ display: "block", fontSize: 11, fontWeight: 600, color: "#6B7280", marginBottom: 4 }}>KPI</label>
                <select value={manualKpiId} onChange={(e) => setManualKpiId(Number(e.target.value))} style={{ width: "100%", padding: "7px 8px", borderRadius: 6, border: "1px solid #D1D5DB", fontSize: 12 }}>
                  {kpis.map((item) => <option key={item.kpi_id} value={item.kpi_id}>{item.name}</option>)}
                </select>
              </div>
              <div>
                <label style={{ display: "block", fontSize: 11, fontWeight: 600, color: "#6B7280", marginBottom: 4 }}>Date</label>
                <input type="date" value={manualDate} onChange={(e) => setManualDate(e.target.value)} required style={{ width: "100%", padding: "6px 8px", borderRadius: 6, border: "1px solid #D1D5DB", fontSize: 12 }} />
              </div>
              <div>
                <label style={{ display: "block", fontSize: 11, fontWeight: 600, color: "#6B7280", marginBottom: 4 }}>Value</label>
                <input type="number" step="any" value={manualValue} onChange={(e) => setManualValue(e.target.value)} placeholder="0.0" required style={{ width: "100%", padding: "7px 8px", borderRadius: 6, border: "1px solid #D1D5DB", fontSize: 12 }} />
              </div>
              <button type="submit" disabled={savingTelemetry} style={{ background: "#111827", color: "#fff", border: 0, borderRadius: 6, padding: "8px 12px", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
                Record
              </button>
            </form>
          </div>
        )}
        {telemetryStatus && <div style={{ marginTop: 10, fontSize: 12, fontWeight: 600, color: telemetryStatus.toLowerCase().includes("fail") || telemetryStatus.toLowerCase().includes("unable") ? "#B91C1C" : "#047857" }}>{telemetryStatus}</div>}
      </div>

      {/* Charts + Activity */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 20 }}>
        {/* Trend chart */}
        <div style={{ ...S.card, padding: 24 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20, flexWrap: "wrap", gap: 12 }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: "#111827" }}>KPI Trend Over Recorded Measurements</div>
            <div style={{ display: "flex", gap: 16, fontSize: 12, flexWrap: "wrap" }}>
              {chartedKpis.map((item) => (
                <span key={item.kpi_id} style={{ display: "flex", alignItems: "center", gap: 5, color: item.color, fontWeight: 600 }}>
                  <span style={{ width: 12, height: 3, background: item.color, borderRadius: 2, display: "inline-block" }} />
                  {item.name}
                </span>
              ))}
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {chartedKpis.map((item) => (
              <div key={item.kpi_id} style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <div style={{ width: 140, fontSize: 11, fontWeight: 600, color: "#4B5563", flexShrink: 0 }}>{item.name}</div>
                <div style={{ flex: 1 }}>
                  <TrendLine data={item.series} color={item.color} max={item.maxScale} />
                </div>
              </div>
            ))}
            {maxTrendPoints > 0 && (
              <div style={{ display: "flex", justifyContent: "space-between", marginLeft: 152, marginTop: 4 }}>
                {Array.from({ length: maxTrendPoints }, (_, index) => (
                  <span key={index} style={{ fontSize: 11, color: "#9CA3AF" }}>M{index + 1}</span>
                ))}
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}

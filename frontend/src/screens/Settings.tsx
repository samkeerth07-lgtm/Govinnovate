import { useEffect, useState } from "react";
import { Screen } from "../App";
import { api } from "../lib/api";

interface Props { onNavigate: (screen: Screen) => void; onUserUpdated: (user: User) => void; }
type Role = "government" | "pilot";
type User = { id: number; external_id: string; full_name: string; email: string; role: Role };
type SettingsData = { user: User; new_pilot_alerts: boolean; pilot_completed_alerts: boolean; checkpoint_alerts: boolean; evidence_alerts: boolean; kpi_alerts: boolean; issue_alerts: boolean; report_alerts: boolean; system_notifications: boolean; language: string; theme: "light" | "dark" | "system"; dashboard_view: "cards" | "list"; default_sort: string; text_size: string; high_contrast: boolean; text_spacing: boolean; reduced_motion: boolean; speech_enabled: boolean; data_sharing_enabled: boolean };
type Activity = { id: number; action: string; message: string; pilot_id: number | null; challenge_id: number | null; timestamp: string };

const card: React.CSSProperties = { background: "#fff", border: "1px solid var(--gi-border)", borderRadius: 8, padding: 24, boxShadow: "var(--gi-shadow-sm)" };
const input: React.CSSProperties = { width: "100%", boxSizing: "border-box", padding: "9px 12px", border: "1px solid #CBD5E1", borderRadius: 6, color: "#0F172A", background: "#fff" };
const button: React.CSSProperties = { border: 0, borderRadius: 6, padding: "9px 16px", background: "#2563EB", color: "#fff", fontWeight: 500, cursor: "pointer" };

export default function Settings({ onNavigate, onUserUpdated }: Props) {
  const [settings, setSettings] = useState<SettingsData | null>(null);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [passwords, setPasswords] = useState({ current_password: "", new_password: "", confirm: "" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([api<SettingsData>("/api/settings"), api<Activity[]>("/api/settings/activity")]).then(([data, log]) => { setSettings(data); setActivities(log); }).catch(() => setError("Unable to load your settings.")).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!settings) return;
    document.documentElement.dataset.contrast = settings.high_contrast ? "high" : "default";
    document.documentElement.dataset.spacing = settings.text_spacing ? "wide" : "default";
    document.documentElement.dataset.motion = settings.reduced_motion ? "reduced" : "default";
    document.documentElement.style.fontSize = settings.text_size === "large" ? "17px" : settings.text_size === "extra-large" ? "19px" : "16px";
  }, [settings]);

  function update<K extends keyof SettingsData>(key: K, value: SettingsData[K]) { setSettings((current) => current ? { ...current, [key]: value } : current); setNotice(""); }
  async function save() {
    if (!settings) return;
    setSaving(true); setError(""); setNotice("");
    try { const saved = await api<SettingsData>("/api/settings", { method: "PUT", body: JSON.stringify({ ...settings, profile: { full_name: settings.user.full_name } }) }); setSettings(saved); onUserUpdated(saved.user); setNotice("Settings updated."); } catch { setError("Unable to save settings."); } finally { setSaving(false); }
  }
  async function changePassword(event: React.FormEvent) {
    event.preventDefault(); setError(""); setNotice("");
    if (passwords.new_password !== passwords.confirm) { setError("New passwords do not match."); return; }
    try { await api("/api/auth/change-password", { method: "POST", body: JSON.stringify({ current_password: passwords.current_password, new_password: passwords.new_password }) }); setPasswords({ current_password: "", new_password: "", confirm: "" }); setNotice("Password changed successfully."); } catch { setError("Unable to change password. Check your current password."); }
  }
  if (loading || !settings) return <div style={{ padding: 40, color: "#6B7280" }}>Loading settings...</div>;
  const isGovernment = settings.user.role === "government";
  const notificationFields: Array<[keyof SettingsData, string]> = isGovernment ? [["new_pilot_alerts", "New pilot launched"], ["pilot_completed_alerts", "Pilot completed"], ["checkpoint_alerts", "Checkpoint completed"], ["evidence_alerts", "Evidence submitted"], ["kpi_alerts", "KPI needs attention"], ["report_alerts", "Final report available"], ["system_notifications", "System notifications"]] : [["checkpoint_alerts", "Checkpoint due"], ["evidence_alerts", "Evidence verified or correction requested"], ["kpi_alerts", "KPI below target"], ["issue_alerts", "New issue assigned"], ["pilot_completed_alerts", "Pilot deadline approaching"], ["system_notifications", "System notifications"]];
  return <div style={{ padding: "32px 40px", minHeight: "100%", background: "#FAFBFC" }}>
    <div style={{ marginBottom: 24 }}><h1 style={{ margin: 0, color: "#111827", fontSize: 26 }}>Settings</h1><p style={{ margin: "6px 0 0", color: "#6B7280", fontSize: 14 }}>Manage your GOVINNOVATE account, security, and workspace preferences.</p></div>
    {error && <div role="alert" style={{ ...card, marginBottom: 16, color: "#B91C1C", borderColor: "#FECACA" }}>{error}</div>}{notice && <div role="status" style={{ ...card, marginBottom: 16, color: "#047857", borderColor: "#A7F3D0" }}>{notice}</div>}
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.4fr) minmax(280px, .8fr)", gap: 20 }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <section style={card}><h2 style={heading}>Account</h2><div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}><label style={labelStyle}>Full name<input value={settings.user.full_name} onChange={(e) => setSettings({ ...settings, user: { ...settings.user, full_name: e.target.value } })} style={{ ...input, marginTop: 6 }} /></label>{[["Official email", settings.user.email], ["Account ID", settings.user.external_id], ["Role", isGovernment ? "Government Officer" : "Pilot Coordinator"]].map(([label, value]) => <label key={label} style={labelStyle}>{label}<input readOnly value={value} style={{ ...input, marginTop: 6, background: "#F9FAFB" }} /></label>)}</div><p style={{ color: "#6B7280", fontSize: 12, margin: "16px 0 0" }}>{isGovernment ? "Government portfolio access is assigned to this account." : "Pilot operations are limited to pilots assigned to this account."}</p></section>
        <section style={card}><h2 style={heading}>Security</h2><form onSubmit={changePassword} style={{ display: "grid", gap: 12, maxWidth: 520 }}><label style={labelStyle}>Current password<input required type="password" value={passwords.current_password} onChange={(e) => setPasswords({ ...passwords, current_password: e.target.value })} style={{ ...input, marginTop: 6 }} /></label><label style={labelStyle}>New password<input required minLength={8} type="password" value={passwords.new_password} onChange={(e) => setPasswords({ ...passwords, new_password: e.target.value })} style={{ ...input, marginTop: 6 }} /></label><label style={labelStyle}>Confirm new password<input required minLength={8} type="password" value={passwords.confirm} onChange={(e) => setPasswords({ ...passwords, confirm: e.target.value })} style={{ ...input, marginTop: 6 }} /></label><button type="submit" style={{ ...button, justifySelf: "start" }}>Change Password</button></form><div style={securityNote}>Two-factor authentication: <strong>Not configured</strong><br />Active sessions: <strong>Current browser session</strong></div></section>
        <section style={card}><h2 style={heading}>Notifications</h2>{notificationFields.map(([key, label]) => <label key={key} style={toggle}><span>{label}</span><input type="checkbox" checked={Boolean(settings[key])} onChange={(e) => update(key, e.target.checked)} /></label>)}</section>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <section style={card}><h2 style={heading}>Privacy & Data</h2><p style={body}>GOVINNOVATE collects account, pilot progress, KPI, issue, checkpoint, and evidence data needed to operate the innovation workflow.</p><p style={body}>{isGovernment ? "You can view authorized portfolio pilots, evidence, KPI results, issues, and final reports." : "You can operate assigned pilots and access their checkpoints, evidence, KPI data, and issues."}</p><label style={toggle}><span>Allow approved external data sharing</span><input type="checkbox" checked={settings.data_sharing_enabled} onChange={(e) => update("data_sharing_enabled", e.target.checked)} /></label><p style={small}>Retention and access follow your organization’s governance policy. Export history is available when an export is generated.</p></section>
        <section style={card}><h2 style={heading}>Activity Log</h2>{activities.length === 0 ? <p style={small}>No recorded activity yet.</p> : activities.slice(0, 8).map((activity) => <div key={activity.id} style={{ padding: "10px 0", borderTop: "1px solid #F3F4F6", fontSize: 12 }}><strong>{activity.message}</strong><div style={small}>{new Date(activity.timestamp).toLocaleString("en-IN")}{activity.pilot_id ? ` · Pilot ${activity.pilot_id}` : ""}</div></div>)}</section>
        <section style={card}><h2 style={heading}>Support</h2><p style={body}>For help with pilot operations, evidence, reports, or technical issues, contact your GOVINNOVATE platform administrator.</p><button type="button" style={{ ...button, background: "#F3F4F6", color: "#374151" }} onClick={() => setNotice("Support contact is managed by your platform administrator.")}>Contact Support</button></section>
        <section style={card}><h2 style={heading}>About</h2><div style={body}>GOVINNOVATE AI Platform<br />Application version: 0.1.0<br />Authentication: temporary prototype credential datasets</div><div style={{ marginTop: 14, color: "#2563EB", fontSize: 12 }}>Terms of Use · Privacy Policy</div></section>
      </div>
    </div>
    <div style={{ display: "flex", justifyContent: "flex-end", gap: 12, marginTop: 20 }}><button onClick={() => onNavigate("dashboard")} style={{ ...button, background: "#F3F4F6", color: "#374151" }}>Back to Dashboard</button><button onClick={save} disabled={saving} style={button}>{saving ? "Saving..." : "Save Changes"}</button></div>
  </div>;
}

const heading: React.CSSProperties = { fontSize: 16, margin: "0 0 16px", color: "#111827" };
const labelStyle: React.CSSProperties = { fontSize: 12, color: "#4B5563", fontWeight: 600 };
const toggle: React.CSSProperties = { display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 0", borderTop: "1px solid #F3F4F6", fontSize: 13, color: "#374151" };
const body: React.CSSProperties = { margin: "0 0 12px", fontSize: 12, lineHeight: 1.65, color: "#6B7280" };
const small: React.CSSProperties = { margin: "5px 0 0", color: "#9CA3AF", fontSize: 11 };
const securityNote: React.CSSProperties = { marginTop: 20, paddingTop: 16, borderTop: "1px solid #F3F4F6", color: "#6B7280", fontSize: 12, lineHeight: 1.8 };

import { useEffect, useState } from "react";
import { Role, Screen } from "../App";
import { API_BASE_URL, api, type Notification } from "../lib/api";

const navItems = [
  { id: "dashboard", label: "Dashboard", icon: GridIcon },
  { id: "challenges", label: "Challenges", icon: LightbulbIcon },
  { id: "startup-discovery", label: "Startups", icon: RocketIcon },
  { id: "pilots", label: "Pilots", icon: FlaskIcon },
  { id: "pilot-invitations", label: "Invitations", icon: FlaskIcon },
  { id: "reports", label: "Reports", icon: ChartIcon },
  { id: "settings", label: "Settings", icon: CogIcon },
] as const;

interface Props {
  currentScreen: Screen;
  onNavigate: (s: Screen) => void;
  role: Role;
  userName: string;
  onLogout: () => void;
}

export default function Sidebar({ currentScreen, onNavigate, role, userName, onLogout }: Props) {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);
  useEffect(() => {
    const refresh = () => api<Notification[]>("/api/notifications").then(setNotifications).catch(() => undefined);
    refresh();
    const socketUrl = `${API_BASE_URL.replace(/^http/, "ws")}/api/notifications/ws?token=${encodeURIComponent(localStorage.getItem("govinnovate.token") || "")}`;
    const socket = new WebSocket(socketUrl);
    socket.onmessage = () => refresh();
    return () => socket.close();
  }, []);
  const unreadCount = notifications.filter((item) => !item.is_read).length;
  async function openNotification(item: Notification) {
    if (!item.is_read) {
      await api(`/api/notifications/${item.id}/read`, { method: "PATCH" }).catch(() => undefined);
      setNotifications((current) => current.map((entry) => entry.id === item.id ? { ...entry, is_read: true } : entry));
    }
    if (role === "pilot" && item.type === "PILOT_INVITATION") {
      localStorage.setItem("govinnovate.invitationId", String(item.related_entity_id || ""));
      onNavigate("pilot-invitations");
    }
    setShowNotifications(false);
  }
  const visibleItems = role === "pilot"
    ? navItems.filter((item) => ["dashboard", "pilots", "pilot-invitations", "settings"].includes(item.id))
    : navItems;
  return (
    <aside style={{
      width: 220,
      minWidth: 220,
      background: "#fff",
      borderRight: "1px solid #E5E7EB",
      display: "flex",
      flexDirection: "column",
      padding: "0",
      boxShadow: "2px 0 8px rgba(0,0,0,0.04)",
    }}>
      {/* Logo */}
      <div style={{ padding: "24px 20px 20px", borderBottom: "1px solid #E5E7EB" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{
            width: 36, height: 36, borderRadius: 10,
            background: "#5B4DFF",
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
              <path d="M10 2L12.5 7.5H18L13.5 11L15.5 17L10 13.5L4.5 17L6.5 11L2 7.5H7.5L10 2Z" fill="white"/>
            </svg>
          </div>
          <div>
            <div style={{ fontSize: 14, fontWeight: 700, color: "#111827", letterSpacing: -0.3 }}>GOVINNOVATE</div>
            <div style={{ fontSize: 10, color: "#6B7280", fontWeight: 500, letterSpacing: 0.5, textTransform: "uppercase" }}>AI Platform</div>
          </div>
        </div>
      </div>

      <div style={{ position: "relative", padding: "12px 16px 0" }}>
        <button type="button" onClick={() => setShowNotifications((visible) => !visible)} aria-label="Notifications" style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", padding: "9px 10px", border: "1px solid #E5E7EB", borderRadius: 8, background: "#fff", color: "#374151", cursor: "pointer" }}>
          <span>Notifications</span><strong style={{ color: unreadCount ? "#B45309" : "#9CA3AF" }}>{unreadCount}</strong>
        </button>
        {showNotifications && <div style={{ position: "absolute", zIndex: 5, left: 16, right: 16, top: 52, background: "#fff", border: "1px solid #E5E7EB", borderRadius: 8, boxShadow: "0 8px 20px rgba(0,0,0,.12)", maxHeight: 280, overflowY: "auto" }}>{notifications.length ? notifications.slice(0, 8).map((item) => <button key={item.id} type="button" onClick={() => openNotification(item)} style={{ width: "100%", textAlign: "left", padding: 10, border: 0, borderBottom: "1px solid #F3F4F6", background: item.is_read ? "#fff" : "#FFFBEB", cursor: "pointer" }}><div style={{ fontSize: 12, fontWeight: 700, color: "#111827" }}>{item.title}</div><div style={{ marginTop: 3, fontSize: 11, color: "#6B7280" }}>{item.message}</div></button>) : <div style={{ padding: 14, fontSize: 12, color: "#6B7280" }}>No notifications</div>}</div>}
      </div>

      {/* Nav */}
      <nav style={{ flex: 1, padding: "16px 12px", display: "flex", flexDirection: "column", gap: 2 }}>
        {visibleItems.map((item) => {
          const isActive = currentScreen === item.id || (item.id === "challenges" && currentScreen === "create-challenge") ||
            (item.id === "challenges" && currentScreen === "ai-processing") ||
            (item.id === "challenges" && currentScreen === "challenge-output") ||
            (item.id === "challenges" && currentScreen === "readiness-check") ||
            (item.id === "startup-discovery" && currentScreen === "startup-detail") ||
            (item.id === "pilots" && currentScreen === "pilot-dashboard") ||
            (item.id === "pilots" && currentScreen === "pilot-plan");
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id as Screen)}
              style={{
                display: "flex", alignItems: "center", gap: 10,
                padding: "10px 12px", borderRadius: 8, border: "none",
                background: isActive ? "#EEF0FF" : "transparent",
                color: isActive ? "#5B4DFF" : "#6B7280",
                fontFamily: "'Inter', sans-serif",
                fontSize: 14, fontWeight: isActive ? 600 : 500,
                cursor: "pointer", textAlign: "left", width: "100%",
                transition: "background 0.15s, color 0.15s",
              }}
              onMouseEnter={e => { if (!isActive) { (e.currentTarget as HTMLElement).style.background = "#F9FAFB"; (e.currentTarget as HTMLElement).style.color = "#374151"; } }}
              onMouseLeave={e => { if (!isActive) { (e.currentTarget as HTMLElement).style.background = "transparent"; (e.currentTarget as HTMLElement).style.color = "#6B7280"; } }}
            >
              <Icon size={18} color={isActive ? "#5B4DFF" : "#9CA3AF"} />
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* User */}
      <div style={{ padding: "16px", borderTop: "1px solid #E5E7EB" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{
            width: 32, height: 32, borderRadius: "50%",
            background: "linear-gradient(135deg, #5B4DFF, #8B7FFF)",
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 12, fontWeight: 700, color: "#fff",
          }}>JD</div>
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: "#111827" }}>{userName}</div>
            <div style={{ fontSize: 11, color: "#6B7280" }}>{role === "government" ? "Government Officer" : "Pilot Coordinator"}</div>
          </div>
          <button onClick={onLogout} title="Sign out" style={{ marginLeft: "auto", border: 0, background: "transparent", color: "#6B7280", cursor: "pointer", fontSize: 11 }}>Sign out</button>
        </div>
      </div>
    </aside>
  );
}

function GridIcon({ size, color }: { size: number; color: string }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>;
}
function LightbulbIcon({ size, color }: { size: number; color: string }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18h6M10 22h4M12 2a7 7 0 0 1 7 7c0 2.38-1.19 4.47-3 5.74V17H8v-2.26C6.19 13.47 5 11.38 5 9a7 7 0 0 1 7-7z"/></svg>;
}
function RocketIcon({ size, color }: { size: number; color: string }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0"/><path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"/></svg>;
}
function FlaskIcon({ size, color }: { size: number; color: string }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 3h6M9 3v7L4.5 18A1 1 0 0 0 5.38 20h13.24a1 1 0 0 0 .88-1.5L15 10V3"/><path d="M6 17h12"/></svg>;
}
function ChartIcon({ size, color }: { size: number; color: string }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/><line x1="2" y1="20" x2="22" y2="20"/></svg>;
}
function CogIcon({ size, color }: { size: number; color: string }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>;
}

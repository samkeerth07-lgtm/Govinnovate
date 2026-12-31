import { useEffect, useState } from "react";
import type { NavigateOptions, Role, Screen } from "../App";
import { API_BASE_URL, api, type Notification } from "../lib/api";

const navItems = [
  { id: "dashboard", label: "Overview", icon: GridIcon },
  { id: "challenges", label: "Challenges", icon: LightbulbIcon },
  { id: "startup-discovery", label: "Startups", icon: CompassIcon },
  { id: "pilots", label: "Pilots", icon: ActivityIcon },
  { id: "pilot-invitations", label: "Invitations", icon: MailIcon },
  { id: "reports", label: "Reports", icon: FileTextIcon },
  { id: "settings", label: "Settings", icon: CogIcon },
] as const;

interface Props {
  currentScreen: Screen;
  onNavigate: (s: Screen, options?: NavigateOptions) => void;
  role: Role;
  userName: string;
  onLogout: () => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "GI";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function Sidebar({ currentScreen, onNavigate, role, userName, onLogout }: Props) {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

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
    setMobileOpen(false);
  }

  const visibleItems = role === "pilot"
    ? navItems.filter((item) => ["dashboard", "pilots", "pilot-invitations", "settings"].includes(item.id))
    : navItems;

  const navigateAndClose = (screen: Screen) => {
    onNavigate(screen);
    setMobileOpen(false);
  };

  return (
    <>
      <header className="gi-mobile-bar">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ width: 26, height: 26, borderRadius: 5, background: "#0F4C5C", color: "#fff", display: "grid", placeItems: "center", fontSize: 13, fontWeight: 700 }}>
            G
          </div>
          <span style={{ fontSize: 14, fontWeight: 600, color: "#141413" }}>GOVINNOVATE</span>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen((open) => !open)}
          className="gi-btn-secondary"
          style={{ padding: "5px 10px", fontSize: 12 }}
        >
          {mobileOpen ? "Close" : "Menu"}
        </button>
      </header>

      <aside className={`gi-sidebar${mobileOpen ? " gi-sidebar-open" : ""}`}>
        {/* Brand */}
        <div style={{ padding: "18px 16px 14px", borderBottom: "1px solid var(--gi-border)" }}>
          <div
            role="button"
            tabIndex={0}
            onClick={() => navigateAndClose("dashboard")}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); navigateAndClose("dashboard"); } }}
            style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer" }}
          >
            <div style={{
              width: 30,
              height: 30,
              borderRadius: 6,
              background: "#0F4C5C",
              color: "#FFFFFF",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 14,
              fontWeight: 700,
              flexShrink: 0,
            }}>
              G
            </div>
            <div>
              <div style={{ fontSize: 13.5, fontWeight: 700, color: "#141413", letterSpacing: "-0.01em" }}>
                GOVINNOVATE
              </div>
              <div style={{ fontSize: 11, color: "#787873", fontWeight: 500 }}>
                Pilot Operations
              </div>
            </div>
          </div>
        </div>

        {/* Notifications */}
        <div style={{ position: "relative", padding: "12px 12px 4px" }}>
          <button
            type="button"
            onClick={() => setShowNotifications((visible) => !visible)}
            aria-label="Notifications"
            style={{
              width: "100%",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              padding: "7px 10px",
              border: "1px solid var(--gi-border)",
              borderRadius: 6,
              background: "#FFFFFF",
              color: "#141413",
              cursor: "pointer",
              fontSize: 12.5,
              fontWeight: 500,
            }}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              <BellIcon size={14} color="#52524E" />
              Notifications
            </span>
            <span className="gi-mono" style={{
              minWidth: 20,
              height: 18,
              padding: "0 5px",
              borderRadius: 4,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 11,
              fontWeight: 600,
              background: unreadCount ? "#FEF3C7" : "#F2F2EE",
              color: unreadCount ? "#92400E" : "#787873",
              border: unreadCount ? "1px solid #FDE68A" : "1px solid transparent",
            }}>
              {unreadCount}
            </span>
          </button>

          {showNotifications && (
            <div style={{
              position: "absolute",
              zIndex: 30,
              left: 12,
              right: 12,
              top: 48,
              background: "#FFFFFF",
              border: "1px solid var(--gi-border-strong)",
              borderRadius: 8,
              boxShadow: "0 12px 28px rgba(20, 20, 19, 0.14)",
              maxHeight: 300,
              overflowY: "auto",
            }}>
              {notifications.length ? notifications.slice(0, 8).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openNotification(item)}
                  style={{
                    width: "100%",
                    textAlign: "left",
                    padding: "10px 12px",
                    border: 0,
                    borderBottom: "1px solid #F2F2EE",
                    background: item.is_read ? "#FFFFFF" : "#FFFBEB",
                    cursor: "pointer",
                  }}
                >
                  <div style={{ fontSize: 12, fontWeight: 600, color: "#141413" }}>{item.title}</div>
                  <div style={{ marginTop: 2, fontSize: 11.5, color: "#52524E", lineHeight: 1.4 }}>{item.message}</div>
                </button>
              )) : (
                <div style={{ padding: 14, fontSize: 12, color: "#787873", textAlign: "center" }}>No notifications</div>
              )}
            </div>
          )}
        </div>

        {/* Navigation */}
        <nav style={{ flex: 1, padding: "12px 10px", display: "flex", flexDirection: "column", gap: 2 }}>
          <div style={{ padding: "4px 8px 6px", fontSize: 10.5, fontWeight: 600, letterSpacing: "0.06em", textTransform: "uppercase", color: "#787873" }}>
            Workspace
          </div>
          {visibleItems.map((item) => {
            const isActive =
              currentScreen === item.id ||
              (item.id === "challenges" && ["create-challenge", "ai-processing", "challenge-output", "readiness-check"].includes(currentScreen)) ||
              (item.id === "startup-discovery" && currentScreen === "startup-detail") ||
              (item.id === "pilots" && ["pilot-dashboard", "pilot-plan", "evaluation-scale"].includes(currentScreen));
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => navigateAndClose(item.id as Screen)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "8px 10px",
                  borderRadius: 6,
                  border: isActive ? "1px solid #DCDCD6" : "1px solid transparent",
                  background: isActive ? "#FFFFFF" : "transparent",
                  boxShadow: isActive ? "0 1px 2px rgba(20, 20, 19, 0.04)" : "none",
                  color: isActive ? "#0F4C5C" : "#52524E",
                  fontSize: 13.5,
                  fontWeight: isActive ? 600 : 500,
                  cursor: "pointer",
                  textAlign: "left",
                  width: "100%",
                  transition: "background-color 0.12s, color 0.12s",
                }}
                onMouseEnter={(e) => {
                  if (!isActive) {
                    (e.currentTarget as HTMLElement).style.background = "#E8E8E3";
                    (e.currentTarget as HTMLElement).style.color = "#141413";
                  }
                }}
                onMouseLeave={(e) => {
                  if (!isActive) {
                    (e.currentTarget as HTMLElement).style.background = "transparent";
                    (e.currentTarget as HTMLElement).style.color = "#52524E";
                  }
                }}
              >
                <Icon size={16} color={isActive ? "#0F4C5C" : "#787873"} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* User profile */}
        <div style={{ padding: "12px 14px", borderTop: "1px solid var(--gi-border)", background: "#EBEBE6" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{
              width: 30,
              height: 30,
              borderRadius: 6,
              background: "#1C1917",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 11,
              fontWeight: 600,
              color: "#FFFFFF",
              flexShrink: 0,
            }}>
              {getInitials(userName)}
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: 12.5, fontWeight: 600, color: "#141413", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {userName}
              </div>
              <div style={{ fontSize: 11, color: "#787873" }}>
                {role === "government" ? "Government Officer" : "Pilot Coordinator"}
              </div>
            </div>
            <button
              onClick={onLogout}
              title="Sign out"
              style={{
                border: "1px solid var(--gi-border-strong)",
                background: "#FFFFFF",
                color: "#52524E",
                borderRadius: 5,
                padding: "4px 8px",
                cursor: "pointer",
                fontSize: 11,
                fontWeight: 500,
                flexShrink: 0,
              }}
            >
              Sign out
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}

function BellIcon({ size, color }: { size: number; color: string }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>;
}
function GridIcon({ size, color }: { size: number; color: string }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>;
}
function LightbulbIcon({ size, color }: { size: number; color: string }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18h6M10 22h4M12 2a7 7 0 0 1 7 7c0 2.38-1.19 4.47-3 5.74V17H8v-2.26C6.19 13.47 5 11.38 5 9a7 7 0 0 1 7-7z"/></svg>;
}
function CompassIcon({ size, color }: { size: number; color: string }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>;
}
function ActivityIcon({ size, color }: { size: number; color: string }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>;
}
function MailIcon({ size, color }: { size: number; color: string }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><polyline points="3 7 12 13 21 7"/></svg>;
}
function FileTextIcon({ size, color }: { size: number; color: string }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>;
}
function CogIcon({ size, color }: { size: number; color: string }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>;
}

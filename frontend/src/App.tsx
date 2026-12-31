import { useCallback, useEffect, useRef, useState } from "react";
import Sidebar from "./components/Sidebar";
import { api } from "./lib/api";
import { buildPath, parseRoute } from "./lib/router";
import Dashboard from "./screens/Dashboard";
import Challenges from "./screens/Challenges";
import CreateChallenge from "./screens/CreateChallenge";
import AIProcessing from "./screens/AIProcessing";
import ChallengeOutput from "./screens/ChallengeOutput";
import ReadinessCheck from "./screens/ReadinessCheck";
import StartupDiscovery from "./screens/StartupDiscovery";
import StartupDetail from "./screens/StartupDetail";
import PilotPlan from "./screens/PilotPlan";
import PilotDashboard from "./screens/PilotDashboard";
import Pilots from "./screens/Pilots";
import EvaluationScale from "./screens/EvaluationScale";
import Reports from "./screens/Reports";
import Settings from "./screens/Settings";
import AuthScreen from "./screens/AuthScreen";
import PilotInvitations from "./screens/PilotInvitations";

export type Screen =
  | "dashboard"
  | "challenges"
  | "create-challenge"
  | "ai-processing"
  | "challenge-output"
  | "readiness-check"
  | "startup-discovery"
  | "startup-detail"
  | "pilot-plan"
  | "pilot-dashboard"
  | "pilots"
  | "evaluation-scale"
  | "reports"
  | "settings"
  | "pilot-invitations";

export type NavigateOptions = {
  challengeId?: number | null;
  startupId?: string;
  pilotId?: number | null;
  challengeFilter?: string;
  directoryMode?: boolean;
  replace?: boolean;
};

export type Role = "government" | "pilot";
type AuthUser = { id: number; full_name: string; email: string; role: Role; is_demo?: boolean };

export default function App() {
  const initialRoute = parseRoute(window.location.pathname, window.location.search);

  const [user, setUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authMessage, setAuthMessage] = useState("");
  const [screen, setScreen] = useState<Screen>(initialRoute.screen);
  const [challengeFilter, setChallengeFilter] = useState<string>(initialRoute.challengeFilter || "ALL");
  const [directoryMode, setDirectoryMode] = useState<boolean>(Boolean(initialRoute.directoryMode));
  const [selectedChallengeId, setSelectedChallengeId] = useState<number | null>(() => {
    if (initialRoute.challengeId) {
      localStorage.setItem("govinnovate.challengeId", String(initialRoute.challengeId));
      return initialRoute.challengeId;
    }
    return Number(localStorage.getItem("govinnovate.challengeId")) || null;
  });
  const [selectedStartupId, setSelectedStartupId] = useState(() => {
    if (initialRoute.startupId) {
      localStorage.setItem("govinnovate.startupId", initialRoute.startupId);
      return initialRoute.startupId;
    }
    return localStorage.getItem("govinnovate.startupId") || "";
  });
  const [selectedPilotId, setSelectedPilotId] = useState<number | null>(() => {
    if (initialRoute.pilotId) {
      localStorage.setItem("govinnovate.pilotId", String(initialRoute.pilotId));
      return initialRoute.pilotId;
    }
    return Number(localStorage.getItem("govinnovate.pilotId")) || null;
  });

  const selectedIdsRef = useRef({
    challengeId: selectedChallengeId,
    startupId: selectedStartupId,
    pilotId: selectedPilotId,
    challengeFilter,
    directoryMode,
  });
  selectedIdsRef.current = {
    challengeId: selectedChallengeId,
    startupId: selectedStartupId,
    pilotId: selectedPilotId,
    challengeFilter,
    directoryMode,
  };

  const navigate = useCallback((nextScreen: Screen, options: NavigateOptions = {}) => {
    const nextChallengeId = options.challengeId !== undefined ? options.challengeId : selectedIdsRef.current.challengeId;
    const nextStartupId = options.startupId !== undefined ? options.startupId : selectedIdsRef.current.startupId;
    const nextPilotId = options.pilotId !== undefined ? options.pilotId : selectedIdsRef.current.pilotId;
    const nextFilter = options.challengeFilter !== undefined
      ? options.challengeFilter
      : (nextScreen === "challenges" ? "ALL" : selectedIdsRef.current.challengeFilter);
    const nextDirectoryMode = options.directoryMode !== undefined
      ? options.directoryMode
      : (nextScreen === "startup-discovery" ? false : selectedIdsRef.current.directoryMode);

    if (options.challengeId !== undefined) {
      setSelectedChallengeId(options.challengeId);
      if (options.challengeId) localStorage.setItem("govinnovate.challengeId", String(options.challengeId));
      else localStorage.removeItem("govinnovate.challengeId");
    }
    if (options.startupId !== undefined) {
      setSelectedStartupId(options.startupId);
      if (options.startupId) localStorage.setItem("govinnovate.startupId", options.startupId);
      else localStorage.removeItem("govinnovate.startupId");
    }
    if (options.pilotId !== undefined) {
      setSelectedPilotId(options.pilotId);
      if (options.pilotId) localStorage.setItem("govinnovate.pilotId", String(options.pilotId));
      else localStorage.removeItem("govinnovate.pilotId");
    }
    setChallengeFilter(nextFilter);
    setDirectoryMode(nextDirectoryMode);
    selectedIdsRef.current = {
      challengeId: nextChallengeId,
      startupId: nextStartupId,
      pilotId: nextPilotId,
      challengeFilter: nextFilter,
      directoryMode: nextDirectoryMode,
    };

    setScreen(nextScreen);
    const nextPath = buildPath(nextScreen, {
      challengeId: nextChallengeId,
      startupId: nextStartupId,
      pilotId: nextPilotId,
      challengeFilter: nextFilter,
      directoryMode: nextDirectoryMode,
    });
    const currentPath = `${window.location.pathname}${window.location.search}`;
    if (currentPath !== nextPath) {
      if (options.replace) window.history.replaceState(null, "", nextPath);
      else window.history.pushState(null, "", nextPath);
    }
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      const parsed = parseRoute(window.location.pathname, window.location.search);
      if (parsed.challengeId !== undefined) {
        setSelectedChallengeId(parsed.challengeId);
        selectedIdsRef.current.challengeId = parsed.challengeId;
        if (parsed.challengeId) localStorage.setItem("govinnovate.challengeId", String(parsed.challengeId));
      }
      if (parsed.startupId !== undefined) {
        setSelectedStartupId(parsed.startupId);
        selectedIdsRef.current.startupId = parsed.startupId;
        if (parsed.startupId) localStorage.setItem("govinnovate.startupId", parsed.startupId);
      }
      if (parsed.pilotId !== undefined) {
        setSelectedPilotId(parsed.pilotId);
        selectedIdsRef.current.pilotId = parsed.pilotId;
        if (parsed.pilotId) localStorage.setItem("govinnovate.pilotId", String(parsed.pilotId));
      }
      setChallengeFilter(parsed.challengeFilter || "ALL");
      setDirectoryMode(Boolean(parsed.directoryMode));
      setScreen(parsed.screen);
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  useEffect(() => {
    if (window.location.pathname.replace(/\/+$/, "") === "/demo") {
      localStorage.removeItem("govinnovate.token");
      api<{ user: AuthUser; token: string }>("/api/auth/demo", { method: "POST" })
        .then(({ user: demoUser, token }) => {
          localStorage.setItem("govinnovate.token", token);
          setUser(demoUser);
          window.history.replaceState(null, "", "/dashboard");
          setScreen("dashboard");
        })
        .catch(() => {
          setAuthMessage("Demo access is unavailable. Please contact the demo administrator.");
        })
        .finally(() => setAuthLoading(false));
      return;
    }
    const token = localStorage.getItem("govinnovate.token");
    if (!token) { setAuthLoading(false); return; }
    api<AuthUser>("/api/auth/me")
      .then((authenticatedUser) => {
        if (authenticatedUser.role !== "government" && authenticatedUser.role !== "pilot") throw new Error("Invalid session role");
        setUser(authenticatedUser);
      })
      .catch(() => { localStorage.removeItem("govinnovate.token"); setUser(null); })
      .finally(() => setAuthLoading(false));
  }, []);

  useEffect(() => {
    if (!user) return;
    if (user.role === "government") {
      api<{ id: number }[]>("/api/challenges")
        .then((challenges) => {
          if (challenges.length && !selectedIdsRef.current.challengeId) {
            setSelectedChallengeId(challenges[0].id);
            selectedIdsRef.current.challengeId = challenges[0].id;
            localStorage.setItem("govinnovate.challengeId", String(challenges[0].id));
          }
        })
        .catch(() => undefined);
    }
    if (user.role === "pilot") {
      api<{ status: string }[]>("/api/pilot-invitations")
        .then((invitations) => {
          if (
            invitations.some((invitation) => ["INVITED", "CLARIFICATION_REQUESTED"].includes(invitation.status)) &&
            window.location.pathname === "/"
          ) {
            navigate("pilot-invitations", { replace: true });
          }
        })
        .catch(() => undefined);
    }
    api<{ id: number }[]>("/api/pilots")
      .then((pilots) => {
        if (user.role === "pilot") {
          const nextPilotId = pilots[0]?.id ?? null;
          setSelectedPilotId(nextPilotId);
          selectedIdsRef.current.pilotId = nextPilotId;
          if (nextPilotId) localStorage.setItem("govinnovate.pilotId", String(nextPilotId));
          else localStorage.removeItem("govinnovate.pilotId");
        } else if (pilots.length && !selectedIdsRef.current.pilotId) {
          setSelectedPilotId(pilots[0].id);
          selectedIdsRef.current.pilotId = pilots[0].id;
          localStorage.setItem("govinnovate.pilotId", String(pilots[0].id));
        }
      })
      .catch(() => undefined);
  }, [user, navigate]);

  useEffect(() => {
    const handleSessionExpired = () => {
      localStorage.removeItem("govinnovate.token");
      setUser(null);
      setAuthMessage("Your session has expired. Please sign in again.");
    };
    window.addEventListener("govinnovate:session-expired", handleSessionExpired);
    return () => window.removeEventListener("govinnovate:session-expired", handleSessionExpired);
  }, []);

  const isGovernmentScreen = [
    "challenges",
    "create-challenge",
    "ai-processing",
    "challenge-output",
    "readiness-check",
    "startup-discovery",
    "startup-detail",
    "evaluation-scale",
    "reports",
  ].includes(screen);
  const accessDenied = Boolean(user && user.role === "pilot" && isGovernmentScreen);
  useEffect(() => {
    if (accessDenied) {
      setAuthMessage("Access denied");
      navigate("dashboard", { replace: true });
    }
  }, [accessDenied, navigate]);

  const selectChallenge = (challengeId: number) => {
    setSelectedChallengeId(challengeId);
    selectedIdsRef.current.challengeId = challengeId;
    localStorage.setItem("govinnovate.challengeId", String(challengeId));
  };
  const selectStartup = (startupId: string) => {
    setSelectedStartupId(startupId);
    selectedIdsRef.current.startupId = startupId;
    localStorage.setItem("govinnovate.startupId", startupId);
  };
  const selectPilot = (pilotId: number) => {
    setSelectedPilotId(pilotId);
    selectedIdsRef.current.pilotId = pilotId;
    localStorage.setItem("govinnovate.pilotId", String(pilotId));
  };

  const authenticate = (authenticatedUser: AuthUser, token: string) => {
    localStorage.setItem("govinnovate.token", token);
    setAuthMessage("");
    setUser(authenticatedUser);
    const parsed = parseRoute(window.location.pathname, window.location.search);
    if (parsed.isDemoPath || window.location.pathname === "/") {
      navigate("dashboard", { replace: true });
    }
  };

  const logout = async () => {
    try { await api("/api/auth/logout", { method: "POST" }); } catch { /* Local cleanup still revokes this browser session. */ }
    localStorage.removeItem("govinnovate.token");
    localStorage.removeItem("govinnovate.challengeId");
    localStorage.removeItem("govinnovate.startupId");
    localStorage.removeItem("govinnovate.pilotId");
    setUser(null);
    setAuthMessage("");
    setScreen("dashboard");
    window.history.replaceState(null, "", "/");
  };

  if (authLoading) return <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", color: "#6B7280" }}>Restoring your GOVINNOVATE session...</div>;
  if (!user) return <AuthScreen onAuthenticated={authenticate} initialMessage={authMessage} />;
  const role = user.role;
  if (accessDenied) return <div role="alert" style={{ minHeight: "100vh", display: "grid", placeItems: "center", color: "#B91C1C" }}>Access denied</div>;

  const renderScreen = () => {
    if (role === "pilot" && !["dashboard", "pilots", "pilot-dashboard", "pilot-invitations", "settings"].includes(screen)) {
      return selectedPilotId ? <PilotDashboard onNavigate={navigate} pilotId={selectedPilotId} role={role} /> : <PilotInvitations onNavigate={navigate} />;
    }
    switch (screen) {
      case "dashboard":
        return role === "pilot"
          ? (selectedPilotId ? <PilotDashboard onNavigate={navigate} pilotId={selectedPilotId} role={role} /> : <PilotInvitations onNavigate={navigate} />)
          : <Dashboard onNavigate={navigate} onSelectChallenge={selectChallenge} onSelectPilot={selectPilot} userName={user.full_name} />;
      case "pilot-invitations": return <PilotInvitations onNavigate={navigate} />;
      case "challenges": return <Challenges onNavigate={navigate} onSelectChallenge={selectChallenge} initialStatusFilter={challengeFilter} />;
      case "create-challenge": return <CreateChallenge onNavigate={navigate} onSelectChallenge={selectChallenge} />;
      case "ai-processing": return selectedChallengeId ? <AIProcessing onNavigate={navigate} challengeId={selectedChallengeId} /> : <Dashboard onNavigate={navigate} onSelectChallenge={selectChallenge} onSelectPilot={selectPilot} userName={user.full_name} />;
      case "challenge-output": return selectedChallengeId ? <ChallengeOutput onNavigate={navigate} challengeId={selectedChallengeId} /> : <Dashboard onNavigate={navigate} onSelectChallenge={selectChallenge} onSelectPilot={selectPilot} userName={user.full_name} />;
      case "readiness-check": return selectedChallengeId ? <ReadinessCheck onNavigate={navigate} challengeId={selectedChallengeId} /> : <Dashboard onNavigate={navigate} onSelectChallenge={selectChallenge} onSelectPilot={selectPilot} userName={user.full_name} />;
      case "startup-discovery": return <StartupDiscovery onNavigate={navigate} challengeId={selectedChallengeId} onSelectStartup={selectStartup} directoryMode={directoryMode} />;
      case "startup-detail": return selectedStartupId ? <StartupDetail onNavigate={navigate} startupId={selectedStartupId} challengeId={selectedChallengeId || 0} /> : <StartupDiscovery onNavigate={navigate} challengeId={selectedChallengeId} onSelectStartup={selectStartup} directoryMode={directoryMode} />;
      case "pilot-plan": return selectedChallengeId && selectedStartupId ? <PilotPlan onNavigate={navigate} challengeId={selectedChallengeId} startupId={selectedStartupId} onSelectPilot={selectPilot} /> : <StartupDiscovery onNavigate={navigate} challengeId={selectedChallengeId} onSelectStartup={selectStartup} directoryMode={directoryMode} />;
      case "pilots": return <Pilots onNavigate={navigate} onSelectPilot={selectPilot} />;
      case "pilot-dashboard": return selectedPilotId ? <PilotDashboard onNavigate={navigate} pilotId={selectedPilotId} role={role} /> : <Pilots onNavigate={navigate} onSelectPilot={selectPilot} />;
      case "evaluation-scale": return selectedPilotId ? <EvaluationScale onNavigate={navigate} pilotId={selectedPilotId} /> : <Dashboard onNavigate={navigate} onSelectChallenge={selectChallenge} onSelectPilot={selectPilot} userName={user.full_name} />;
      case "reports": return <Reports onNavigate={navigate} />;
      case "settings": return <Settings onNavigate={navigate} onUserUpdated={(updatedUser) => setUser(updatedUser)} />;
      default: return <Dashboard onNavigate={navigate} onSelectChallenge={selectChallenge} onSelectPilot={selectPilot} userName={user.full_name} />;
    }
  };

  return (
    <div className="gi-app-shell">
      <Sidebar currentScreen={screen} onNavigate={navigate} role={role} userName={user.full_name} onLogout={logout} />
      <main className="gi-main-scroll">
        {user.is_demo && (
          <div role="status" style={{ padding: "10px 28px", background: "linear-gradient(90deg, #FFFBEB, #FEF3C7)", borderBottom: "1px solid #FDE68A", color: "#92400E", fontSize: 12.5, fontWeight: 600, display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#F59E0B", display: "inline-block" }} />
            Read-only demo access. Changes are disabled.
          </div>
        )}
        {renderScreen()}
      </main>
    </div>
  );
}

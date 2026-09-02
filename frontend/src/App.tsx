import { useEffect, useState } from "react";
import Sidebar from "./components/Sidebar";
import { api } from "./lib/api";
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


export type Role = "government" | "pilot";
type AuthUser = { id: number; full_name: string; email: string; role: Role };

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authMessage, setAuthMessage] = useState("");
  const [screen, setScreen] = useState<Screen>("dashboard");
  const [selectedChallengeId, setSelectedChallengeId] = useState<number | null>(() => Number(localStorage.getItem("govinnovate.challengeId")) || null);
  const [selectedStartupId, setSelectedStartupId] = useState(() => localStorage.getItem("govinnovate.startupId") || "");
  const [selectedPilotId, setSelectedPilotId] = useState<number | null>(() => Number(localStorage.getItem("govinnovate.pilotId")) || null);

  useEffect(() => {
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
          if (challenges.length) setSelectedChallengeId((currentId) => currentId ?? challenges[0].id);
        })
        .catch(() => undefined);
    }
    if (user.role === "pilot") {
      api<{ status: string }[]>("/api/pilot-invitations")
        .then((invitations) => {
          if (invitations.some((invitation) => ["INVITED", "CLARIFICATION_REQUESTED"].includes(invitation.status))) setScreen("pilot-invitations");
        })
        .catch(() => undefined);
    }
    api<{ id: number }[]>("/api/pilots")
      .then((pilots) => {
        if (user.role === "pilot") {
          const nextPilotId = pilots[0]?.id ?? null;
          setSelectedPilotId(nextPilotId);
          if (nextPilotId) localStorage.setItem("govinnovate.pilotId", String(nextPilotId));
          else localStorage.removeItem("govinnovate.pilotId");
        } else if (pilots.length) {
          setSelectedPilotId((currentId) => currentId ?? pilots[0].id);
        }
      })
      .catch(() => undefined);
  }, [user]);

  useEffect(() => {
    const handleSessionExpired = () => {
      localStorage.removeItem("govinnovate.token");
      setUser(null);
      setAuthMessage("Your session has expired. Please sign in again.");
    };
    window.addEventListener("govinnovate:session-expired", handleSessionExpired);
    return () => window.removeEventListener("govinnovate:session-expired", handleSessionExpired);
  }, []);

  const isPilotScreen = ["evaluation-scale"].includes(screen);
  const isGovernmentScreen = ["challenges", "create-challenge", "ai-processing", "challenge-output", "readiness-check", "startup-discovery", "startup-detail", "reports"].includes(screen);
  const accessDenied = Boolean(user && ((user.role === "pilot" && isGovernmentScreen) || (user.role === "government" && isPilotScreen)));
  useEffect(() => {
    if (accessDenied) {
      setAuthMessage("Access denied");
      setScreen("dashboard");
    }
  }, [accessDenied]);

  const selectChallenge = (challengeId: number) => {
    setSelectedChallengeId(challengeId);
    localStorage.setItem("govinnovate.challengeId", String(challengeId));
  };
  const selectStartup = (startupId: string) => {
    setSelectedStartupId(startupId);
    localStorage.setItem("govinnovate.startupId", startupId);
  };
  const selectPilot = (pilotId: number) => {
    setSelectedPilotId(pilotId);
    localStorage.setItem("govinnovate.pilotId", String(pilotId));
  };
  const challengeId = selectedChallengeId ?? 0;

  const authenticate = (authenticatedUser: AuthUser, token: string) => {
    localStorage.setItem("govinnovate.token", token);
    setAuthMessage("");
    setScreen("dashboard");
    setUser(authenticatedUser);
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
      return selectedPilotId ? <PilotDashboard onNavigate={setScreen} pilotId={selectedPilotId} role={role} /> : <PilotInvitations onNavigate={setScreen} />;
    }
    switch (screen) {
      case "dashboard": return role === "pilot" ? (selectedPilotId ? <PilotDashboard onNavigate={setScreen} pilotId={selectedPilotId} role={role} /> : <PilotInvitations onNavigate={setScreen} />) : <Dashboard onNavigate={setScreen} onSelectChallenge={selectChallenge} userName={user.full_name} />;
      case "pilot-invitations": return <PilotInvitations onNavigate={setScreen} />;
      case "challenges": return <Challenges onNavigate={setScreen} onSelectChallenge={selectChallenge} />;
      case "create-challenge": return <CreateChallenge onNavigate={setScreen} onSelectChallenge={selectChallenge} />;
      case "ai-processing": return selectedChallengeId ? <AIProcessing onNavigate={setScreen} challengeId={selectedChallengeId} /> : <Dashboard onNavigate={setScreen} onSelectChallenge={selectChallenge} />;
      case "challenge-output": return selectedChallengeId ? <ChallengeOutput onNavigate={setScreen} challengeId={selectedChallengeId} /> : <Dashboard onNavigate={setScreen} onSelectChallenge={selectChallenge} />;
      case "readiness-check": return selectedChallengeId ? <ReadinessCheck onNavigate={setScreen} challengeId={selectedChallengeId} /> : <Dashboard onNavigate={setScreen} onSelectChallenge={selectChallenge} />;
      case "startup-discovery": return <StartupDiscovery onNavigate={setScreen} challengeId={selectedChallengeId} onSelectStartup={selectStartup} />;
      case "startup-detail": return selectedChallengeId && selectedStartupId ? <StartupDetail onNavigate={setScreen} startupId={selectedStartupId} challengeId={selectedChallengeId} /> : <StartupDiscovery onNavigate={setScreen} challengeId={selectedChallengeId} onSelectStartup={selectStartup} />;
      case "pilot-plan": return selectedChallengeId && selectedStartupId ? <PilotPlan onNavigate={setScreen} challengeId={selectedChallengeId} startupId={selectedStartupId} onSelectPilot={selectPilot} /> : <StartupDiscovery onNavigate={setScreen} challengeId={selectedChallengeId} onSelectStartup={selectStartup} />;
      case "pilots": return <Pilots onNavigate={setScreen} onSelectPilot={selectPilot} />;
      case "pilot-dashboard": return selectedPilotId ? <PilotDashboard onNavigate={setScreen} pilotId={selectedPilotId} role={role} /> : <Pilots onNavigate={setScreen} onSelectPilot={selectPilot} />;
      case "evaluation-scale": return selectedPilotId ? <EvaluationScale onNavigate={setScreen} pilotId={selectedPilotId} /> : <Dashboard onNavigate={setScreen} onSelectChallenge={selectChallenge} />;
      case "reports": return <Reports onNavigate={setScreen} />;
      case "settings": return <Settings onNavigate={setScreen} onUserUpdated={(updatedUser) => setUser(updatedUser)} />;
      default: return <Dashboard onNavigate={setScreen} onSelectChallenge={selectChallenge} />;
    }
  };

  return (
    <div style={{ display: "flex", height: "100vh", width: "100vw", minWidth: 0, background: "#F5F6FA", fontFamily: "'Inter', sans-serif" }}>
      <Sidebar currentScreen={screen} onNavigate={setScreen} role={role} userName={user.full_name} onLogout={logout} />
      <main style={{ flex: 1, overflowY: "auto", overflowX: "hidden" }}>
        {renderScreen()}
      </main>
    </div>
  );
}

import type { Screen } from "../App";

export interface RouteState {
  screen: Screen;
  challengeId?: number | null;
  startupId?: string;
  pilotId?: number | null;
  challengeFilter?: string;
  directoryMode?: boolean;
  isDemoPath?: boolean;
}

export function parseRoute(pathname: string, search = ""): RouteState {
  const clean = pathname.replace(/\/+$/, "") || "/";
  const params = new URLSearchParams(search);

  if (clean === "/demo") {
    return { screen: "dashboard", isDemoPath: true };
  }
  if (clean === "/" || clean === "/dashboard") {
    return { screen: "dashboard" };
  }
  if (clean === "/challenges") {
    return { screen: "challenges", challengeFilter: params.get("status") || "ALL" };
  }
  if (clean === "/challenges/new") {
    return { screen: "create-challenge" };
  }

  let match = clean.match(/^\/challenges\/(\d+)\/processing$/);
  if (match) {
    return { screen: "ai-processing", challengeId: Number(match[1]) };
  }

  match = clean.match(/^\/challenges\/(\d+)\/readiness$/);
  if (match) {
    return { screen: "readiness-check", challengeId: Number(match[1]) };
  }

  match = clean.match(/^\/challenges\/(\d+)\/startups$/);
  if (match) {
    return { screen: "startup-discovery", challengeId: Number(match[1]), directoryMode: false };
  }

  match = clean.match(/^\/challenges\/(\d+)\/startups\/([^/]+)\/pilot-plan$/);
  if (match) {
    return {
      screen: "pilot-plan",
      challengeId: Number(match[1]),
      startupId: decodeURIComponent(match[2]),
    };
  }

  match = clean.match(/^\/challenges\/(\d+)\/startups\/([^/]+)$/);
  if (match) {
    return {
      screen: "startup-detail",
      challengeId: Number(match[1]),
      startupId: decodeURIComponent(match[2]),
    };
  }

  match = clean.match(/^\/challenges\/(\d+)$/);
  if (match) {
    return { screen: "challenge-output", challengeId: Number(match[1]) };
  }

  if (clean === "/startups") {
    return { screen: "startup-discovery", directoryMode: true };
  }

  match = clean.match(/^\/startups\/([^/]+)$/);
  if (match) {
    return { screen: "startup-detail", startupId: decodeURIComponent(match[1]) };
  }

  if (clean === "/pilots") {
    return { screen: "pilots" };
  }

  match = clean.match(/^\/pilots\/(\d+)\/evaluation$/);
  if (match) {
    return { screen: "evaluation-scale", pilotId: Number(match[1]) };
  }

  match = clean.match(/^\/pilots\/(\d+)$/);
  if (match) {
    return { screen: "pilot-dashboard", pilotId: Number(match[1]) };
  }

  if (clean === "/invitations") {
    return { screen: "pilot-invitations" };
  }
  if (clean === "/reports") {
    return { screen: "reports" };
  }
  if (clean === "/settings") {
    return { screen: "settings" };
  }

  return { screen: "dashboard" };
}

export function buildPath(
  screen: Screen,
  ids: {
    challengeId?: number | null;
    startupId?: string;
    pilotId?: number | null;
    challengeFilter?: string;
    directoryMode?: boolean;
  } = {}
): string {
  const { challengeId, startupId, pilotId, challengeFilter, directoryMode } = ids;
  switch (screen) {
    case "dashboard":
      return "/dashboard";
    case "challenges":
      return challengeFilter && challengeFilter !== "ALL"
        ? `/challenges?status=${encodeURIComponent(challengeFilter)}`
        : "/challenges";
    case "create-challenge":
      return "/challenges/new";
    case "ai-processing":
      return challengeId ? `/challenges/${challengeId}/processing` : "/challenges";
    case "challenge-output":
      return challengeId ? `/challenges/${challengeId}` : "/challenges";
    case "readiness-check":
      return challengeId ? `/challenges/${challengeId}/readiness` : "/challenges";
    case "startup-discovery":
      if (directoryMode || !challengeId) return "/startups";
      return `/challenges/${challengeId}/startups`;
    case "startup-detail":
      if (!startupId) return challengeId ? `/challenges/${challengeId}/startups` : "/startups";
      if (challengeId) return `/challenges/${challengeId}/startups/${encodeURIComponent(startupId)}`;
      return `/startups/${encodeURIComponent(startupId)}`;
    case "pilot-plan":
      if (challengeId && startupId) {
        return `/challenges/${challengeId}/startups/${encodeURIComponent(startupId)}/pilot-plan`;
      }
      return "/pilots";
    case "pilots":
      return "/pilots";
    case "pilot-dashboard":
      return pilotId ? `/pilots/${pilotId}` : "/pilots";
    case "evaluation-scale":
      return pilotId ? `/pilots/${pilotId}/evaluation` : "/pilots";
    case "pilot-invitations":
      return "/invitations";
    case "reports":
      return "/reports";
    case "settings":
      return "/settings";
    default:
      return "/dashboard";
  }
}

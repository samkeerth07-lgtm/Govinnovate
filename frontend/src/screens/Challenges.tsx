import { useEffect, useMemo, useState } from "react";
import type { NavigateOptions, Screen } from "../App";
import BackButton from "../components/BackButton";
import { api } from "../lib/api";

type Challenge = { id: number; title: string; department: string; location: string; status: string; budget: number; pilot_duration: number; created_at?: string; pilot_count?: number };

interface Props { onNavigate: (screen: Screen, options?: NavigateOptions) => void; onSelectChallenge: (challengeId: number) => void; initialStatusFilter?: string; }

const filters = [
  { label: "All", value: "ALL" },
  { label: "Draft", value: "DRAFT" },
  { label: "Published", value: "PUBLISHED" },
  { label: "Pilot Active", value: "PILOT_ACTIVE" },
  { label: "Completed", value: "COMPLETED" },
];

function formatStatus(status: string) {
  return status.replaceAll("_", " ");
}

function formatDuration(days: number) {
  const months = days / 30;
  return `${Number.isInteger(months) ? months : months.toFixed(1)} mo`;
}

function canDiscover(status: string) {
  return ["READY", "PUBLISHED", "PILOT_ACTIVE"].includes(status);
}

function statusTagStyle(status: string): React.CSSProperties {
  if (status === "COMPLETED") return { background: "#ECFDF5", color: "#047857", borderColor: "#A7F3D0" };
  if (status === "PILOT_ACTIVE") return { background: "#FFFBEB", color: "#B45309", borderColor: "#FDE68A" };
  if (status === "PUBLISHED") return { background: "#EFF6FF", color: "#1D4ED8", borderColor: "#BFDBFE" };
  return { background: "#F1F5F9", color: "#475569", borderColor: "#E2E8F0" };
}

export default function Challenges({ onNavigate, onSelectChallenge, initialStatusFilter = "ALL" }: Props) {
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [statusFilter, setStatusFilter] = useState(initialStatusFilter);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [deletingId, setDeletingId] = useState<number | null>(null);

  useEffect(() => {
    setStatusFilter(initialStatusFilter || "ALL");
  }, [initialStatusFilter]);

  function loadChallenges() {
    setLoading(true);
    setError("");
    api<Challenge[]>("/api/challenges")
      .then(setChallenges)
      .catch(() => setError("Unable to load challenges."))
      .finally(() => setLoading(false));
  }

  useEffect(() => { loadChallenges(); }, []);

  const filteredChallenges = useMemo(() => {
    const query = search.trim().toLowerCase();
    return challenges.filter((challenge) => {
      const matchesStatus = statusFilter === "ALL" || challenge.status === statusFilter;
      const searchable = `${challenge.title} ${challenge.department} ${challenge.location}`.toLowerCase();
      return matchesStatus && (!query || searchable.includes(query));
    });
  }, [challenges, search, statusFilter]);

  function openDetails(challengeId: number) {
    onSelectChallenge(challengeId);
    onNavigate("challenge-output", { challengeId });
  }

  function discoverStartups(challengeId: number) {
    onSelectChallenge(challengeId);
    onNavigate("startup-discovery", { challengeId, directoryMode: false });
  }

  async function deleteDraft(challengeId: number) {
    if (!window.confirm("Delete this challenge?")) return;
    setDeletingId(challengeId);
    setError("");
    try {
      await api(`/api/challenges/${challengeId}`, { method: "DELETE" });
      setChallenges((currentChallenges) => currentChallenges.filter((challenge) => challenge.id !== challengeId));
    } catch {
      setError("Challenge could not be deleted.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="gi-page">
      <BackButton onNavigate={onNavigate} screen="dashboard" />
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 16, paddingBottom: 18, borderBottom: "1px solid var(--gi-border)", marginBottom: 20, flexWrap: "wrap" }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 600, color: "#0F172A", margin: 0 }}>Challenges</h1>
          <p style={{ fontSize: 13.5, color: "#475569", margin: "4px 0 0" }}>Manage government problem statements, readiness approvals, and startup matching.</p>
        </div>
        <button onClick={() => onNavigate("create-challenge")} className="gi-btn-primary">
          + New Challenge
        </button>
      </div>

      {/* Filter Toolbar */}
      <div style={{ display: "flex", gap: 12, alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", marginBottom: 16 }}>
        <div style={{ display: "flex", gap: 4, flexWrap: "wrap", background: "#F1F5F9", padding: 3, borderRadius: 6, border: "1px solid var(--gi-border)" }}>
          {filters.map((filter) => (
            <button
              key={filter.value}
              onClick={() => setStatusFilter(filter.value)}
              style={{
                padding: "5px 11px",
                borderRadius: 4,
                border: "none",
                background: statusFilter === filter.value ? "#FFFFFF" : "transparent",
                boxShadow: statusFilter === filter.value ? "0 1px 2px rgba(15,23,42,0.06)" : "none",
                color: statusFilter === filter.value ? "#0F172A" : "#475569",
                fontSize: 12.5,
                fontWeight: statusFilter === filter.value ? 600 : 500,
                cursor: "pointer",
              }}
            >
              {filter.label}
            </button>
          ))}
        </div>
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Filter by title, department, or city..."
          aria-label="Search challenges"
          style={{ width: "min(100%, 280px)", padding: "7px 12px", border: "1px solid var(--gi-border-strong)", borderRadius: 6, fontSize: 13, color: "#0F172A", background: "#FFFFFF" }}
        />
      </div>

      {loading && (
        <div className="gi-panel" style={{ padding: 28, color: "#64748B", fontSize: 13 }}>
          Loading challenges...
        </div>
      )}

      {!loading && error && (
        <div className="gi-panel" style={{ padding: 28, textAlign: "center" }}>
          <div style={{ color: "#991B1B", fontSize: 13.5, marginBottom: 14 }}>{error}</div>
          <button onClick={loadChallenges} className="gi-btn-primary">Retry</button>
        </div>
      )}

      {!loading && !error && filteredChallenges.length === 0 && (
        <div className="gi-panel" style={{ padding: 40, textAlign: "center" }}>
          <div style={{ fontSize: 15, fontWeight: 600, color: "#0F172A", marginBottom: 4 }}>No challenges match your filter</div>
          <div style={{ fontSize: 13, color: "#64748B" }}>Try clearing your search query or switching status tabs.</div>
        </div>
      )}

      {!loading && !error && filteredChallenges.length > 0 && (
        <div className="gi-panel" style={{ overflow: "hidden" }}>
          {filteredChallenges.map((challenge, idx) => (
            <article
              key={challenge.id}
              style={{
                padding: "16px 20px",
                borderBottom: idx < filteredChallenges.length - 1 ? "1px solid #F1F5F9" : "none",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 20,
                flexWrap: "wrap",
              }}
            >
              <div style={{ minWidth: 260, flex: 1 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 4 }}>
                  <h2 style={{ fontSize: 15, fontWeight: 600, color: "#0F172A", margin: 0 }}>{challenge.title}</h2>
                  <span className="gi-tag" style={statusTagStyle(challenge.status)}>{formatStatus(challenge.status)}</span>
                </div>
                <div style={{ fontSize: 12.5, color: "#475569", display: "flex", gap: 14, flexWrap: "wrap" }}>
                  <span>{challenge.department}</span>
                  <span>· {challenge.location}</span>
                  <span className="gi-mono">· ₹{(challenge.budget / 100000).toLocaleString("en-IN")}L</span>
                  <span className="gi-mono">· {formatDuration(challenge.pilot_duration)}</span>
                  <span className="gi-mono">· {challenge.pilot_count ?? 0} pilot{challenge.pilot_count === 1 ? "" : "s"}</span>
                </div>
              </div>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button onClick={() => openDetails(challenge.id)} className="gi-btn-secondary" style={{ padding: "7px 12px", fontSize: 12.5 }}>
                  Details
                </button>
                {canDiscover(challenge.status) && (
                  <button onClick={() => discoverStartups(challenge.id)} className="gi-btn-primary" style={{ padding: "7px 13px", fontSize: 12.5 }}>
                    Discover Startups
                  </button>
                )}
                {(challenge.status === "DRAFT" || (challenge.status === "PUBLISHED" && challenge.pilot_duration <= 7)) && (
                  <button
                    onClick={() => deleteDraft(challenge.id)}
                    disabled={deletingId === challenge.id}
                    style={{ background: "#FEF2F2", color: "#991B1B", border: "1px solid #FECACA", borderRadius: 6, padding: "7px 11px", fontSize: 12.5, fontWeight: 500, cursor: "pointer" }}
                  >
                    {deletingId === challenge.id ? "Deleting..." : challenge.status === "DRAFT" ? "Delete" : "Remove"}
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

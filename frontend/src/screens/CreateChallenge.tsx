import { useState } from "react";
import { Screen } from "../App";
import { api } from "../lib/api";

const S = {
  page: { padding: "32px 32px", minHeight: "100%" } as React.CSSProperties,
  card: { background: "#fff", borderRadius: 12, border: "1px solid #E5E7EB", boxShadow: "0 1px 4px rgba(0,0,0,0.05)" } as React.CSSProperties,
  label: { fontSize: 13, fontWeight: 600, color: "#374151", marginBottom: 6, display: "block" } as React.CSSProperties,
  input: { width: "100%", padding: "10px 14px", border: "1px solid #E5E7EB", borderRadius: 8, fontSize: 14, color: "#111827", fontFamily: "'Inter', sans-serif", outline: "none", background: "#fff" } as React.CSSProperties,
};

interface Props { onNavigate: (s: Screen) => void; onSelectChallenge: (challengeId: number) => void; }

export default function CreateChallenge({ onNavigate, onSelectChallenge }: Props) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [department, setDepartment] = useState("");
  const [location, setLocation] = useState("");
  const [outcome, setOutcome] = useState("");
  const [budget, setBudget] = useState("");
  const [duration, setDuration] = useState("");
  const availableTags = [
    "Smart Cities", "Waste Management", "AI/ML", "IoT", "Route Optimization",
    "Clean Energy", "Water Management", "Public Health", "Transport & Mobility", "Citizen Services",
    "Climate Action", "Data Analytics", "Computer Vision", "Geospatial Technology", "Automation",
    "Digital Governance", "Public Safety", "Agriculture", "Sustainability", "Infrastructure",
  ];
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const stages = ["Problem Definition", "Challenge Design", "AI Generation", "Review & Publish"];

  function buildInput() {
    return { title, problem_description: description, department, location, expected_outcome: outcome, budget: Number(budget.replace(/,/g, "")), pilot_duration: Number(duration) };
  }

  async function generateChallenge() {
    setSubmitting(true);
    setError("");
    try {
      const input = buildInput();
      const analysis = await api<{ objectives?: string[]; suggested_kpis: { name: string; description?: string; direction?: string; unit?: string; baseline?: number | null; target?: number | null; measurement_method?: string; time_period?: string; approved?: boolean }[] }>("/api/challenges/analyze", { method: "POST", body: JSON.stringify(input) });
      const challenge = await api<{ id: number }>("/api/challenges", { method: "POST", body: JSON.stringify({ ...input, objectives: (analysis.objectives || []).join(" "), kpis: analysis.suggested_kpis, ai_generated: true }) });
      onSelectChallenge(challenge.id);
      onNavigate("ai-processing");
    } catch {
      setError("Challenge could not be created. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function saveDraft() {
    setSubmitting(true);
    setError("");
    try {
      const challenge = await api<{ id: number }>("/api/challenges", { method: "POST", body: JSON.stringify({ ...buildInput(), objectives: "", kpis: [], ai_generated: false }) });
      onSelectChallenge(challenge.id);
      onNavigate("readiness-check");
    } catch {
      setError("Draft could not be saved. Please check the required fields.");
    } finally {
      setSubmitting(false);
    }
  }

  function toggleTag(tag: string) {
    setSelectedTags((currentTags) => currentTags.includes(tag)
      ? currentTags.filter((selectedTag) => selectedTag !== tag)
      : [...currentTags, tag]);
  }

  return (
    <div style={S.page}>
      <div style={{ marginBottom: 24 }}>
        <div style={{ fontSize: 13, color: "#6B7280", marginBottom: 4 }}>Challenges → Create New</div>
        <h1 style={{ fontSize: 24, fontWeight: 700, color: "#111827", margin: 0 }}>Create Challenge</h1>
        <p style={{ fontSize: 14, color: "#6B7280", margin: "4px 0 0" }}>Define your problem and let AI craft the perfect innovation challenge</p>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 300px", gap: 24 }}>
        {/* Form */}
        <div style={{ ...S.card, padding: 32 }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: "#111827", marginBottom: 24 }}>Problem Input</div>

          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <div>
              <label style={S.label}>Problem Title *</label>
              <input style={S.input} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Enter a clear, concise problem title"/>
            </div>

            <div>
              <label style={S.label}>Problem Description *</label>
              <textarea style={{ ...S.input, height: 100, resize: "none", lineHeight: 1.5 }} value={description} onChange={(event) => setDescription(event.target.value)}/>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              <div>
                <label style={S.label}>Department *</label>
                <input style={S.input} value={department} onChange={(event) => setDepartment(event.target.value)} placeholder="Enter department name" />
              </div>
              <div>
                <label style={S.label}>Location *</label>
                <input style={S.input} value={location} onChange={(event) => setLocation(event.target.value)}/>
              </div>
            </div>

            <div>
              <label style={S.label}>Expected Outcome *</label>
              <textarea style={{ ...S.input, height: 80, resize: "none", lineHeight: 1.5 }} value={outcome} onChange={(event) => setOutcome(event.target.value)}/>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              <div>
                <label style={S.label}>Budget (INR) *</label>
                <div style={{ position: "relative" }}>
                  <span style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", color: "#6B7280", fontSize: 14 }}>₹</span>
                  <input style={{ ...S.input, paddingLeft: 28 }} value={budget} onChange={(event) => setBudget(event.target.value)}/>
                </div>
              </div>
              <div>
                <label style={S.label}>Pilot Duration *</label>
                <select style={{ ...S.input, cursor: "pointer" }} value={duration} onChange={(event) => setDuration(event.target.value)}>
                  <option value="" disabled>Select duration</option>
                  <option value="90">3 Months</option>
                  <option value="180">6 Months</option>
                  <option value="270">9 Months</option>
                  <option value="365">12 Months</option>
                </select>
              </div>
            </div>

            <div>
              <label style={S.label}>Additional Tags</label>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                {availableTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag)}
                    aria-pressed={selectedTags.includes(tag)}
                    style={{
                      fontSize: 12,
                      background: selectedTags.includes(tag) ? "#EEF0FF" : "#F3F4F6",
                      color: selectedTags.includes(tag) ? "#5B4DFF" : "#6B7280",
                      padding: "5px 12px",
                      borderRadius: 99,
                      border: selectedTags.includes(tag) ? "1px solid #C7C0FF" : "1px solid transparent",
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    {selectedTags.includes(tag) ? "✓ " : "+ "}{tag}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div style={{ marginTop: 32, display: "flex", gap: 12 }}>
            <button
              onClick={generateChallenge}
              disabled={submitting}
              style={{
                background: "#5B4DFF", color: "#fff", border: "none", borderRadius: 8,
                padding: "12px 28px", fontSize: 14, fontWeight: 700, cursor: "pointer",
                fontFamily: "'Inter', sans-serif", display: "flex", alignItems: "center", gap: 8,
              }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 2a10 10 0 1 0 10 10"/><path d="M12 8v4l3 3"/><circle cx="18" cy="6" r="3"/></svg>
              {submitting ? "Saving Challenge..." : "Generate Challenge with AI"}
            </button>
            <button onClick={saveDraft} disabled={submitting} style={{ background: "#F3F4F6", color: "#374151", border: "none", borderRadius: 8, padding: "12px 20px", fontSize: 14, fontWeight: 600, cursor: "pointer", fontFamily: "'Inter', sans-serif" }}>
              Save Draft
            </button>
            {error && <div style={{ color: "#B91C1C", fontSize: 12, alignSelf: "center" }}>{error}</div>}
          </div>
        </div>

        {/* Stepper */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ ...S.card, padding: 24 }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: "#111827", marginBottom: 20 }}>Creation Steps</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
              {stages.map((stage, i) => (
                <div key={stage} style={{ display: "flex", gap: 12 }}>
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                    <div style={{
                      width: 32, height: 32, borderRadius: "50%",
                      background: i === 0 ? "#5B4DFF" : "#F3F4F6",
                      border: i === 0 ? "none" : "2px solid #E5E7EB",
                      display: "flex", alignItems: "center", justifyContent: "center",
                      fontSize: 13, fontWeight: 700,
                      color: i === 0 ? "#fff" : "#9CA3AF",
                      flexShrink: 0,
                    }}>
                      {i + 1}
                    </div>
                    {i < stages.length - 1 && <div style={{ width: 2, flex: 1, background: "#E5E7EB", minHeight: 32, margin: "4px 0" }}/>}
                  </div>
                  <div style={{ paddingTop: 6, paddingBottom: 20 }}>
                    <div style={{ fontSize: 13, fontWeight: i === 0 ? 700 : 500, color: i === 0 ? "#111827" : "#9CA3AF" }}>{stage}</div>
                    {i === 0 && <div style={{ fontSize: 12, color: "#6B7280", marginTop: 2 }}>Fill in problem details</div>}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div style={{ ...S.card, padding: 20, background: "#EEF0FF", borderColor: "#C7C0FF" }}>
            <div style={{ display: "flex", gap: 10, marginBottom: 10 }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#5B4DFF" strokeWidth="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
              <span style={{ fontSize: 13, fontWeight: 700, color: "#5B4DFF" }}>AI Tip</span>
            </div>
            <p style={{ fontSize: 12, color: "#4C3FCC", lineHeight: 1.6, margin: 0 }}>
              The more specific your problem description and expected outcomes, the better the AI can craft a targeted innovation challenge and match relevant startups.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

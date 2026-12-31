import { useState } from "react";
import { ApiError, api, waitForBackend } from "../lib/api";
import type { Role } from "../App";

type User = { id: number; full_name: string; email: string; role: Role };

interface Props {
  onAuthenticated: (user: User, token: string) => void;
  initialMessage?: string;
}

export default function AuthScreen({ onAuthenticated, initialMessage = "" }: Props) {
  const [mode, setMode] = useState<"login" | "forgot" | "reset">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(initialMessage);
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (mode === "login") {
      if (!email.trim()) { setError("Please enter your email."); return; }
      if (!password) { setError("Please enter your password."); return; }
    }
    if (mode === "forgot" && !email.trim()) { setError("Please enter your email."); return; }
    if (mode === "reset" && !resetToken.trim()) { setError("Please enter your reset token."); return; }
    setSubmitting(true);
    try {
      if (mode === "forgot") {
        const response = await api<{ message: string; reset_token?: string }>("/api/auth/forgot-password", { method: "POST", body: JSON.stringify({ email }) });
        setMessage(response.message);
        if (response.reset_token) {
          setResetToken(response.reset_token);
          setMode("reset");
        }
      } else if (mode === "reset") {
        await api("/api/auth/reset-password", { method: "POST", body: JSON.stringify({ token: resetToken, password }) });
        setMessage("Password updated. You can now sign in.");
        setMode("login");
      } else {
        setMessage("Connecting to GOVINNOVATE server...");
        await waitForBackend();
        const response = await api<{ user: User; token: string }>("/api/auth/login", { method: "POST", body: JSON.stringify({ email: email.trim(), password }) });
        onAuthenticated(response.user, response.token);
      }
    } catch (requestError) {
      if (requestError instanceof ApiError && requestError.status === 0) setError("Unable to connect to the GOVINNOVATE server. Please make sure the application server is running.");
      else if (requestError instanceof ApiError && requestError.status === 401) setError("Invalid email or password.");
      else if (requestError instanceof ApiError && requestError.status === 403) setError("Your account does not have permission to access this application.");
      else if (requestError instanceof ApiError && requestError.status === 429) setError(requestError.message || "Too many login attempts. Please wait and try again.");
      else if (requestError instanceof ApiError && requestError.status >= 500) setError("Something went wrong on the server. Please try again.");
      else setError("Authentication failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const isForgot = mode === "forgot";
  const isReset = mode === "reset";

  return (
    <main style={{ minHeight: "100vh", display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", padding: "32px 20px", background: "#F6F8FB" }}>
      <div style={{ width: "100%", maxWidth: 420 }}>
        {/* Header Wordmark */}
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 24 }}>
          <div style={{ width: 32, height: 32, borderRadius: 6, display: "grid", placeItems: "center", background: "#2563EB", color: "#FFFFFF", fontSize: 15, fontWeight: 700 }}>
            G
          </div>
          <div>
            <div style={{ color: "#0F172A", fontSize: 15, fontWeight: 700, letterSpacing: "-0.01em" }}>GOVINNOVATE</div>
            <div style={{ color: "#64748B", fontSize: 12 }}>Civic Pilot & Procurement Operations</div>
          </div>
        </div>

        {/* Auth Panel */}
        <section className="gi-panel" style={{ padding: "32px 28px" }}>
          <h1 style={{ margin: "0 0 6px", color: "#0F172A", fontSize: 21, fontWeight: 600 }}>
            {isForgot ? "Reset access" : isReset ? "Choose a new password" : "Sign in to workspace"}
          </h1>
          <p style={{ margin: "0 0 22px", color: "#475569", fontSize: 13.5, lineHeight: 1.5 }}>
            {isForgot ? "Enter your official email to receive reset instructions." : isReset ? "Enter your reset token and choose a new password." : "Enter your government officer or pilot coordinator credentials."}
          </p>

          <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 15 }}>
            {isReset && (
              <label style={labelStyle}>
                Reset token
                <input required value={resetToken} onChange={(event) => setResetToken(event.target.value)} style={inputStyle} />
              </label>
            )}
            {!isReset && (
              <label style={labelStyle}>
                Email address
                <input required type="email" placeholder="gov.officer1@govinnovate.demo" value={email} onChange={(event) => setEmail(event.target.value)} style={inputStyle} />
              </label>
            )}
            {(!isForgot || isReset) && (
              <label style={labelStyle}>
                Password
                <div style={{ position: "relative" }}>
                  <input required minLength={8} type={showPassword ? "text" : "password"} value={password} onChange={(event) => setPassword(event.target.value)} style={{ ...inputStyle, paddingRight: 64 }} />
                  <button type="button" onClick={() => setShowPassword((value) => !value)} style={passwordButton}>{showPassword ? "Hide" : "Show"}</button>
                </div>
              </label>
            )}

            {error && <div role="alert" style={{ color: "#991B1B", background: "#FEF2F2", border: "1px solid #FECACA", borderRadius: 6, padding: "9px 11px", fontSize: 12.5 }}>{error}</div>}
            {message && <div role="status" style={{ color: "#166534", background: "#F0FDF4", border: "1px solid #BBF7D0", borderRadius: 6, padding: "9px 11px", fontSize: 12.5 }}>{message}</div>}

            <button disabled={submitting} type="submit" className="gi-btn-primary" style={{ padding: "10px 16px", fontSize: 13.5, marginTop: 4 }}>
              {submitting ? "Signing in..." : isForgot ? "Send reset instructions" : isReset ? "Update password" : "Sign in"}
            </button>
          </form>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 20, paddingTop: 16, borderTop: "1px solid #E2E8F0", fontSize: 12.5 }}>
            {!isForgot && !isReset && <button onClick={() => setMode("forgot")} style={linkStyle}>Forgot password?</button>}
            {(isForgot || isReset) && <button onClick={() => setMode("login")} style={linkStyle}>Back to sign in</button>}
            {!isForgot && !isReset && (
              <a href="/demo" style={{ ...linkStyle, textDecoration: "none" }}>Open read-only demo →</a>
            )}
          </div>
        </section>

        <p style={{ marginTop: 16, fontSize: 12, color: "#64748B", textAlign: "center" }}>
          Authorized access only. All pilot evaluations and procurement decisions are logged.
        </p>
      </div>
    </main>
  );
}

const labelStyle: React.CSSProperties = {
  color: "#0F172A",
  fontSize: 12.5,
  fontWeight: 500,
};

const inputStyle: React.CSSProperties = {
  display: "block",
  width: "100%",
  marginTop: 6,
  border: "1px solid #CBD5E1",
  borderRadius: 6,
  padding: "9px 11px",
  color: "#0F172A",
  background: "#FFFFFF",
  fontSize: 13.5,
};

const passwordButton: React.CSSProperties = {
  position: "absolute",
  right: 8,
  top: 8,
  border: 0,
  background: "transparent",
  color: "#2563EB",
  fontSize: 11.5,
  fontWeight: 600,
  cursor: "pointer",
};

const linkStyle: React.CSSProperties = {
  border: 0,
  background: "transparent",
  padding: 0,
  color: "#2563EB",
  cursor: "pointer",
  fontWeight: 500,
};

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
      else if (requestError instanceof ApiError && requestError.status >= 500) setError("Something went wrong on the server. Please try again.");
      else setError("Authentication failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const isForgot = mode === "forgot";
  const isReset = mode === "reset";
  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, background: "#F5F6FA" }}>
      <section style={{ width: "100%", maxWidth: 430, background: "#fff", border: "1px solid #E5E7EB", borderRadius: 12, padding: 36, boxShadow: "0 12px 36px rgba(17,24,39,0.08)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 30 }}>
          <div style={{ width: 42, height: 42, borderRadius: 10, display: "grid", placeItems: "center", background: "#5B4DFF", color: "#fff", fontSize: 22, fontWeight: 800 }}>G</div>
          <div><div style={{ color: "#111827", fontWeight: 800, letterSpacing: 0.5 }}>GOVINNOVATE</div><div style={{ color: "#6B7280", fontSize: 12 }}>Government Innovation Platform</div></div>
        </div>
        <h1 style={{ margin: "0 0 6px", color: "#111827", fontSize: 24 }}>{isForgot ? "Reset access" : isReset ? "Choose a new password" : "Welcome back"}</h1>
        <p style={{ margin: "0 0 24px", color: "#6B7280", fontSize: 14 }}>{isForgot ? "Enter your email to receive reset instructions." : isReset ? "Enter the reset token and a new password." : "Sign in to continue to your workspace."}</p>
        <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {isReset && <label style={{ color: "#374151", fontSize: 13, fontWeight: 600 }}>Reset token<input required value={resetToken} onChange={(event) => setResetToken(event.target.value)} style={inputStyle} /></label>}
          {!isReset && <label style={{ color: "#374151", fontSize: 13, fontWeight: 600 }}>Email<input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} style={inputStyle} /></label>}
          {(!isForgot || isReset) && <label style={{ color: "#374151", fontSize: 13, fontWeight: 600 }}>Password<div style={{ position: "relative" }}><input required minLength={8} type={showPassword ? "text" : "password"} value={password} onChange={(event) => setPassword(event.target.value)} style={{ ...inputStyle, paddingRight: 72 }} /><button type="button" onClick={() => setShowPassword((value) => !value)} style={passwordButton}>{showPassword ? "Hide" : "Show"}</button></div></label>}
          {error && <div role="alert" style={{ color: "#B91C1C", background: "#FFF1F2", border: "1px solid #FECDD3", borderRadius: 6, padding: 10, fontSize: 12 }}>{error}</div>}
          {message && <div role="status" style={{ color: "#047857", background: "#ECFDF5", border: "1px solid #A7F3D0", borderRadius: 6, padding: 10, fontSize: 12 }}>{message}</div>}
          <button disabled={submitting} type="submit" style={{ border: 0, borderRadius: 8, background: submitting ? "#A5B4FC" : "#5B4DFF", color: "#fff", padding: "12px 16px", fontWeight: 700, cursor: submitting ? "wait" : "pointer" }}>{submitting ? "Signing in..." : isForgot ? "Send reset instructions" : isReset ? "Update password" : "Sign in"}</button>
        </form>
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 20, fontSize: 12 }}>
          {!isForgot && !isReset && <button onClick={() => setMode("forgot")} style={linkStyle}>Forgot password?</button>}
          {(isForgot || isReset) && <button onClick={() => setMode("login")} style={linkStyle}>Back to sign in</button>}
          {!isForgot && !isReset && <a href="/demo" style={{ ...linkStyle, textDecoration: "none" }}>Open read-only demo</a>}
        </div>
      </section>
    </main>
  );
}

const inputStyle: React.CSSProperties = { display: "block", width: "100%", marginTop: 7, border: "1px solid #D1D5DB", borderRadius: 7, padding: "10px 11px", color: "#111827", background: "#fff", fontSize: 14 };
const passwordButton: React.CSSProperties = { position: "absolute", right: 8, top: 8, border: 0, background: "transparent", color: "#5B4DFF", fontSize: 11, fontWeight: 700, cursor: "pointer" };
const linkStyle: React.CSSProperties = { border: 0, background: "transparent", padding: 0, color: "#5B4DFF", cursor: "pointer", fontWeight: 700 };
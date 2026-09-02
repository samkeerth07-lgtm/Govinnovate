import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { spawn } from "node:child_process";
import process from "node:process";

const frontendRoot = resolve(import.meta.dirname, "..");
const backendRoot = resolve(frontendRoot, "..", "backend");
const python = existsSync(resolve(backendRoot, "venv", "Scripts", "python.exe"))
  ? resolve(backendRoot, "venv", "Scripts", "python.exe")
  : "python";
const backend = spawn(python, ["-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000", "--reload"], {
  cwd: backendRoot,
  stdio: "inherit",
  windowsHide: false,
});

function stopBackend() {
  if (!backend.killed) backend.kill();
}

process.once("SIGINT", () => { stopBackend(); process.exit(130); });
process.once("SIGTERM", () => { stopBackend(); process.exit(143); });

async function waitForBackend() {
  const healthUrl = "http://127.0.0.1:8000/health";
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    if (backend.exitCode !== null) throw new Error("Backend exited before it became ready.");
    try {
      const response = await fetch(healthUrl, { signal: AbortSignal.timeout(1000) });
      if (response.ok) return;
    } catch {
      // Keep polling while Uvicorn imports the application and opens its port.
    }
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 250));
  }
  throw new Error(`Backend did not become ready at ${healthUrl} within 30 seconds.`);
}

try {
  console.log("Waiting for GOVINNOVATE backend readiness...");
  await waitForBackend();
  console.log("Backend ready. Starting frontend...");
  const frontendCommand = process.platform === "win32" ? "npm.cmd" : "npm";
  const frontend = spawn(frontendCommand, ["run", "dev:frontend"], {
    cwd: frontendRoot,
    stdio: "inherit",
    windowsHide: false,
    shell: process.platform === "win32",
  });
  frontend.once("exit", (code) => {
    stopBackend();
    process.exit(code ?? 0);
  });
} catch (error) {
  stopBackend();
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}

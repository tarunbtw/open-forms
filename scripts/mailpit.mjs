import { existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const local = fileURLToPath(new URL("../.local/mailpit", import.meta.url));
const server = spawn(
  existsSync(local) ? local : "mailpit",
  [
    "--disable-version-check",
    "--smtp",
    "127.0.0.1:1025",
    "--listen",
    "127.0.0.1:8025",
  ],
  { stdio: "inherit" },
);
server.on("error", () => {
  console.error(
    "Cannot start Mailpit. Install the mailpit CLI or put its executable in .local/mailpit.",
  );
  process.exitCode = 1;
});
server.on("exit", (code) => {
  process.exitCode = code ?? 0;
});

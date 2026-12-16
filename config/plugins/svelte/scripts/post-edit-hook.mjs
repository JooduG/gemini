import fs from "node:fs";
import { getSvelteExtension, scanSource } from "./lib/rules-engine.mjs";

try {
  const raw = fs.readFileSync(0, "utf8").replace(/^\uFEFF/, "");
  const payload = JSON.parse(raw);
  const targetPath = payload?.toolCall?.args?.Path || payload?.toolCall?.args?.TargetFile || "";
  const ext = getSvelteExtension(targetPath);

  if (payload?.error || !ext || !fs.existsSync(targetPath)) {
    process.stdout.write("{}");
    process.exit(0);
  }

  const findings = scanSource(fs.readFileSync(targetPath, "utf8"), targetPath).filter((f) => f.severity === "ERROR");
  if (findings.length === 0) {
    process.stdout.write("{}");
  } else {
    const details = findings.map((f) => `- [${f.id}] line ${f.line}: ${f.message} ${f.remediation}`).join("\n");
    process.stdout.write(
      JSON.stringify({
        overwriteResult: `Edit applied, but Svelte 5 post-edit audit detected errors in ${targetPath}:\n${details}\nFix these before proceeding.`,
      })
    );
  }
} catch {
  process.stdout.write("{}");
}

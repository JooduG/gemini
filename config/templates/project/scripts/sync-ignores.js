/**
 * scripts/sync-ignores.js
 * Standalone diff-then-write ignore fan-out from ignores.master.json into
 * .gitignore, .antigravityignore, .prettierignore, .stylelintignore,
 * .markdownlintignore, .aislopignore, tsconfig.json, and eslint.config.js.
 */

import fs from "node:fs";
import path from "node:path";

export function write_if_changed(file_path, next_content, label) {
  let prev_content;
  try {
    prev_content = fs.readFileSync(file_path, "utf8");
  } catch {
    prev_content = null;
  }
  if (prev_content === next_content) {
    console.log(`Skipped ${label} (unchanged)`);
    return false;
  }
  fs.writeFileSync(file_path, next_content, "utf8");
  console.log(`Synced ${label}`);
  return true;
}

function dedupe(items) {
  return [...new Set(items.filter(Boolean))];
}

function render_ignore_file(header, patterns) {
  return `# ${header}\n# Generated from ignores.master.json — run npm run sync:ignores to update.\n\n${dedupe(patterns).join("\n")}\n`;
}

export function sync_workspace(root_directory = process.cwd()) {
  const master_path = path.join(root_directory, "ignores.master.json");
  if (!fs.existsSync(master_path)) {
    console.error("ignores.master.json not found. Aborting sync.");
    return { written: 0, skipped: 0 };
  }

  const master = JSON.parse(fs.readFileSync(master_path, "utf8"));
  const common = master.common || [];
  let written = 0;
  let skipped = 0;
  const tally = (did_write) => {
    if (did_write) written += 1;
    else skipped += 1;
  };

  // Flat ignore files
  const targets = [
    [".gitignore", "Git Ignore", [...common, ...(master.gitignore || [])]],
    [".antigravityignore", "Antigravity Ignore", [...common, ...(master.antigravityignore || [])]],
    [".prettierignore", "Prettier Ignore", [...common, ...(master.linters?.prettier || [])]],
    [".stylelintignore", "Stylelint Ignore", [...common, ...(master.linters?.stylelint || [])]],
    [".markdownlintignore", "Markdownlint Ignore", [...common, ...(master.linters?.markdownlint || [])]],
    [".aislopignore", "aislop Ignore", [...common, ...(master.linters?.aislop || [])]],
  ];

  for (const [filename, label, patterns] of targets) {
    tally(write_if_changed(path.join(root_directory, filename), render_ignore_file(label, patterns), filename));
  }

  // eslint.config.js marker block
  const eslint_path = path.join(root_directory, "eslint.config.js");
  if (fs.existsSync(eslint_path)) {
    const content = fs.readFileSync(eslint_path, "utf8");
    const start = "// @agent:ignore-start";
    const end = "// @agent:ignore-end";
    const start_idx = content.indexOf(start);
    const end_idx = content.indexOf(end);
    if (start_idx !== -1 && end_idx !== -1) {
      const ignores = dedupe([...common, ...(master.linters?.eslint || [])]);
      const updated =
        content.slice(0, start_idx + start.length) +
        `\n    ignores: ${JSON.stringify(ignores)},\n    ` +
        content.slice(end_idx);
      tally(write_if_changed(eslint_path, updated, "eslint.config.js"));
    }
  }

  // tsconfig.json exclude
  const tsconfig_path = path.join(root_directory, "tsconfig.json");
  if (fs.existsSync(tsconfig_path) && Array.isArray(master.tsconfig?.exclude)) {
    const parsed = JSON.parse(fs.readFileSync(tsconfig_path, "utf8"));
    parsed.exclude = dedupe(master.tsconfig.exclude);
    tally(write_if_changed(tsconfig_path, JSON.stringify(parsed, null, 2) + "\n", "tsconfig.json"));
  }

  console.log(`Done: ${written} written, ${skipped} unchanged.`);
  return { written, skipped };
}

if (import.meta.url === `file://${path.resolve(process.argv[1] || "").replace(/\\/g, "/")}` || process.argv[1]?.endsWith("sync-ignores.js")) {
  sync_workspace(process.argv[2] || process.cwd());
}

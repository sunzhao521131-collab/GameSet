#!/usr/bin/env node
// ca-extract-screenshots.mjs — write out the PNGs that `web_page_screenshot_take` returned inline
// in a ca-mcp-run.mjs session, and check each against the sha256 the tool recorded.
//
// Usage: node ca-extract-screenshots.mjs <run dir> <out dir>

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const [runDir, outDir] = process.argv.slice(2);
if (!runDir || !outDir) {
  console.error("usage: node ca-extract-screenshots.mjs <run dir> <out dir>");
  process.exit(2);
}
fs.mkdirSync(outDir, { recursive: true });

let written = 0;
for (const name of fs.readdirSync(runDir).filter((n) => n.endsWith("-web_page_screenshot_take.json")).sort()) {
  // The result is an evidence record; the tool's own payload (with the PNG) is under `result`.
  const record = JSON.parse(fs.readFileSync(path.join(runDir, name), "utf8")).result?.structuredContent;
  const shot = record?.result?.screenshot;
  if (!shot?.base64) {
    console.log(`${name}: no screenshot`);
    continue;
  }
  const buf = Buffer.from(shot.base64, "base64");
  const hash = crypto.createHash("sha256").update(buf).digest("hex");
  const file = path.join(outDir, name.replace(/\.json$/, ".png"));
  fs.writeFileSync(file, buf);
  written++;
  console.log(`${path.basename(file)}  ${buf.length} bytes  ${shot.width}x${shot.height}  sha256 ${hash === shot.sha256 ? "ok" : "MISMATCH"} ${hash.slice(0, 16)}…  evidence ${record.id}`);
}
console.log(`written: ${written}`);

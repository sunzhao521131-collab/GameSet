#!/usr/bin/env node
// ca-print-schemas.mjs — print the name, description and input schema of tools from a saved
// `list_tools` step (see ca-mcp-run.mjs), so calls.json files can be written against real params.
//
// Usage: node ca-print-schemas.mjs <run dir> [tool name ...]
// With no names, every tool is listed by name only.

import fs from "node:fs";
import path from "node:path";

const [runDir, ...names] = process.argv.slice(2);
if (!runDir) {
  console.error("usage: node ca-print-schemas.mjs <run dir> [tool name ...]");
  process.exit(2);
}
const file = fs.readdirSync(runDir).find((n) => n.endsWith("tools_list.json"));
if (!file) {
  console.error(`no *tools_list.json in ${runDir}`);
  process.exit(1);
}
const tools = JSON.parse(fs.readFileSync(path.join(runDir, file), "utf8")).result.tools;
console.log(`tools: ${tools.length}`);
for (const t of tools) {
  if (names.length && !names.includes(t.name)) continue;
  if (!names.length) {
    console.log(`  ${t.name}`);
    continue;
  }
  console.log(`\n### ${t.name}${t.title ? " — " + t.title : ""}`);
  if (t.description) console.log(t.description.slice(0, 900));
  console.log("schema: " + JSON.stringify(t.inputSchema));
}

#!/usr/bin/env node
// ca-mcp-run.mjs — run a list of Craft Anything tool calls inside ONE MCP session (stdio).
//
// Why this exists: every `craft-anything-cli <tool>` run is a session of its own and closes the
// browser when it ends, so `web_site_open` → `web_site_capture` → … have to share a session
// (the tool's own docs call this out as #153). This script speaks the server's protocol
// (newline-delimited JSON-RPC 2.0 over stdio) and runs the steps one after another.
//
// Usage:
//   node ca-mcp-run.mjs <craft-anything-cli.exe> <calls.json> --out <dir> [--timeout <secs>] [-- <cli args>]
//
// calls.json is an array of steps, run in order:
//   { "toolsets": true }                              list toolsets
//   { "enable": "browser" }                           enable a toolset ("all" for every one)
//   { "list_tools": true }                            tools/list, with every tool's schema
//   { "call": "web_site_open", "arguments": { ... } }  tools/call
//   { "pause_ms": 3000 }                              wait before the next step
//
// Every result is saved to <out>/<nn>-<name>.json; all traffic is logged to <out>/session.log.
// Exit code 0 when every step answered (even with a tool error, which is reported per step), 1 when
// the server could not be started or a step timed out.

import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import fs from "node:fs";
import path from "node:path";

const [exe, callsFile, ...rest] = process.argv.slice(2);
if (!exe || !callsFile) {
  console.error("usage: node ca-mcp-run.mjs <craft-anything-cli.exe> <calls.json> --out <dir> [--timeout <secs>] [-- <cli args>]");
  process.exit(2);
}

const opt = (name, fallback) => {
  const i = rest.indexOf(name);
  return i === -1 || rest[i] === "--" ? fallback : rest[i + 1];
};
const sep = rest.indexOf("--");
const cliArgs = sep === -1 ? [] : rest.slice(sep + 1);
const outDir = path.resolve(opt("--out", path.join(path.dirname(callsFile), "out")));
const stepTimeoutMs = Number(opt("--timeout", "1200")) * 1000;
fs.mkdirSync(outDir, { recursive: true });

const steps = JSON.parse(fs.readFileSync(callsFile, "utf8"));
if (!Array.isArray(steps)) {
  console.error("calls.json must be an array of steps");
  process.exit(2);
}

const logPath = path.join(outDir, "session.log");
const logLine = (s) => fs.appendFileSync(logPath, s + "\n");

const child = spawn(exe, ["mcp", ...cliArgs], { stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
const rl = createInterface({ input: child.stdout });
const pending = new Map();
let nextId = 1;

child.stderr.on("data", (d) => {
  const text = d.toString().trimEnd();
  if (text) process.stderr.write(`[server] ${text}\n`);
});
child.on("exit", (code, signal) => {
  for (const { reject, name } of pending.values()) reject(new Error(`server exited (code ${code}, signal ${signal}) while "${name}" was running`));
  pending.clear();
});

rl.on("line", (line) => {
  if (!line.trim()) return;
  let msg;
  try {
    msg = JSON.parse(line);
  } catch {
    process.stderr.write(`[driver] non-JSON line from server: ${line.slice(0, 200)}\n`);
    return;
  }
  if (msg.id !== undefined && msg.id !== null && (msg.result !== undefined || msg.error !== undefined)) {
    const p = pending.get(msg.id);
    if (!p) return;
    pending.delete(msg.id);
    clearTimeout(p.timer);
    p.resolve(msg);
    return;
  }
  if (msg.method === "notifications/progress") {
    const { progress, message } = msg.params ?? {};
    process.stderr.write(`[progress] ${progress} ${message ?? ""}\n`);
    return;
  }
  logLine(JSON.stringify(msg));
});

const request = (method, params, timeoutMs) =>
  new Promise((resolve, reject) => {
    const id = nextId++;
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`"${method}" timed out after ${timeoutMs / 1000}s`));
    }, timeoutMs);
    pending.set(id, { resolve, reject, timer, name: method });
    const msg = { jsonrpc: "2.0", id, method, ...(params === undefined ? {} : { params }) };
    logLine(JSON.stringify(msg).slice(0, 4000));
    child.stdin.write(JSON.stringify(msg) + "\n");
  });

const notify = (method, params) => {
  const msg = { jsonrpc: "2.0", method, ...(params === undefined ? {} : { params }) };
  child.stdin.write(JSON.stringify(msg) + "\n");
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const preview = (value, max = 300) => {
  const s = typeof value === "string" ? value : JSON.stringify(value);
  return s.length > max ? s.slice(0, max) + "…" : s;
};

let failed = false;
const pad = (n) => String(n).padStart(2, "0");

try {
  const init = await request(
    "initialize",
    { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "gameset-driver", version: "0.1" } },
    60_000,
  );
  if (init.error) throw new Error(`initialize failed: ${JSON.stringify(init.error)}`);
  console.log(`server: ${JSON.stringify(init.result.serverInfo)} (protocol ${init.result.protocolVersion})`);
  notify("notifications/initialized");

  for (const [i, step] of steps.entries()) {
    const n = pad(i + 1);
    if (step.pause_ms) {
      console.log(`${n} pause ${step.pause_ms} ms`);
      await sleep(step.pause_ms);
      continue;
    }
    let name, method, params, timeoutMs = stepTimeoutMs;
    if (step.toolsets) {
      name = "list_toolsets";
      method = "tools/call";
      params = { name: "list_toolsets", arguments: {} };
    } else if (step.enable) {
      name = `enable_${step.enable}`;
      method = "tools/call";
      params = { name: "enable_toolset", arguments: { toolset: step.enable } };
    } else if (step.list_tools) {
      name = "tools_list";
      method = "tools/list";
    } else if (step.call) {
      name = step.call;
      method = "tools/call";
      params = { name: step.call, arguments: step.arguments ?? {}, _meta: { progressToken: `step-${i + 1}` } };
      if (step.timeout_secs) timeoutMs = step.timeout_secs * 1000;
    } else {
      throw new Error(`step ${i + 1} is not a recognised step: ${preview(step)}`);
    }
    const started = Date.now();
    let res;
    try {
      res = await request(method, params, timeoutMs);
    } catch (e) {
      failed = true;
      console.log(`${n} ${name} ✗ ${e.message}`);
      break;
    }
    const file = path.join(outDir, `${n}-${name}.json`);
    fs.writeFileSync(file, JSON.stringify(res, null, 2));
    const secs = ((Date.now() - started) / 1000).toFixed(1);
    if (res.error) {
      failed = true;
      console.log(`${n} ${name} ✗ rpc error ${res.error.code}: ${preview(res.error.message)} (${secs}s)`);
      continue;
    }
    if (method === "tools/list") {
      console.log(`${n} tools/list → ${res.result.tools.length} tools (${secs}s)`);
      continue;
    }
    const isError = res.result?.isError === true;
    const body = res.result?.structuredContent ?? res.result;
    const text = res.result?.content?.[0]?.text ?? "";
    console.log(`${n} ${name} ${isError ? "✗ tool error" : "✓"} ${text.length} chars (${secs}s)`);
    console.log(`   ${preview(isError ? text : summarize(body), 600)}`);
    if (isError) failed = true;
  }
} finally {
  child.stdin.end();
  await Promise.race([new Promise((r) => child.once("exit", r)), sleep(15_000)]);
  if (child.exitCode === null) child.kill();
}

process.exit(failed ? 1 : 0);

// A short, readable first look at a result; the full JSON is in the saved file.
function summarize(body) {
  if (!body || typeof body !== "object") return preview(body);
  const r = body.result ?? body;
  return preview(r, 600);
}

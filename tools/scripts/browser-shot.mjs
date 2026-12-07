#!/usr/bin/env node
// browser-shot.mjs — 用一个独立的临时无头 Chrome 打开网页、按步骤操作并截图，顺便收集控制台报错。
// 不碰你平时用的浏览器，也不占用 ZCode 自带的自动化浏览器（它同一时间只能有一个会话用）。
//
// 用法：
//   node tools/scripts/browser-shot.mjs --url <地址> --out <目录> [--size 1280x720]
//        [--wait "<JS 表达式，结果为真就开始>"] [--settle 800] [--chrome <chrome.exe>]
//        [--step "shot:名字"] [--step "click:CSS 选择器"] [--step "eval:JS 代码"] [--step "wait:毫秒"]
//        [--step "waitfor:JS 表达式"] ...
//
// waitfor 每 100 毫秒看一次表达式，结果为真才往下走，最多等 3 分钟。
//        [--logs [--log-prefix "前缀"]] [--angle swiftshader|d3d11|gl]
//        [--mobile [--dpr 2]] [--report <报告.json>]
//
// --step 按给出的顺序执行，可以写任意多个。截图存成 <目录>/<名字>.jpg。
// 页面上有 --wait 之后，默认等 load 事件；--settle 是开始操作前再额外等的时间。
// --logs 把页面里普通的 console 输出转出来（报错不管有没有它都会收集）。
// --mobile 打开移动端视口和触摸模拟；--report 把控制台报错、截图路径写成 JSON。
// --angle 是 WebGL 用的图形后端。默认 swiftshader（软件渲染，到处能跑，但帧率只有个位数）；
// 有显卡的 Windows 上写 d3d11，帧率才接近玩家看到的。

import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const index = args.indexOf(name);
  return index < 0 ? fallback : args[index + 1];
};
const steps = args.flatMap((value, index) => (value === "--step" ? [args[index + 1]] : []));

const url = flag("--url");
const outDir = flag("--out");
if (!url || !outDir) {
  console.error("用法: node tools/scripts/browser-shot.mjs --url <地址> --out <目录> [--step …]");
  process.exit(2);
}
const [width, height] = (flag("--size", "1280x720")).split("x").map(Number);
const mobile = args.includes("--mobile");
const dpr = Number(flag("--dpr", mobile ? "2" : "1"));
const reportPath = flag("--report", "");
const waitExpression = flag("--wait", "document.readyState === 'complete'");
const settle = Number(flag("--settle", "800"));
// --logs：转出页面里普通的 console 输出；--log-prefix "前缀"：只要以它开头的那些
const logs = args.includes("--logs");
const logPrefix = flag("--log-prefix", "");
const angle = flag("--angle", "swiftshader");

/** 按常见安装位置找 Chrome，找不到就报错 */
function findChrome() {
  const candidates = [
    flag("--chrome", ""),
    process.env.CHROME_PATH ?? "",
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/usr/bin/google-chrome",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ].filter(Boolean);
  const found = candidates.find((file) => fs.existsSync(file));
  if (!found) throw new Error("找不到 Chrome，用 --chrome 指定它的路径");
  return found;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** 一条连到 Chrome 调试端口的连接，按 id 把回复对回各自的请求 */
class Connection {
  constructor(socketUrl) {
    this.socket = new WebSocket(socketUrl);
    this.nextId = 0;
    this.pending = new Map();
    this.listeners = new Set();
  }

  async open() {
    await new Promise((resolve, reject) => {
      this.socket.addEventListener("open", resolve, { once: true });
      this.socket.addEventListener("error", () => reject(new Error(`连不上 ${this.socket.url}`)), { once: true });
    });
    this.socket.addEventListener("message", (event) => {
      const message = JSON.parse(event.data);
      const waiter = this.pending.get(message.id);
      if (waiter) {
        this.pending.delete(message.id);
        if (message.error) waiter.reject(new Error(message.error.message));
        else waiter.resolve(message.result);
      } else {
        for (const listener of this.listeners) listener(message);
      }
    });
  }

  send(method, params = {}, sessionId) {
    const id = ++this.nextId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.socket.send(JSON.stringify({ id, method, params, sessionId }));
    });
  }

  close() {
    this.socket.close();
  }
}

async function main() {
  fs.mkdirSync(outDir, { recursive: true });
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "gameset-chrome-"));
  const chrome = spawn(
    findChrome(),
    [
      "--headless=new",
      "--remote-debugging-port=0",
      `--user-data-dir=${profile}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-extensions",
      "--mute-audio",
      "--autoplay-policy=no-user-gesture-required",
      "--ignore-gpu-blocklist",
      // 无头模式下用软件渲染 WebGL
      `--use-angle=${angle}`,
      // 软件渲染要显式允许；用显卡时把它打开
      ...(angle === "swiftshader" ? ["--enable-unsafe-swiftshader"] : ["--enable-gpu"]),
      "--window-size=1280,720",
      "about:blank",
    ],
    { stdio: "ignore" },
  );

  // 端口号是 0 时，Chrome 会把实际端口和调试地址写进这个文件
  const portFile = path.join(profile, "DevToolsActivePort");
  for (let tries = 0; tries < 100 && !fs.existsSync(portFile); tries++) {
    await sleep(100);
  }
  if (!fs.existsSync(portFile)) throw new Error("Chrome 没有启动起来");
  const [port, route] = fs.readFileSync(portFile, "utf8").trim().split(/\r?\n/);

  const problems = [];
  const shotFiles = [];
  const connection = new Connection(`ws://127.0.0.1:${port}${route}`);
  await connection.open();
  try {
    const { targetId } = await connection.send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await connection.send("Target.attachToTarget", { targetId, flatten: true });
    const send = (method, params) => connection.send(method, params, sessionId);

    connection.listeners.add((message) => {
      if (message.sessionId !== sessionId) return;
      const { method, params } = message;
      if (method === "Runtime.exceptionThrown") {
        problems.push(`异常: ${params.exceptionDetails.exception?.description ?? params.exceptionDetails.text}`);
      } else if (method === "Runtime.consoleAPICalled" && params.type === "error") {
        problems.push(`console.error: ${params.args.map((arg) => arg.value ?? arg.description).join(" ")}`);
      } else if (method === "Runtime.consoleAPICalled" && params.type !== "error") {
        // --logs：把页面里普通的 console 输出也转出来，机器人试玩的报告靠它带回来
        const text = params.args.map((arg) => arg.value ?? arg.description ?? "").join(" ");
        if (logs && (!logPrefix || text.startsWith(logPrefix))) console.log(`[page] ${text}`);
        if (params.type === "warning" || params.type === "assert") problems.push(`console.${params.type}: ${text}`);
      } else if (method === "Network.responseReceived" && params.response.status >= 400) {
        problems.push(`HTTP ${params.response.status}: ${params.response.url}`);
      } else if (method === "Network.loadingFailed" && !params.canceled) {
        problems.push(`加载失败: ${params.errorText}`);
      }
    });
    await send("Page.enable");
    await send("Runtime.enable");
    await send("Network.enable");
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: dpr, mobile });
    if (mobile) {
      await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
    }
    await send("Page.navigate", { url });

    const evaluate = async (expression) => {
      const { result, exceptionDetails } = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
      return result.value;
    };
    for (let tries = 0; !(await evaluate(waitExpression)); tries++) {
      if (tries > 150) throw new Error(`等不到 ${waitExpression}`);
      await sleep(200);
    }
    await sleep(settle);

    for (const step of steps) {
      const separator = step.indexOf(":");
      const [action, value] = [step.slice(0, separator), step.slice(separator + 1)];
      if (action === "shot") {
        const { data } = await send("Page.captureScreenshot", { format: "jpeg", quality: 84 });
        const file = path.join(outDir, `${value}.jpg`);
        fs.writeFileSync(file, Buffer.from(data, "base64"));
        shotFiles.push(file);
        console.log(`${file}  ${fs.statSync(file).size} bytes  ${width}x${height}`);
      } else if (action === "click") {
        await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(value)}); if (!el) throw new Error('找不到元素 ${value}'); el.click(); return true; })()`);
      } else if (action === "eval") {
        const output = await evaluate(value);
        if (output !== undefined) console.log(String(typeof output === "string" ? output : JSON.stringify(output)));
      } else if (action === "wait") {
        await sleep(Number(value));
      } else if (action === "waitfor") {
        for (let tries = 0; !(await evaluate(value)); tries++) {
          if (tries > 1800) throw new Error(`等不到 ${value}`);
          await sleep(100);
        }
        await sleep(150);
      } else {
        throw new Error(`不认识的步骤 ${step}`);
      }
    }
  } finally {
    if (reportPath) {
      fs.mkdirSync(path.dirname(reportPath), { recursive: true });
      fs.writeFileSync(
        reportPath,
        JSON.stringify({ url, width, height, mobile, screenshots: shotFiles, problems }, null, 2),
      );
    }
    await connection.send("Browser.close").catch(() => undefined);
    connection.close();
    // Browser.close 之后给它一点时间自己退出，没退就结束进程，再删掉临时目录
    await Promise.race([new Promise((resolve) => chrome.once("exit", resolve)), sleep(3000)]);
    if (chrome.exitCode === null) chrome.kill();
    await sleep(300);
    try {
      fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    } catch (error) {
      // Windows 上偶尔还有文件被占用。临时目录留在系统临时文件夹里无害，提醒一句就行
      console.error(`临时目录没删掉（可以手动删）：${profile}（${error.message}）`);
    }
  }

  if (problems.length > 0) {
    console.error(`页面报错 ${problems.length} 条：`);
    for (const problem of problems) console.error(`  ${problem}`);
    process.exit(1);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});

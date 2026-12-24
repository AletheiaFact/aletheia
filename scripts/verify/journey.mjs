// Runs one verification journey against a running Aletheia and writes its
// evidence. Start it through aletheia verify journey, which installs Playwright first.
//
//   aletheia verify journey <journey.mjs> [--task NAME | --out DIR] [--video] [--gif] [--headed]
//               [--base-url URL] [--viewport 1280x800] [--locale pt-BR]
//               [--shared]
//
// A journey file exports one async function that receives the helpers below
// and drives the app the way a user would:
//
//   export default async ({ page, expect, step, shot, field, login, logout, note, uid }) => {
//       await step("Open the home page", async () => {
//           await page.goto("/");
//           await expect(page).toHaveTitle(/AletheiaFact/);
//       });
//       await shot("home");
//   };
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";

const PW_HOME = process.env.VERIFY_PW_HOME;
if (!PW_HOME) {
    console.error("Run this through aletheia verify journey (VERIFY_PW_HOME is not set).");
    process.exit(2);
}
const pw = createRequire(path.join(PW_HOME, "node_modules", "noop.js"))(
    "@playwright/test"
);
const { chromium, selectors } = pw;
// `yarn dev` compiles each page on its first visit, which can take 30s+.
const expect = pw.expect.configure({ timeout: 30_000 });

const STATE =
    process.env.VERIFY_STATE_DIR ||
    path.join(
        process.env.XDG_STATE_HOME || path.join(os.homedir(), ".local/state"),
        "aletheia-verify"
    );

function parseArgs(argv) {
    const args = { flags: {}, file: null };
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (!arg.startsWith("--")) {
            args.file = arg;
            continue;
        }
        const key = arg.slice(2);
        if (["video", "gif", "headed", "shared"].includes(key)) {
            args.flags[key] = true;
        } else {
            args.flags[key] = argv[++i];
        }
    }
    return args;
}

const { file, flags } = parseArgs(process.argv.slice(2));
if (!file) {
    console.error("usage: aletheia verify journey <journey.mjs> [--task NAME | --out DIR] [--video] [--gif] [--headed] [--base-url URL] [--viewport WxH] [--locale pt-BR] [--shared]");
    process.exit(2);
}
const journeyPath = path.resolve(file);
if (!fs.existsSync(journeyPath)) {
    console.error(`No journey file ${journeyPath}`);
    process.exit(2);
}
const journeyName = path.basename(journeyPath).replace(/\.m?js$/, "");
const now = new Date();
const pad = (n) => String(n).padStart(2, "0");
const stamp = `${String(now.getFullYear()).slice(2)}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
// Evidence goes to ~/ev (short paths open with ctrl+click in a terminal).
// --task groups the runs of one task: ~/ev/<task>/<stamp>-<journey>.
const evRoot = process.env.VERIFY_EV_DIR || path.join(os.homedir(), "ev");
const wanted = path.resolve(
    flags.out || path.join(evRoot, ...(flags.task ? [flags.task] : []), `${stamp}-${journeyName}`)
);
// Never write into an earlier run's folder: evidence is never overwritten.
// mkdirSync without `recursive` fails when the folder exists, so two runs
// started together never share one.
fs.mkdirSync(path.dirname(wanted), { recursive: true });
let out = wanted;
for (let n = 2; ; n++) {
    try {
        fs.mkdirSync(out);
        break;
    } catch (error) {
        if (error.code !== "EEXIST") throw error;
        out = `${wanted}-${n}`;
    }
}
const recordVideo = !!(flags.video || flags.gif);
const baseURL = flags["base-url"] || "http://localhost:3000";
const [width, height] = (flags.viewport || "1280x800").split("x").map(Number);
// A short id to name what the journey creates, so runs never collide.
const uid = `v${stamp.replace("-", "")}${randomBytes(2).toString("hex")}`;

fs.copyFileSync(journeyPath, path.join(out, "journey.mjs"));

// Users: the isolated stack's seeded role users, or in --shared mode the
// developer's own user from VERIFY_EMAIL / VERIFY_PASSWORD or the first user
// of the checkout's config.seed.yaml.
function loadUsers() {
    const seeded = path.join(STATE, "users.json");
    if (!flags.shared) {
        if (!fs.existsSync(seeded)) {
            throw new Error(`No ${seeded}. Run ${path.resolve(import.meta.dirname, "../../aletheia")} verify up, or pass --shared to drive the developer's own stack.`);
        }
        return JSON.parse(fs.readFileSync(seeded, "utf8"));
    }
    if (process.env.VERIFY_EMAIL && process.env.VERIFY_PASSWORD) {
        return { admin: { email: process.env.VERIFY_EMAIL, password: process.env.VERIFY_PASSWORD, role: "admin" } };
    }
    const root = execFileSync("git", ["rev-parse", "--show-toplevel"]).toString().trim();
    const yaml = createRequire(path.join(root, "node_modules", "noop.js"))("js-yaml");
    const doc = yaml.load(fs.readFileSync(path.join(root, "config.seed.yaml"), "utf8"));
    const first = doc.services[0].conf.users[0];
    return { admin: { email: first.email, password: first.password, role: first.role?.main || "admin" } };
}
const users = loadUsers();

// Passwords never reach the evidence: every text the runner writes or prints
// goes through redact(). shot() also redacts what is typed in password inputs.
const secrets = new Set(Object.values(users).map((u) => u.password).filter(Boolean));
const redact = (text) => {
    let result = String(text ?? "");
    for (const secret of secrets) result = result.split(secret).join("********");
    return result;
};

const steps = [];
const notes = [];
const consoleLines = [];
const networkLines = [];
const shots = [];
let shotCount = 0;
const started = Date.now();

const appLog = path.join(STATE, "app.log");
const appLogStart = fs.existsSync(appLog) ? fs.statSync(appLog).size : null;

selectors.setTestIdAttribute("data-cy");
const browser = await chromium.launch({
    headless: !flags.headed,
    slowMo: recordVideo ? 150 : 0,
});
const context = await browser.newContext({
    baseURL,
    locale: flags.locale || "pt-BR",
    viewport: { width, height },
    ...(recordVideo
        ? { recordVideo: { dir: path.join(out, ".video"), size: { width, height } } }
        : {}),
});

// In videos, a caption shows the current step. It lives in sessionStorage
// so it survives navigations, and shot() hides it.
if (recordVideo) {
    await context.addInitScript(() => {
        const paint = () => {
            const text = sessionStorage.getItem("verify-step");
            if (!text || !document.body) return;
            let el = document.getElementById("verify-step-caption");
            if (!el) {
                el = document.createElement("div");
                el.id = "verify-step-caption";
                el.setAttribute("aria-hidden", "true");
                el.style.cssText =
                    "position:fixed;left:50%;transform:translateX(-50%);bottom:72px;z-index:2147483647;max-width:70%;" +
                    "padding:6px 10px;border-radius:6px;background:rgba(17,39,58,.88);color:#fff;" +
                    "font:600 14px/1.3 system-ui,sans-serif;pointer-events:none";
                document.body.appendChild(el);
            }
            el.textContent = text;
        };
        window.__verifyPaint = paint;
        document.addEventListener("DOMContentLoaded", paint);
    });
}

context.setDefaultTimeout(30_000);
context.setDefaultNavigationTimeout(120_000);
const page = await context.newPage();
// Pages with the float button show a one-time tutorial dialog to logged-in
// users until it is closed. Close it whenever it blocks an action, like a
// user would. A journey that verifies the tutorial itself calls
// page.removeLocatorHandler(tutorial) first.
const tutorial = page.getByTestId("testButtonTutorialOk");
await page.addLocatorHandler(tutorial, (button) => button.click());
page.on("console", (msg) => {
    if (msg.type() !== "error" && msg.type() !== "warning") return;
    // The browser's own line for the expected whoami 401 (see below).
    if (msg.location()?.url?.includes("/api/.ory/sessions/whoami")) return;
    consoleLines.push(`[${msg.type()}] ${page.url()} ${msg.text()}`);
});
page.on("pageerror", (error) => consoleLines.push(`[pageerror] ${page.url()} ${error.message}`));
page.on("response", (response) => {
    const url = response.url();
    const type = response.request().resourceType();
    // whoami answers 401 to every visitor who is not logged in: not an error.
    if (response.status() === 401 && url.includes("/api/.ory/sessions/whoami")) return;
    if (url.startsWith(baseURL) && response.status() >= 400 && (type === "document" || url.includes("/api/"))) {
        networkLines.push(`${response.status()} ${response.request().method()} ${url}`);
    }
});
page.on("requestfailed", (request) => {
    // ERR_ABORTED: the browser cancelled it because the page navigated away.
    if (request.failure()?.errorText === "net::ERR_ABORTED") return;
    if (request.url().startsWith(baseURL)) {
        networkLines.push(`FAILED ${request.method()} ${request.url()} ${request.failure()?.errorText}`);
    }
});

async function caption(text) {
    if (!recordVideo) return;
    await page
        .evaluate((t) => {
            sessionStorage.setItem("verify-step", t);
            window.__verifyPaint?.();
        }, text)
        .catch(() => {});
}

async function step(title, fn) {
    title = redact(title);
    const entry = { n: steps.length + 1, title, at: ((Date.now() - started) / 1000).toFixed(1), status: "running" };
    steps.push(entry);
    console.log(`[step ${entry.n}] ${title}`);
    await caption(`${entry.n}. ${title}`);
    if (!fn) {
        entry.status = "ok";
        return;
    }
    const t0 = Date.now();
    try {
        const result = await fn();
        entry.status = "ok";
        return result;
    } catch (error) {
        entry.status = "failed";
        throw error;
    } finally {
        entry.ms = Date.now() - t0;
    }
}

async function shot(name, { fullPage = true } = {}) {
    shotCount += 1;
    const base = path.join(out, `${String(shotCount).padStart(2, "0")}-${name}`);
    await page
        .evaluate(() => {
            const el = document.getElementById("verify-step-caption");
            if (el) el.style.display = "none";
        })
        .catch(() => {});
    await page.screenshot({ path: `${base}.png`, fullPage });
    const typed = await page
        .evaluate(() => [...document.querySelectorAll('input[type="password"]')].map((i) => i.value).filter(Boolean))
        .catch(() => []);
    typed.forEach((value) => secrets.add(value));
    const aria = await page.locator("body").ariaSnapshot().catch((e) => `aria snapshot failed: ${e.message}`);
    fs.writeFileSync(`${base}.aria.yml`, redact(`# ${page.url()}\n${aria}\n`));
    await page
        .evaluate(() => {
            const el = document.getElementById("verify-step-caption");
            if (el) el.style.display = "";
        })
        .catch(() => {});
    shots.push(`${base}.png`);
    return `${base}.png`;
}

// Logs in through the login page, like a user. `role` is a key of the
// seeded users: admin, fact-checker, reviewer, regular.
async function login(role = "admin") {
    const user = users[role];
    if (!user) throw new Error(`No seeded user for role "${role}". Known: ${Object.keys(users).join(", ")}`);
    await page.goto("/");
    await page.getByTestId("testMyAccountItem").click();
    await page.getByTestId("testLoginItem").click();
    // A click that navigates gets the same allowance as page.goto: the first
    // visit compiles /login.
    await expect(page).toHaveURL(/\/login/, { timeout: 120_000 });
    await page.getByTestId("emailFormLogin").fill(user.email);
    await field("passwordFormLogin").fill(user.password);
    await Promise.all([
        page.waitForResponse((r) => r.url().includes("/api/.ory/sessions/whoami") && r.ok(), { timeout: 60_000 }),
        page.getByTestId("loginButton").click(),
    ]);
    await page.goto("/");
    // Logged in, the float button's first render opens the tutorial dialog
    // until the browser has the tutorial_shown cookie. Each assertion lets the
    // locator handler close it, like a user would, until the cookie is set.
    await expect(async () => {
        await expect(page.getByTestId("testFloatButton")).toBeVisible({ timeout: 1_000 });
        expect(await page.evaluate(() => document.cookie.includes("tutorial_shown"))).toBe(true);
    }).toPass({ timeout: 30_000 });
    return { name: user.name, email: user.email, role: user.role };
}

async function logout() {
    await page.getByTestId("testMyAccountItem").click();
    await Promise.all([
        page.waitForResponse((r) => r.url().includes("/api/.ory/sessions/whoami"), { timeout: 30_000 }),
        page.getByTestId("testLogoutItem").click(),
    ]);
}

// The editable element behind a data-cy. MUI TextFields put data-cy on the
// wrapper div, so fill() on getByTestId() fails there; this finds the input
// or the visible textarea inside, or the element itself when it is one.
function field(testId) {
    const id = JSON.stringify(testId);
    return page
        .locator(
            [
                `input[data-cy=${id}]`,
                `textarea[data-cy=${id}]`,
                `[data-cy=${id}] input:not([type=hidden])`,
                `[data-cy=${id}] textarea:not([aria-hidden=true])`,
            ].join(", ")
        )
        .first();
}

function note(text) {
    notes.push(redact(text));
    console.log(`[note] ${redact(text)}`);
}

let status = "passed";
let failure = null;
try {
    const journey = (await import(pathToFileURL(journeyPath).href)).default;
    await journey({ page, context, browser, expect, step, shot, field, login, logout, note, uid, users: Object.fromEntries(Object.entries(users).map(([k, v]) => [k, { email: v.email, name: v.name, role: v.role }])), baseURL, out });
} catch (error) {
    status = "failed";
    failure = redact(`${error.message}\n${(error.stack || "").split("\n").slice(1, 6).join("\n")}`);
    console.error(`[failed] ${redact(error.message)}`);
    await page.screenshot({ path: path.join(out, "FAILED.png"), fullPage: true }).catch(() => {});
    shots.push(path.join(out, "FAILED.png"));
}

await context.close();
await browser.close();

const artifacts = [...shots];
if (recordVideo) {
    const dir = path.join(out, ".video");
    const videos = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".webm")) : [];
    videos.forEach((name, i) => {
        const base = path.join(out, i === 0 ? "video" : `video-${i + 1}`);
        fs.renameSync(path.join(dir, name), `${base}.webm`);
        try {
            execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", `${base}.webm`, "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart", `${base}.mp4`]);
            fs.rmSync(`${base}.webm`);
            artifacts.push(`${base}.mp4`);
            if (flags.gif) {
                execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", `${base}.mp4`, "-vf", "fps=8,scale=960:-1:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse", `${base}.gif`]);
                artifacts.push(`${base}.gif`);
            }
        } catch (error) {
            artifacts.push(`${base}.webm`);
            notes.push(`ffmpeg conversion failed, kept webm: ${error.message.split("\n")[0]}`);
        }
    });
    fs.rmSync(dir, { recursive: true, force: true });
}

fs.writeFileSync(path.join(out, "console.log"), redact(consoleLines.join("\n")) + "\n");
fs.writeFileSync(path.join(out, "network.log"), redact(networkLines.join("\n")) + "\n");
if (appLogStart !== null && fs.existsSync(appLog)) {
    const fd = fs.openSync(appLog, "r");
    const size = fs.statSync(appLog).size;
    const buffer = Buffer.alloc(Math.max(0, size - appLogStart));
    fs.readSync(fd, buffer, 0, buffer.length, appLogStart);
    fs.closeSync(fd);
    fs.writeFileSync(path.join(out, "server.log"), redact(buffer.toString("utf8")));
}

const summary = {
    journey: journeyName,
    status,
    failure,
    baseURL,
    mode: flags.shared ? "shared" : "isolated",
    startedAt: new Date(started).toISOString(),
    seconds: Math.round((Date.now() - started) / 1000),
    steps,
    notes,
    uncaughtErrors: consoleLines.filter((l) => l.startsWith("[pageerror]")).length,
    consoleErrors: consoleLines.filter((l) => !l.startsWith("[warning]")).length,
    httpErrors: networkLines.length,
    artifacts,
};
fs.writeFileSync(path.join(out, "summary.json"), JSON.stringify(summary, null, 2));

console.log(`\n${status.toUpperCase()}: ${journeyName} (${summary.seconds}s, ${steps.length} steps, ${summary.uncaughtErrors} uncaught errors, ${summary.consoleErrors} console errors, ${summary.httpErrors} HTTP errors)`);
// A pass can still hide a broken request or an uncaught error: list them.
const digest = [...consoleLines.filter((l) => l.startsWith("[pageerror]")), ...networkLines]
    .map((l) => redact(l).slice(0, 160))
    .reduce((m, l) => m.set(l, (m.get(l) || 0) + 1), new Map());
for (const [line, count] of digest) console.log(`  ${count}x ${line}`);
if (failure) console.log(failure);
console.log(`evidence: ${out}`);
for (const artifact of artifacts) console.log(artifact);
process.exit(status === "passed" ? 0 : 1);

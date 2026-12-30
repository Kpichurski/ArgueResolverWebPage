#!/usr/bin/env node
// Weryfikacja strony ArgueResolver (statyczny HTML z GitHub Pages) na lokalnym serwerze i w osobnym Chrome.
const HELP = `verify.mjs <polecenie> [argumenty]

  doctor                  przed startem: narzędzia i pliki; po starcie: czy przebieg nadaje się do sterowania
  start                   własny serwer z tego checkoutu, własny Chrome headless, strona główna na ekranie
  stop                    zamyka serwer i Chrome tego checkoutu (i przebiegi, których checkoutu już nie ma)

  open [ścieżka]          strona od nowa albo inna strona, np. open /privacy.html
  view, look, click, press, see, gone, count, list, url, wait, shot, errors
                          pojedyncze kroki, opis: browser.mjs --help (folder przebiegu podaje ten skrypt)

  links                   każdy href, src i obrazek og: z trzech stron prowadzi do istniejącego pliku albo kotwicy
  mail                    domena każdego adresu e-mail ze stron istnieje i przyjmuje pocztę (pytanie do DNS)
  smoke                   każda strona w trzech widokach: swój tekst, nic nie wystaje, obrazki są
  recipe <plik.md> [--block N]   wykonuje dosłownie komendy z pliku funkcji i mówi, która padła

Kod wyjścia 0 to spełniony warunek, 1 to porażka z powodem na stderr.`;

import { spawn, spawnSync, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { Resolver } from "node:dns/promises";
import { existsSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, extname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SELF = fileURLToPath(import.meta.url);
const HERE = dirname(SELF);
const ROOT = resolve(HERE, "../../../..");
const FEATURES = join(HERE, "../features");
const BROWSER = join(HERE, "browser.mjs");
const PAGES = ["index.html", "privacy.html", "terms.html"];
const SITE = "https://argueresolver.happread.com/";
const PORT = 8794;
// Znany błąd: te dwa przyciski na stronie głównej mają href="#" (Pułapki w features/strona-glowna.md)
const KNOWN_DEAD = ['<a href="#" class="download-btn app-store">', '<a href="#" class="download-btn google-play">'];
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".png": "image/png" };

const say = (text) => console.log(text);
const fail = (text) => { throw new Error(text); };
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const git = (...args) => execFileSync("git", ["-C", ROOT, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
const born = (pid) => { try { return execFileSync("ps", ["-o", "lstart=", "-p", String(pid)], { encoding: "utf8", env: { ...process.env, LC_ALL: "C", TZ: "UTC" } }).trim(); } catch { return ""; } };
const alive = (st) => Boolean(st.born) && born(st.pid) === st.born;

// Dowody i stan leżą w głównym checkoucie, bo worktree znika razem ze swoimi plikami
const MAIN = (() => { try { return git("worktree", "list", "--porcelain").split("\n")[0].replace(/^worktree /, ""); } catch { return ROOT; } })();
const WORK = join(MAIN, ".verify/work");
const stateOf = (root) => join(WORK, `run-${createHash("sha1").update(root).digest("hex").slice(0, 10)}.json`);
const readState = (file) => { try { return JSON.parse(readFileSync(file, "utf8")); } catch { return null; } };
function run() {
  const st = readState(stateOf(ROOT));
  if (!st || !alive(st)) fail("przebieg nie działa: najpierw verify.mjs start");
  return st;
}

// Jak GitHub Pages: wielkość liter ma znaczenie (dysk Maca jej nie pilnuje), /privacy to privacy.html,
// a pliki zaczynające się od kropki nie są stroną
function fileFor(path) {
  const parts = decodeURIComponent(path).split("/").filter(Boolean);
  if (parts.some((p) => p.startsWith("."))) return null;
  let at = ROOT;
  for (const [i, part] of parts.entries()) {
    if (!statSync(at).isDirectory()) return null;
    const names = readdirSync(at), last = i === parts.length - 1;
    const name = names.includes(part) ? part : last && names.includes(`${part}.html`) ? `${part}.html` : null;
    if (!name) return null;
    at = join(at, name);
  }
  if (statSync(at).isDirectory()) at = join(at, "index.html");
  return existsSync(at) ? at : null;
}

function serve(port) {
  createServer((req, res) => {
    const file = fileFor(new URL(req.url, "http://localhost").pathname);
    res.writeHead(file ? 200 : 404, { "content-type": file ? TYPES[extname(file)] ?? "application/octet-stream" : "text/plain", "cache-control": "no-store", "x-verify-root": encodeURIComponent(ROOT) });
    res.end(file ? readFileSync(file) : "404");
  }).on("error", (e) => { console.error(e.message); process.exit(1); }).listen(port, "127.0.0.1");
}
const rootAt = async (port) => { try { return decodeURIComponent((await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(1500) })).headers.get("x-verify-root") ?? "inny program"); } catch (e) { return e.name === "TimeoutError" ? "inny program" : null; } };

function browser(st, name, ...args) {
  const r = spawnSync(process.execPath, [BROWSER, name, st.dir, ...args], { encoding: "utf8", timeout: 90000 });
  return { ok: r.status === 0, out: (r.stdout + r.stderr).trim() || "przeglądarka nie odpowiedziała w 90 s" };
}
function drive(st, name, ...args) {
  const r = browser(st, name, ...args);
  if (!r.ok) fail(r.out.replace(/^PORAŻKA: /, ""));
  return r.out;
}
const address = (st, path = "/") => /^https?:/.test(path) ? path : `http://127.0.0.1:${st.port}${path.startsWith("/") ? "" : "/"}${path}`;

function tools() {
  if (Number(process.versions.node.split(".")[0]) < 22) fail(`Node ${process.versions.node}, a sterownik potrzebuje 22 lub nowszego`);
  const chrome = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
  if (!existsSync(chrome)) fail(`nie ma Chrome: ${chrome} (inne miejsce: zmienna CHROME)`);
  for (const p of [...PAGES, "styles.css", "script.js"]) if (!existsSync(join(ROOT, p))) fail(`w checkoucie nie ma ${p}`);
}

const decode = (t) => t.replace(/&amp;/g, "&").replace(/&#(\d+);/g, (_m, n) => String.fromCodePoint(n));
const html = (page) => readFileSync(join(ROOT, page), "utf8").replace(/<!--[\s\S]*?-->/g, "");

const COMMANDS = {
  async doctor() {
    tools();
    say(`checkout: ${ROOT}`);
    const st = readState(stateOf(ROOT));
    if (!st) return say("przebieg: nie działa\nOK");
    if (!alive(st)) fail("serwer przebiegu już nie działa: verify.mjs stop, potem start");
    const at = await rootAt(st.port);
    if (at !== ROOT) fail(`port ${st.port} oddaje ${at ?? "nic"}, a nie ten checkout`);
    say(`przebieg: http://127.0.0.1:${st.port} (PID ${st.pid}), dowody ${st.dir}`);
    say(drive(st, "doctor"));
  },

  async start() {
    tools();
    const old = readState(stateOf(ROOT));
    if (old && alive(old)) fail(`przebieg tego checkoutu już działa (http://127.0.0.1:${old.port}): użyj go albo verify.mjs stop`);
    if (old) await COMMANDS.stop();
    mkdirSync(WORK, { recursive: true });
    const dir = join(MAIN, ".verify/runs", new Date().toLocaleString("sv").replace(/[-:]/g, "").replace(" ", "-") + "-" + process.pid);
    mkdirSync(dir, { recursive: true });
    // Plik stanu powstaje tu raz ("wx"), więc drugi start w tej samej chwili odmówi
    try { writeFileSync(stateOf(ROOT), JSON.stringify({ root: ROOT, dir, port: 0, pid: process.pid, born: born(process.pid) }), { flag: "wx" }); }
    catch { fail("inny start tego checkoutu właśnie trwa"); }
    let port = PORT;
    while (await rootAt(port) !== null) if (++port > PORT + 20) fail(`porty ${PORT}-${port - 1} są zajęte`);
    const log = openSync(join(dir, "server.log"), "a");
    const child = spawn(process.execPath, [SELF, "serve", String(port)], { detached: true, stdio: ["ignore", log, log] });
    child.unref();
    const st = { root: ROOT, dir, port, pid: child.pid, born: born(child.pid) };
    writeFileSync(stateOf(ROOT) + ".new", JSON.stringify(st, null, 2)); // podmiana w całości: stop czyta ten plik w każdej chwili
    renameSync(stateOf(ROOT) + ".new", stateOf(ROOT));
    try {
      for (let i = 0; await rootAt(port) !== ROOT; i++) { if (i > 50) fail(`serwer nie wstał, zobacz ${join(dir, "server.log")}`); await sleep(100); }
      drive(st, "start", address(st));
      drive(st, "see", "Everything You Need", "10");
    } catch (e) { await COMMANDS.stop(); throw e; }
    say(`gotowe: http://127.0.0.1:${port}, dowody w ${dir}`);
  },

  async stop() {
    let closed = 0;
    for (const f of existsSync(WORK) ? readdirSync(WORK).filter((n) => /^run-.*\.json$/.test(n)) : []) {
      const file = join(WORK, f), st = readState(file);
      if (!st) fail(`nie da się odczytać ${file}: sprawdź i usuń go ręcznie`);
      if (st.root !== ROOT && existsSync(st.root)) continue; // przebieg innego, istniejącego checkoutu
      if (existsSync(join(st.dir, "browser.json"))) say(drive(st, "stop")); // porażka zostawia stan, więc stop da się powtórzyć
      if (st.pid !== process.pid && alive(st)) { process.kill(st.pid); for (let i = 0; alive(st) && i < 50; i++) await sleep(100); if (alive(st)) fail(`serwer PID ${st.pid} nie chce się zamknąć`); }
      say(`serwer zamknięty (port ${st.port}), dowody zostają w ${st.dir}`);
      rmSync(file);
      closed++;
    }
    if (!closed) say("nic nie działało");
  },

  open(path = "/") { const st = run(); say(drive(st, "open", address(st, path))); },

  links() {
    const bad = [];
    let dead = 0;
    let checked = 0;
    for (const page of PAGES) {
      let text = html(page);
      for (const button of KNOWN_DEAD) if (page === "index.html" && text.includes(button)) { text = text.replace(button, ""); dead++; }
      const refs = [...text.matchAll(/\b(?:href|src)="([^"]*)"/g)].map((m) => decode(m[1]));
      for (const m of text.matchAll(/<meta\b[^>]*>/g)) {
        const url = /content="(https?:[^"]*)"/.exec(m[0])?.[1];
        if (url) refs.push(url);
      }
      for (const ref of refs) {
        checked++;
        if (ref === "#") { bad.push(`${page}: href="#" nie prowadzi donikąd`); continue; }
        if (/^mailto:/.test(ref)) { if (!/^mailto:[^@\s]+@[^@\s]+\.[a-z]+$/i.test(ref)) bad.push(`${page}: zły adres ${ref}`); continue; }
        const url = new URL(ref, SITE + page);
        if (url.origin !== new URL(SITE).origin) continue; // obce strony: sprawdza je człowiek albo mail/DNS
        const file = fileFor(url.pathname);
        if (!file) bad.push(`${page}: ${ref} nie prowadzi do żadnego pliku`);
        else if (url.hash && !html(relative(ROOT, file)).includes(`id="${url.hash.slice(1)}"`)) bad.push(`${page}: ${ref}, na tej stronie nie ma takiej kotwicy`);
      }
    }
    if (bad.length) fail(`${bad.length} złych odnośników\n${bad.join("\n")}`);
    say(`odnośniki: ${checked}, wszystkie prowadzą do pliku, kotwicy albo na zewnątrz${dead ? `; znany błąd: przyciski sklepów z href="#": ${dead}` : ""}`);
  },

  async mail() {
    const found = new Map();
    for (const page of PAGES) for (const m of html(page).matchAll(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g)) found.set(m[0], [...new Set([...(found.get(m[0]) ?? []), page])]);
    const missing = PAGES.filter((p) => ![...found.values()].some((v) => v.includes(p)));
    if (missing.length) fail(`bez adresu kontaktowego: ${missing.join(", ")}`);
    const dns = new Resolver({ timeout: 4000, tries: 2 });
    for (const [mail, pages] of found) {
      const domain = mail.split("@")[1];
      let mx;
      try { mx = await dns.resolveMx(domain); } catch (e) {
        if (["ENOTFOUND", "ENODATA"].includes(e.code)) fail(`${mail} (${pages.join(", ")}): domena ${domain} nie istnieje albo nie przyjmuje poczty (${e.code})`);
        fail(`nie dało się zapytać DNS o ${domain} (${e.code}): to nie jest wynik, sprawdź internet`);
      }
      if (!mx.length) fail(`${mail}: domena ${domain} nie ma serwera poczty`);
      say(`${mail}: ${domain} przyjmuje pocztę (${mx.length} serwerów), strony: ${pages.join(", ")}`);
    }
  },

  smoke() {
    const st = run(), own = { "/": "Everything You Need", "/privacy.html": "What We Never Do", "/terms.html": "Mediation Accuracy and Limitations" };
    for (const view of ["telefon", "tablet", "desktop"]) {
      for (const [path, text] of Object.entries(own)) {
        drive(st, "open", address(st, path));
        drive(st, "see", text);
        const wide = drive(st, "view", view); // liczy też to, co ucina overflow-x: hidden
        if (wide.includes("UWAGA")) fail(`${view} ${path}: ${wide}`);
        drive(st, "wait", "[...document.images].every((i) => i.complete && i.naturalWidth > 0 && i.style.display !== 'none')");
        say(`ok ${view} ${path}: ${drive(st, "shot", `smoke-${view}-${path.replace(/\W|html/g, "") || "index"}`)}`);
      }
    }
    say(drive(st, "errors"));
  },

  recipe(name, flag, only) {
    const path = [resolve(name ?? ""), join(FEATURES, name ?? "")].find((p) => name && existsSync(p)) ?? fail(`nie ma pliku ${name ?? "(podaj nazwę)"}`);
    if (flag && !(flag === "--block" && Number(only) > 0)) fail("po pliku może być tylko --block <numer>");
    run();
    const blocks = [...readFileSync(path, "utf8").matchAll(/```sh\n([\s\S]*?)```/g)].map((m) => m[1].split("\n").filter((l) => l.trim() && !l.startsWith("#")));
    if (!blocks.length || (only && !blocks[only - 1])) fail("w pliku nie ma takich komend");
    const failed = [];
    let passed = 0;
    blocks.forEach((lines, i) => {
      if (only && Number(only) !== i + 1) return;
      for (const line of lines) {
        const r = spawnSync("sh", ["-c", line], { cwd: ROOT, encoding: "utf8" });
        const out = (r.stdout + r.stderr).trim();
        say(`${r.status === 0 ? "ok   " : "PADŁO"} ${line}\n       ${out.split("\n").slice(0, 6).join("\n       ")}`);
        if (r.status !== 0) { failed.push(`blok ${i + 1}: ${line}`); return; }
        passed++;
      }
    });
    if (failed.length) fail(`padło ${failed.length} z ${only ? 1 : blocks.length} bloków:\n${failed.join("\n")}`);
    say(`przeszło: ${passed} komend`);
  },
};
COMMANDS.url = (path, ...rest) => { const st = run(); say(drive(st, "url", address(st, path), ...rest)); };
for (const name of ["view", "look", "click", "press", "see", "gone", "count", "list", "wait", "shot", "errors"]) COMMANDS[name] = (...args) => say(drive(run(), name, ...args));

const [name, ...args] = process.argv.slice(2);
if (name === "serve") serve(Number(args[0]));
else if (!name || name === "--help" || name === "-h") say(HELP);
else Promise.resolve().then(() => Object.hasOwn(COMMANDS, name) ? COMMANDS[name](...args) : fail(`nie ma polecenia ${name}; lista: verify.mjs --help`)).catch((e) => { console.error(`PORAŻKA: ${e.message}`); process.exitCode = 1; });

#!/usr/bin/env node
// Sterownik przeglądarki dla skilla weryfikacji strony: osobny Chrome headless na przebieg, bez zależności.
// Skopiuj do scripts/ swojego skilla. Potrzebuje Node 22+ (wbudowany WebSocket), Google Chrome i ps.
const HELP = `browser.mjs <polecenie> <folder przebiegu> [argumenty]

  start <folder> <adres> [--allow host,host]   własny Chrome (headless, wyciszony, nowy profil), otwiera adres;
                                    poza 127.0.0.1 i localhost strona łączy się tylko z hostami z --allow
                                    (adresy na tym komputerze są więc otwarte: prawdziwy zbieracz na nich odetnij sam)
  open <folder> [adres]             wczytuje stronę od nowa albo otwiera inny adres
  view <folder> telefon|tablet|desktop|<szer>x<wys> [pionowo|poziomo]
  look <folder>                     co jest na stronie: role, nazwy dostępności, wartości
  click <folder> "<nazwa>" [--nr N] element o tej nazwie dostępności (N-ty, gdy jest ich kilka)
  fill <folder> "<nazwa>" "<wartość>" [--nr N]  pole o tej nazwie, zastępuje całą wartość
  select <folder> "<nazwa>" "<opcja>" [--nr N]  opcja o tym napisie na zwykłej liście rozwijanej (<select>)
  press <folder> Enter|Tab|Escape|ArrowUp|ArrowDown|ArrowLeft|ArrowRight|Space|litera|cyfra [ms trzymania]
  see <folder> "<tekst>" [sekundy] [--in "css=…"] [--exact]   czeka (domyślnie 5 s), aż tekst będzie widoczny;
                                    --in: w tym elemencie, a nie gdziekolwiek na stronie, --exact: cały napis, nie jego część
  gone <folder> "<tekst>" [sekundy] [--in "css=…"] [--exact]  czeka, aż tekst zniknie
  count <folder> "css=…" <ile> [sekundy]   dokładnie tyle widocznych elementów
  list <folder> "css=…" ["<tekst>" …] [--only]  napisy widocznych elementów po kolei; z podanymi: pierwszy ma
                                    pierwszy tekst, drugi drugi i tak dalej (kolejność, sortowanie), a --only: i nie ma
                                    więcej; wiersze jednego elementu łączy „ | ”, cały kafelek to "cena | nazwa"
  url <folder> "<ścieżka z ?zapytaniem albo cały adres>" [sekundy]  czeka, aż strona będzie pod tym adresem
  wait <folder> "<wyrażenie JS>" [sekundy]  czeka, aż wyrażenie będzie prawdziwe (tylko do czytania stanu)
  shot <folder> <nazwa>             zrzut widoku do <folder>/<nr>-<nazwa>.png
  errors <folder> [--skip "<fragment>"]…  od startu: nieobsłużone błędy skryptów i nieudane zapytania (kod 400
                                    i wyżej, brak odpowiedzi; odcięte hosty nie); są: kod 1. --skip: znany wyjątek
  doctor <folder>                   czy ta przeglądarka nadaje się do sterowania (tylko odczyt)
  stop <folder>                     zamyka Chrome i usuwa jego profil, zrzuty i logi zostają

Zamiast nazwy click i fill przyjmują też selektor: "css=#id". Kod wyjścia 0: udało się. Każdy inny: porażka z powodem.`;

import { spawn, execFileSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, openSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const VIEWS = { telefon: [390, 844], tablet: [820, 1180], desktop: [1280, 800] };
const KEYS = { Enter: ["Enter", 13, "\r"], Tab: ["Tab", 9], Escape: ["Escape", 27], ArrowUp: ["ArrowUp", 38], ArrowDown: ["ArrowDown", 40], ArrowLeft: ["ArrowLeft", 37], ArrowRight: ["ArrowRight", 39], Space: [" ", 32, " "] };
const FIELDS = ["textbox", "searchbox", "combobox", "spinbutton"];
const CLICKS = ["button", "link", "checkbox", "radio", "switch", "tab", "menuitem", "menuitemcheckbox", "menuitemradio", "option", "treeitem", "slider", ...FIELDS];

const say = (text) => console.log(text);
const fail = (text) => { throw new Error(text); };
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
// Twardych spacji ze strony nie widać w przepisie, więc wszędzie są zwykłe.
const plainSpaces = (text) => text.replace(/\u00a0/g, " ");
const flat = (text) => text.replace(/\s*\n\s*/g, " | ");
const given = (value, what) => value ? value : fail(`podaj ${what}`);
async function until(ms, check) {
  const end = Date.now() + ms;
  for (;;) {
    const value = await check();
    if (value || Date.now() > end) return value;
    await sleep(100);
  }
}

// --- proces: PID razem z czasem startu, bo sam PID po restarcie mógł dostać ktoś inny

const ps = (...args) => { try { return execFileSync("ps", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], env: { ...process.env, LC_ALL: "C", TZ: "UTC" }, maxBuffer: 1 << 26 }).trim(); } catch { return ""; } };
const born = (pid) => ps("-o", "lstart=", "-p", String(pid));
const alive = (st) => Boolean(st.born) && born(st.pid) === st.born;
// Procesy pomocnicze Chrome kończą się chwilę po głównym; poznaje się je po katalogu profilu.
const helpers = (st) => ps("-axo", "pid=,command=").split("\n").filter((l) => l.includes(`--user-data-dir=${st.profile}`)).map((l) => Number(l.trim().split(" ")[0]));

const stateFile = (dir) => join(dir, "browser.json");
const save = (st) => { const f = stateFile(st.dir); writeFileSync(f + ".new", JSON.stringify(st, null, 2)); renameSync(f + ".new", f); };
function load(dir) {
  const at = resolve(given(dir, "folder przebiegu"));
  if (!existsSync(stateFile(at))) fail(`w ${at} nie ma przeglądarki: najpierw start`);
  return JSON.parse(readFileSync(stateFile(at), "utf8"));
}

// --- strona przez CDP

async function connect(st) {
  if (!alive(st)) fail("Chrome przebiegu nie działa: stop i start od nowa");
  const targets = await fetch(`http://127.0.0.1:${st.port}/json/list`, { signal: AbortSignal.timeout(5000) }).then((r) => r.json()).catch(() => fail("Chrome przebiegu nie odpowiada"));
  const target = targets.find((t) => t.id === st.target) ?? fail("karta przebiegu została zamknięta: stop i start od nowa");
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error("Chrome nie przyjął połączenia")); });
  const waiting = new Map();
  let n = 0;
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.method === "Log.entryAdded") note(st, d.params.entry); const w = waiting.get(d.id); if (!w) return; waiting.delete(d.id); d.error ? w.no(new Error(d.error.message)) : w.ok(d.result); };
  const send = (method, params = {}) => new Promise((ok, no) => {
    const id = ++n;
    const t = setTimeout(() => { waiting.delete(id); no(new Error(`Chrome nie odpowiedział na ${method} w 15 s`)); }, 15000);
    waiting.set(id, { ok: (v) => { clearTimeout(t); ok(v); }, no: (e) => { clearTimeout(t); no(e); } });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const value = (r) => r.exceptionDetails ? fail(r.exceptionDetails.exception?.description?.split("\n")[0] ?? r.exceptionDetails.text) : r.result.value;
  const js = async (expression) => value(await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }));
  const on = async (node, fn, ...args) => {
    const { object } = await send("DOM.resolveNode", { backendNodeId: node });
    return value(await send("Runtime.callFunctionOn", { objectId: object.objectId, functionDeclaration: fn, arguments: args.map((v) => ({ value: v })), returnByValue: true }));
  };
  try {
    // Fokus i dotyk znikają razem z połączeniem, więc wracają przy każdym poleceniu. Rozmiar trzyma hold().
    if (!await until(5000, () => heldView(st) === wantedView(st))) fail("widok nie ustawił się w 5 s: stop i start od nowa");
    await send("Emulation.setTouchEmulationEnabled", { enabled: st.mobile, maxTouchPoints: 1 });
    await send("Emulation.setFocusEmulationEnabled", { enabled: true });
    await send("Log.enable"); // oddaje też to, co strona zebrała od ostatniego polecenia
    // Kodu samej strony nie ma w tym logu, zna go jej wpis o wczytaniu.
    // Strona w trakcie przejścia przez chwilę nie odpowiada, a Chrome, który padł, już nigdy.
    const answer = await until(5000, () => js("(() => { const n = performance.getEntriesByType('navigation')[0]; return n && { at: performance.timeOrigin, url: n.name, status: n.responseStatus }; })()").then((page) => ({ page })).catch(() => null));
    if (!answer) fail("strona nie odpowiada: stop i start od nowa");
    const { page } = answer;
    if (page?.status >= 400) note(st, { source: "network", level: "error", text: `${page.status} (strona)`, url: page.url, timestamp: page.at });
  } catch (e) { ws.close(); throw e; } // otwarte połączenie nie pozwoliłoby poleceniu się skończyć
  return { send, js, on, touch: st.mobile, close: () => ws.close() };
}

// Zmiana wobec wzoru: rozmiar widoku ustawia osobny proces, połączony ze stroną przez cały przebieg.
// Ustawiany przy każdym poleceniu znikał między nimi, a strona widziała wtedy szerokość okna: zamykała
// menu telefonu i układała się od nowa w trakcie przewijania. Kończy się sam, razem z Chrome.
const viewFile = (st) => join(st.dir, "view-held");
const wantedView = (st) => JSON.stringify([st.size, st.mobile]);
// Zapis liczy się tylko, dopóki żyje proces, który trzyma widok
const heldView = (st) => { try { const [view, pid] = readFileSync(viewFile(st), "utf8").split(" "); process.kill(Number(pid), 0); return view; } catch { return ""; } };
async function hold(dir) {
  const { port, target } = load(dir);
  const ws = new WebSocket(`ws://127.0.0.1:${port}/devtools/page/${target}`);
  ws.onclose = ws.onerror = () => { rmSync(viewFile({ dir }), { force: true }); process.exit(0); };
  await new Promise((ok) => { ws.onopen = ok; });
  let n = 0, asked = null;
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (asked && d.id === asked.id && !d.error) { writeFileSync(viewFile({ dir }), `${asked.view} ${process.pid}`); asked = null; } };
  for (;;) {
    let st = null;
    try { st = JSON.parse(readFileSync(stateFile(dir), "utf8")); } catch {} // stop właśnie usuwa plik
    if (st && !asked && heldView({ dir }) !== wantedView(st)) {
      asked = { id: ++n, view: wantedView(st) };
      ws.send(JSON.stringify({ id: n, method: "Emulation.setDeviceMetricsOverride", params: { width: st.size[0], height: st.size[1], deviceScaleFactor: 2, mobile: st.mobile } }));
    }
    await sleep(50);
  }
}

async function withPage(st, work) {
  const page = await connect(st);
  try { return await work(page); } finally { page.close(); }
}

const text = async (page) => plainSpaces(await page.js("document.body ? document.body.innerText : ''"));

/** Napisy widocznych elementów selektora "css=…", po kolei jak na stronie; bez selektora: wiersze całej strony. */
async function texts(page, where) {
  if (where === undefined) return (await text(page)).split("\n").map((l) => l.trim()).filter(Boolean);
  if (!where.startsWith("css=")) fail(`miejsce podaj jako "css=…", a nie „${where}”`);
  const all = await page.js(`[...document.querySelectorAll(${JSON.stringify(where.slice(4))})].filter((e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && e.getClientRects().length).map((e) => (e.matches("input, textarea, select") ? e.value : e.innerText ?? e.textContent).trim())`);
  return all.map(plainSpaces);
}

/** Argumenty polecenia: zwykłe po kolei, a obok nich --nazwa [wartość]. */
function parse(args, flags) {
  const plain = [], set = {};
  for (let i = 0; i < args.length; i++) {
    const kind = Object.hasOwn(flags, args[i]) ? flags[args[i]] : null;
    if (kind === null) { if (/^--[a-z]/.test(args[i])) fail(`nie ma opcji ${args[i]}`); plain.push(args[i]); }
    else if (kind === "bez wartości") set[args[i].slice(2)] = true;
    else (set[args[i].slice(2)] ??= []).push(args[++i] ?? fail(`po ${args[i - 1]} podaj wartość`));
  }
  return [plain, set];
}
const PLACE = { "--in": "wartość", "--exact": "bez wartości" };
const placed = ({ in: at, exact }) => `${at ? ` w ${at[0]}` : ""}${exact ? " jako cały napis" : ""}`;

/** Drzewo dostępności w kolejności strony; napisy wewnątrz przycisków i nagłówków są już w ich nazwach. */
async function tree(page) {
  const { nodes } = await page.send("Accessibility.getFullAXTree");
  const byId = new Map(nodes.map((n) => [n.nodeId, n]));
  const out = [];
  const walk = (n, named) => {
    const role = n.role?.value, name = plainSpaces(n.name?.value ?? "");
    if (!n.ignored && !(named && role === "StaticText") && role !== "InlineTextBox") out.push({ node: n.backendDOMNodeId, role, name, value: n.value?.value, state: (n.properties ?? []).filter((p) => ["checked", "selected", "expanded", "disabled", "pressed"].includes(p.name) && ![false, "false"].includes(p.value?.value)).map((p) => p.name) });
    for (const id of n.childIds ?? []) if (byId.has(id)) walk(byId.get(id), ["button", "link", "heading", "tab", "menuitem", "option"].includes(role));
  };
  if (nodes.length) walk(nodes[0], false);
  return out;
}

async function candidates(page, roles, name) {
  if (!name.startsWith("css=")) {
    const all = (await tree(page)).filter((n) => roles.includes(n.role));
    return { same: all.filter((n) => n.name === name), all: all.map((n) => `„${n.name}”`) };
  }
  const { root } = await page.send("DOM.getDocument", { depth: 0 });
  const { nodeIds } = await page.send("DOM.querySelectorAll", { nodeId: root.nodeId, selector: name.slice(4) });
  const same = [];
  for (const nodeId of nodeIds) same.push({ node: (await page.send("DOM.describeNode", { nodeId })).node.backendNodeId });
  return { same, all: [] };
}

/** Czeka, aż element będzie na stronie i odsłonięty, i oddaje miejsce, w które trafi mysz. */
async function find(page, roles, name, nr) {
  let why = "", last = "";
  const hit = await until(3000, async () => {
    const { same, all } = await candidates(page, roles, name);
    if (!same.length) { why = `nie ma „${name}”${all.length ? `; są: ${all.slice(0, 40).join(", ")}` : ""}`; return null; }
    if (same.length > 1 && !nr) { why = `„${name}” jest ${same.length} razy: wskaż, który, przez --nr`; return null; }
    const one = same[(nr ?? 1) - 1];
    if (!one) { why = `„${name}” jest tylko ${same.length} razy`; return null; }
    try {
      await page.send("DOM.scrollIntoViewIfNeeded", { backendNodeId: one.node });
      const [q] = (await page.send("DOM.getContentQuads", { backendNodeId: one.node })).quads;
      if (!q) { why = `„${name}” nie ma miejsca na ekranie`; return null; }
      const x = (q[0] + q[4]) / 2, y = (q[1] + q[5]) / 2;
      why = await page.on(one.node, `function (x, y) {
        if (this.disabled || this.getAttribute("aria-disabled") === "true") return "jest nieaktywny";
        let e = document.elementFromPoint(x, y);
        while (e && e.shadowRoot && e.shadowRoot.elementFromPoint(x, y) && e.shadowRoot.elementFromPoint(x, y) !== e) e = e.shadowRoot.elementFromPoint(x, y);
        if (e && (e === this || this.contains(e) || (this.labels && [...this.labels].some((l) => l.contains(e))))) return "";
        return "jest zasłonięty przez " + (e ? e.tagName.toLowerCase() + (e.id ? "#" + e.id : e.classList[0] ? "." + e.classList[0] : "") : "krawędź okna");
      }`, x, y);
      if (why) { why = `„${name}” ${why}`; return null; }
      // Wjeżdżające okno: klik w miejsce sprzed chwili trafiłby obok, więc dwa odczyty pod rząd mają się zgadzać.
      const here = `${one.node} ${Math.round(x)} ${Math.round(y)}`;
      if (here !== last) { last = here; why = `„${name}” ciągle się przesuwa`; return null; }
      return { node: one.node, x, y };
    } catch (e) { why = `„${name}”: ${e.message}`; return null; } // strona przerysowała się w trakcie
  });
  return hit ?? fail(why);
}

// Telefon dostaje dotyk, a klik robi z niego sama przeglądarka: przycisk, który zna tylko mysz, ma tu paść.
async function tap(page, { x, y }) {
  if (page.touch) {
    await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    return page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  }
  await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  for (const type of ["mousePressed", "mouseReleased"]) await page.send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
}

const keyOf = (name) => {
  if (Object.hasOwn(KEYS, name)) return [...KEYS[name], ...(KEYS[name][2] ? [] : [undefined]), name];
  if (!/^[a-z0-9]$/i.test(name ?? "")) return null;
  const c = name.toLowerCase();
  return [c, c.toUpperCase().charCodeAt(0), c, /\d/.test(c) ? `Digit${c}` : `Key${c.toUpperCase()}`];
};
const key = async (page, name, ms = 0) => {
  const [k, windowsVirtualKeyCode, char, code] = keyOf(name);
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: k, code, windowsVirtualKeyCode, ...(char ? { text: char } : {}) });
  if (ms) await sleep(ms);
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code, windowsVirtualKeyCode });
};

async function go(st, url) {
  await withPage(st, async (page) => {
    const before = await page.js("performance.timeOrigin");
    const r = await page.send("Page.navigate", { url });
    if (r.errorText) fail(`strona ${url} się nie otworzyła: ${r.errorText}`);
    // Bez nowego dokumentu (sam #kotwica) nie ma czego wczytywać: wtedy jawne odświeżenie.
    if (!r.loaderId) await page.send("Page.reload");
    if (!await until(20000, () => page.js(`document.readyState === "complete" && performance.timeOrigin !== ${before}`).catch(() => false))) fail(`strona ${url} nie wczytała się w 20 s`);
  });
}

// Nieobsłużone błędy skryptów Chrome pisze do swojego logu; bez tego przeszłyby niezauważone.
const uncaught = (st) => readFileSync(join(st.dir, "chrome.log"), "utf8").split("\n").filter((l) => /CONSOLE.*Uncaught/.test(l)).map((l) => l.replace(/^\[[^\]]*\]\s*/, ""));

// Nieudane zapytania strony: Chrome trzyma je przy otwartej stronie, a tu zostają na cały przebieg.
const failedFile = (st) => join(st.dir, "nieudane-zapytania.jsonl");
const failed = (st) => existsSync(failedFile(st)) ? readFileSync(failedFile(st), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : [];
function note(st, { source, level, text: why, url, timestamp }) {
  if (source !== "network" || level !== "error" || /ERR_NAME_NOT_RESOLVED|ERR_ABORTED/.test(why)) return;
  if (!failed(st).some((e) => e.at === timestamp && e.url === url)) appendFileSync(failedFile(st), JSON.stringify({ at: timestamp, url, why: why.replace(/^Failed to load resource: (?:the server responded with a status of )?/, "") }) + "\n");
}
const problems = (st) => [...uncaught(st), ...failed(st).map((e) => `${e.url}: ${e.why}`)];

async function close(st) {
  const main = alive(st);
  for (const [signal, ms] of [["SIGTERM", 5000], ["SIGKILL", 3000]]) {
    if (!alive(st)) break;
    try { process.kill(st.pid, signal); } catch {}
    await until(ms, () => !alive(st));
  }
  if (!await until(5000, () => !helpers(st).length)) fail(`zostały procesy Chrome tego przebiegu: ${helpers(st).join(", ")}`);
  rmSync(st.profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  rmSync(stateFile(st.dir), { force: true });
  rmSync(viewFile(st), { force: true });
  return main;
}

const seconds = (value, otherwise = 5) => value === undefined ? otherwise * 1000 : Number(value) > 0 ? Number(value) * 1000 : fail("czas podaj w sekundach, np. 10");

// Szerokość strony; przy overflow-x: hidden na html albo body scrollWidth nic nie mówi, więc liczy się to, co ucięte.
// Pomija elementy całe poza ekranem (wysuwane menu) i te, które ucina albo przewija ich własny pojemnik (karuzela).
const widest = () => {
  const root = document.documentElement, cut = (e) => getComputedStyle(e).overflowX !== "visible";
  let most = root.scrollWidth;
  if (!cut(root) && !cut(document.body)) return most;
  for (const e of document.body.querySelectorAll("*")) {
    const r = e.getBoundingClientRect();
    if (r.right <= most + 1 || r.left >= innerWidth || !r.height || !e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
    let up = e.parentElement;
    while (up && up !== document.body && !cut(up)) up = up.parentElement;
    if (!up || up === document.body) most = Math.ceil(r.right);
  }
  return most;
};

const COMMANDS = {
  hold, // uruchamia go start, nie człowiek
  async start(dir, url, flag, hosts) {
    if (Number(process.versions.node.split(".")[0]) < 22) fail(`potrzebny Node 22+, jest ${process.versions.node}`);
    if (!existsSync(CHROME)) fail(`nie ma ${CHROME}, podaj ścieżkę w zmiennej CHROME`);
    given(dir, "folder przebiegu");
    if (!/^https?:\/\//.test(url ?? "")) fail("podaj adres strony, http://…");
    if (flag && !(flag === "--allow" && hosts)) fail("po adresie może być tylko --allow host,host");
    mkdirSync(resolve(dir), { recursive: true });
    dir = realpathSync(resolve(dir));
    if (existsSync(stateFile(dir))) fail(`w ${dir} już jest przeglądarka: użyj jej albo zrób stop`);
    const profile = join(dir, "chrome");
    rmSync(join(profile, "DevToolsActivePort"), { force: true });
    const rules = ["MAP * ~NOTFOUND", ...["127.0.0.1", "localhost", ...(hosts ?? "").split(",").filter(Boolean)].map((h) => `EXCLUDE ${h.trim()}`)].join(" , ");
    const out = openSync(join(dir, "chrome.log"), "a");
    const child = spawn(CHROME, ["--headless=new", "--mute-audio", `--user-data-dir=${profile}`, "--remote-debugging-port=0", "--window-size=1280,800", "--no-first-run", "--no-default-browser-check", "--disable-background-networking", "--disable-component-update", "--disable-sync", "--disable-extensions", "--use-mock-keychain", `--host-resolver-rules=${rules}`, "--enable-logging=stderr", "about:blank"], { detached: true, stdio: ["ignore", out, out] });
    child.on("error", () => {});
    child.unref();
    if (!child.pid) fail(`nie dało się uruchomić ${CHROME}`);
    const st = { dir, url, profile, pid: child.pid, born: born(child.pid), size: VIEWS.desktop, mobile: false, view: "desktop 1280x800" };
    save(st);
    try {
      const portFile = join(profile, "DevToolsActivePort");
      st.port = await until(20000, () => existsSync(portFile) && Number(readFileSync(portFile, "utf8").split("\n")[0])) || fail(`Chrome nie wstał w 20 s, log: ${join(dir, "chrome.log")}`);
      const page = await until(5000, async () => (await fetch(`http://127.0.0.1:${st.port}/json/list`).then((r) => r.json()).catch(() => [])).find((t) => t.type === "page"));
      st.target = page?.id ?? fail("Chrome wstał bez karty");
      save(st);
      rmSync(viewFile(st), { force: true });
      spawn(process.execPath, [fileURLToPath(import.meta.url), "hold", st.dir], { detached: true, stdio: "ignore" }).unref();
      await go(st, url);
    } catch (e) {
      await close(st).catch((x) => say(`sprzątanie po nieudanym starcie: ${x.message}`));
      throw e;
    }
    say(`strona otwarta: ${url}\nfolder przebiegu: ${dir}`);
  },
  async open(dir, url) {
    const st = load(dir);
    if (url && !/^https?:\/\//.test(url)) fail("podaj cały adres, http://…");
    await go(st, url ?? await withPage(st, (page) => page.js("location.href")));
    say(`strona wczytana: ${await withPage(st, (page) => page.js("location.href"))}`);
  },
  async view(dir, name, side) {
    const st = load(dir);
    const own = /^(\d{2,4})x(\d{2,4})$/.exec(name ?? "");
    if (!own && !VIEWS[name]) fail("widok: telefon, tablet, desktop albo <szer>x<wys>");
    if (side && !["pionowo", "poziomo"].includes(side)) fail("po widoku może być pionowo albo poziomo");
    const size = own ? [Number(own[1]), Number(own[2])] : VIEWS[name];
    const sorted = [...size].sort((a, b) => a - b);
    st.size = !side ? size : side === "pionowo" ? sorted : sorted.reverse();
    st.mobile = name !== "desktop" && Math.min(...st.size) < 900 && st.size[0] < 1200;
    st.view = `${own ? "" : name + " "}${st.size.join("x")}`;
    save(st);
    // Nie z innerWidth: na telefonie rośnie razem z za szeroką stroną i różnica wychodzi 0.
    const wide = await withPage(st, async (page) => { await sleep(150); return page.js(`(${widest})()`); }) - st.size[0];
    say(`widok ${st.view}${wide > 0 ? `\nUWAGA: strona jest szersza od widoku o ${wide} px` : ""}`);
  },
  look: (dir) => withPage(load(dir), async (page) => {
    for (const n of await tree(page)) if ((n.name || n.value !== undefined) && n.role !== "RootWebArea") say(`${n.role} „${n.name}”${n.value !== undefined ? ` = „${n.value}”` : ""}${n.state.length ? ` [${n.state.join(", ")}]` : ""}`);
  }),
  click: (dir, name, flag, nr) => withPage(load(dir), async (page) => {
    if (flag && !(flag === "--nr" && Number(nr) > 0)) fail("po nazwie może być tylko --nr <numer>");
    await tap(page, await find(page, CLICKS, given(name, "nazwę elementu"), flag ? Number(nr) : undefined));
    say(`kliknięte „${name}”`);
  }),
  fill: (dir, name, value, flag, nr) => withPage(load(dir), async (page) => {
    if (value === undefined) fail('podaj wartość (pusta: "")');
    if (flag && !(flag === "--nr" && Number(nr) > 0)) fail("po wartości może być tylko --nr <numer>");
    const field = await find(page, FIELDS, given(name, "nazwę pola"), flag ? Number(nr) : undefined);
    await tap(page, field);
    await page.send("Input.dispatchKeyEvent", { type: "keyDown", commands: ["selectAll"] });
    if (value) await page.send("Input.insertText", { text: value });
    else for (const type of ["keyDown", "keyUp"]) await page.send("Input.dispatchKeyEvent", { type, key: "Backspace", code: "Backspace", windowsVirtualKeyCode: 8 });
    const got = await page.on(field.node, "function () { return this.value ?? this.innerText; }");
    if (got !== value) fail(`w polu „${name}” jest „${got}”, a nie „${value}”`);
    say(`„${name}” = „${value}”`);
  }),
  select: (dir, name, option, flag, nr) => withPage(load(dir), async (page) => {
    if (option === undefined) fail("podaj napis opcji");
    if (flag && !(flag === "--nr" && Number(nr) > 0)) fail("po opcji może być tylko --nr <numer>");
    const { node } = await find(page, ["combobox", "listbox"], given(name, "nazwę listy"), flag ? Number(nr) : undefined);
    // Rozwiniętej listy Chrome nie rysuje na stronie, więc wybór idzie przez jej zdarzenia.
    const why = await page.on(node, `function (want) {
      if (this.tagName !== "SELECT") return "to nie jest <select>: rozwiń ją przez click i kliknij opcję";
      const o = [...this.options].find((x) => x.text.trim() === want);
      if (!o || o.disabled) return (o ? "opcja jest nieaktywna" : "nie ma takiej opcji") + "; są: " + [...this.options].map((x) => x.text.trim()).join(", ");
      this.focus(); o.selected = true;
      for (const type of ["input", "change"]) this.dispatchEvent(new Event(type, { bubbles: true }));
      return "";
    }`, option);
    if (why) fail(`„${name}” / „${option}”: ${why}`);
    say(`„${name}” = „${option}”`);
  }),
  press: (dir, name, ms) => withPage(load(dir), async (page) => {
    if (!keyOf(name)) fail(`klawisz: ${Object.keys(KEYS).join(", ")}, litera albo cyfra`);
    if (ms !== undefined && !(Number(ms) > 0 && Number(ms) <= 10000)) fail("czas trzymania podaj w milisekundach, najwyżej 10000");
    const where = await page.js(`(() => { const e = document.activeElement; return e && e !== document.body ? (e.getAttribute("aria-label") || e.innerText || e.id || e.tagName).slice(0, 60) : "stronie, nic nie ma fokusu"; })()`);
    await key(page, name, Number(ms ?? 0));
    say(`${name}${ms ? ` przez ${ms} ms` : ""} w: ${where}`);
  }),
  see: (dir, ...args) => withPage(load(dir), async (page) => {
    const [[what, time], opt] = parse(args, PLACE), at = opt.in?.[0];
    given(what, "tekst");
    if (at) await texts(page, at); // zły selektor ma paść od razu, a nie po czasie
    const line = await until(seconds(time), async () => (await texts(page, at).catch(() => [])).find((l) => opt.exact ? l === what : l.includes(what)));
    say(line !== undefined ? `widać${placed(opt)}: ${line.slice(0, 300)}` : fail(`nie widać „${what}”${placed(opt)}; jest:\n${(await texts(page, at)).join("\n").slice(0, 1500) || "(nic)"}`));
  }),
  gone: (dir, ...args) => withPage(load(dir), async (page) => {
    const [[what, time], opt] = parse(args, PLACE), at = opt.in?.[0];
    given(what, "tekst");
    if (at) await texts(page, at);
    if (!await until(seconds(time), async () => { const now = await texts(page, at).catch(() => null); return now && !now.some((l) => opt.exact ? l === what : l.includes(what)); })) fail(`dalej widać „${what}”${placed(opt)}`);
    say(`nie widać „${what}”${placed(opt)}`);
  }),
  count: (dir, where, many, time) => withPage(load(dir), async (page) => {
    given(where, 'elementy: "css=…"');
    if (!/^\d+$/.test(many ?? "")) fail("podaj, ile ma być elementów");
    let now = await texts(page, where);
    // Dwa razy pod rząd: lista, która dopiero się wypełnia, przechodzi przez każdą liczbę. Nieudany odczyt to nie zero.
    const ok = await until(seconds(time), async () => { now = await texts(page, where).catch(() => null); if (now?.length !== Number(many)) return false; await sleep(300); now = await texts(page, where).catch(() => null); return now?.length === Number(many); });
    if (!ok) fail(`${where}: jest ${now?.length ?? "nie wiadomo ile (nieudany odczyt)"}, a nie ${many}`);
    say(`${where}: ${now.length}`);
  }),
  list: (dir, ...args) => withPage(load(dir), async (page) => {
    const [[where, ...want], { only }] = parse(args, { "--only": "bez wartości" });
    given(where, 'elementy: "css=…"');
    let now = await texts(page, where);
    const ok = await until(5000, async () => { now = await texts(page, where).catch(() => []); return now.length > 0 && (!only || now.length === want.length) && want.every((w, i) => now[i]?.includes(w) || flat(now[i] ?? "").includes(w)); });
    const shown = now.slice(0, 60).map((l, i) => `${i + 1}. ${flat(l).slice(0, 160)}`).join("\n");
    if (!ok) fail(now.length ? `${only ? "lista" : "kolejność"} jest inna niż ${want.map((w) => `„${w}”`).join(", ")}:\n${shown}` : `nie widać żadnego ${where}`);
    say(shown);
  }),
  url: (dir, want, time) => withPage(load(dir), async (page) => {
    given(want, "ścieżkę albo adres");
    let now = "";
    const same = () => { const u = new URL(now), w = new URL(want, now); return u.origin === w.origin && u.pathname === w.pathname && u.search === w.search && (!w.hash || u.hash === w.hash); };
    if (!await until(seconds(time), async () => { now = await page.js("location.href").catch(() => now); return now && same(); })) fail(`adres to ${now}, a nie ${want}`);
    say(`adres: ${now}`);
  }),
  wait: (dir, expression, time) => withPage(load(dir), async (page) => {
    given(expression, "wyrażenie");
    let last = "";
    const ok = await until(seconds(time), async () => { try { last = await page.js(expression); return last; } catch (e) { last = e.message; return false; } });
    if (!ok) fail(`dalej nieprawdziwe: ${expression} (jest: ${JSON.stringify(last)})`);
    say(`${expression} = ${JSON.stringify(ok)}`);
  }),
  shot(dir, name) {
    const st = load(dir);
    if (!/^[\w-]+$/.test(name ?? "")) fail("nazwa zrzutu: litery bez ogonków, cyfry, myślniki");
    return withPage(st, async (page) => {
      const nr = String(Math.max(0, ...readdirSync(st.dir).map((f) => Number(/^(\d+)-.*\.png$/.exec(f)?.[1] ?? 0))) + 1).padStart(2, "0");
      const file = join(st.dir, `${nr}-${name}.png`);
      const png = Buffer.from((await page.send("Page.captureScreenshot", { format: "png" })).data, "base64");
      if (png.length < 1000 || png.toString("latin1", 1, 4) !== "PNG") fail("Chrome oddał pusty zrzut");
      writeFileSync(file, png, { flag: "wx" });
      say(`zrzut ${file} (${st.view})`);
    });
  },
  async errors(dir, ...args) {
    const [plain, { skip = [] }] = parse(args, { "--skip": "wartość" });
    if (plain.length) fail(`nie rozumiem „${plain[0]}”: errors <folder> [--skip "<fragment>"]`);
    const st = load(dir);
    (await connect(st)).close(); // Chrome, który padł, to też błąd
    const list = problems(st).filter((l) => !skip.some((s) => l.includes(s)));
    if (list.length) fail(`błędy strony: ${list.length}\n${list.slice(0, 10).join("\n")}`);
    say(`bez błędów skryptów i nieudanych zapytań${skip.length ? ` poza: ${skip.join(", ")}` : ""}`);
  },
  async doctor(dir) {
    const st = load(dir);
    const at = await withPage(st, (page) => page.js("location.href"));
    if (!/^https?:/.test(at)) fail(`karta nie pokazuje strony, tylko ${at}: open <folder> <adres>`);
    say(`OK: Chrome PID ${st.pid}, strona ${at}, widok ${st.view}`);
  },
  async stop(dir) {
    const at = resolve(given(dir, "folder przebiegu"));
    if (!existsSync(stateFile(at))) return say(existsSync(at) ? `w ${at} nie ma już przeglądarki` : fail(`nie ma folderu ${at}`));
    const st = load(at);
    const list = existsSync(join(st.dir, "chrome.log")) ? problems(st) : [];
    say(await close(st) ? `Chrome zamknięty (PID ${st.pid})` : "Chrome już nie działał");
    if (list.length) say(`UWAGA, błędy strony: ${list.length}\n${list.slice(0, 5).join("\n")}`);
    say(`dowody: ${st.dir}`);
  },
};

const [name, ...args] = process.argv.slice(2);
if (!name || name === "--help" || name === "-h") console.log(HELP);
else Promise.resolve().then(() => Object.hasOwn(COMMANDS, name) ? COMMANDS[name](...args) : fail(`nie ma polecenia ${name}; lista: browser.mjs --help`)).catch((e) => { console.error(`PORAŻKA: ${e.message}`); process.exitCode = 1; });

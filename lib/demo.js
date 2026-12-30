// Prospect-CRM (/crm) en persoonlijke demo's (/demo/<token>).
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { retell } = require("./retell");
const { scrape, normalizeUrl } = require("./scrape");

const AGENTS = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "retell", "agents.json"), "utf8"));
const VIEWS = path.join(__dirname, "..", "views");
const PASSWORD = process.env.CRM_WACHTWOORD || "";
const LIVE = Boolean(process.env.RETELL_API_KEY || process.env.RETELL_VIA_PROXY);
const MAX_CALLS_DEMO = 20;   // per prospect per dag
const MAX_CALLS_TOTAL = 100; // alle demo's samen per dag

let store = null;
try { store = require("./store"); } catch (e) { console.error("CRM-opslag onleesbaar, CRM staat uit:", e.message); }

// Velden die je in het CRM kunt aanpassen, met maximale lengte.
const FIELDS = { bedrijfsnaam: 100, website: 300, telefoon: 40, plaats: 80, ondernemer: 60, diensten: 1000, niet_aanbod: 500, werkgebied: 500, prijzen: 500, terugbeltermijn: 120, website_info: 2000, notitie: 2000 };
const FROM_SITE = ["bedrijfsnaam", "telefoon", "plaats", "ondernemer", "diensten", "niet_aanbod", "werkgebied", "prijzen", "terugbeltermijn", "website_info"];
const FASES = ["nieuw", "gebeld", "afspraak", "demo gehad", "klant", "afgevallen"];

const clean = (v, max) => (typeof v === "string" ? v.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ").replace(/\{\{|\}\}/g, "").trim().slice(0, max) : "");
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* ---------- website lezen ---------- */

async function readSite(tekst) {
  const chat = await retell("POST", "/create-chat", { agent_id: AGENTS.lezer });
  try {
    const r = await retell("POST", "/create-chat-completion", { chat_id: chat.chat_id, content: tekst }, 60000);
    const answer = r.messages.filter((m) => m.role === "agent").map((m) => m.content).join("");
    return JSON.parse(answer.slice(answer.indexOf("{"), answer.lastIndexOf("}") + 1));
  } finally {
    retell("PATCH", "/end-chat/" + chat.chat_id).catch(() => {});
  }
}

function refreshStatus(p) {
  p.status = p.bedrijfsnaam && p.diensten ? "klaar" : "aanvullen";
}

async function process1(p) {
  p.status = "bezig"; p.fout = "";
  try {
    const site = await scrape(p.website);
    let facts = {};
    if (site.tekst.length < 200) p.fout = "Er staat bijna geen leesbare tekst op de website. Vul de gegevens zelf aan.";
    else if (!LIVE) p.fout = "Website gelezen, maar de gegevens zijn niet ingevuld omdat de Retell-sleutel ontbreekt.";
    else {
      facts = await readSite(site.tekst).catch((e) => {
        console.error("Websitelezer mislukt", p.id, e.message);
        p.fout = "De website is gelezen, maar het samenvatten lukte niet. Probeer opnieuw of vul zelf aan.";
        return {};
      });
    }
    for (const k of FROM_SITE) {
      if (p.handmatig.includes(k)) continue; // wat jij zelf invulde blijft staan
      const v = clean(facts[k], FIELDS[k]) || clean(site.basis[k], FIELDS[k]);
      if (v) p[k] = v;
    }
    p.paginas = site.paginas;
    p.gelezen_op = new Date().toISOString();
  } catch (e) {
    p.fout = "Website niet gelezen: " + e.message + ". Vul de gegevens zelf aan.";
  }
  refreshStatus(p);
  if (store.byId(p.id)) store.save();
}

const queue = [];
let running = 0;
function enqueue(p) {
  p.status = "wachtrij";
  if (!queue.includes(p)) queue.push(p);
  pump();
}
function pump() {
  while (running < 2 && queue.length) {
    const p = queue.shift();
    if (!store.byId(p.id)) continue;
    running++;
    process1(p).catch((e) => console.error("Inlezen mislukt", e)).finally(() => { running--; pump(); });
  }
}
// Na een herstart: afmaken wat nog in de wachtrij stond.
if (store) for (const p of store.all()) if (["wachtrij", "bezig"].includes(p.status)) enqueue(p);

function createProspect(data) {
  const p = { id: crypto.randomUUID(), token: crypto.randomBytes(9).toString("base64url"), aangemaakt: new Date().toISOString(), fase: "nieuw", status: "aanvullen", fout: "", paginas: [], handmatig: [] };
  for (const k of Object.keys(FIELDS)) p[k] = clean(data[k], FIELDS[k]);
  p.website = normalizeUrl(p.website);
  p.handmatig = FROM_SITE.filter((k) => p[k]);
  if (!p.bedrijfsnaam && !p.website) return null;
  store.add(p);
  if (p.website) enqueue(p); else refreshStatus(p);
  return p;
}

/* ---------- gesprek ---------- */

function variables(p) {
  const wie = p.ondernemer || "onze dakdekker";
  return {
    agentnaam: "Eva",
    aanspreekvorm: "u",
    bedrijfsnaam: p.bedrijfsnaam || "het dakdekkersbedrijf",
    ondernemer: wie,
    ondernemer_opening: wie[0].toUpperCase() + wie.slice(1),
    plaats: p.plaats || "onbekend",
    diensten: p.diensten || "lekkages, dakreparatie, onderhoud, plat dak, pannendak, dakgoten, dakisolatie",
    niet_aanbod: p.niet_aanbod || "onbekend",
    werkgebied: p.werkgebied || "onbekend",
    minimale_opdracht: "onbekend",
    prijsindicatie_toegestaan: p.prijzen ? "alleen deze prijzen van de website: " + p.prijzen : "geen eigen prijzen noemen",
    terugbeltermijn: p.terugbeltermijn || "bij spoed zo snel mogelijk, anders binnen 1 werkdag",
    website_info: p.website_info || "onbekend",
  };
}

let day = { date: "", total: 0, per: {} };
function takeCall(id) {
  const date = new Date().toISOString().slice(0, 10);
  if (day.date !== date) day = { date, total: 0, per: {} };
  if (day.total >= MAX_CALLS_TOTAL || (day.per[id] || 0) >= MAX_CALLS_DEMO) return false;
  day.total++; day.per[id] = (day.per[id] || 0) + 1;
  return true;
}

/* ---------- http ---------- */

const PRIVATE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "same-origin", "X-Frame-Options": "DENY", "X-Content-Type-Options": "nosniff" };
function json(res, status, data, extra) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", ...PRIVATE, ...extra });
  res.end(JSON.stringify(data));
}
function page(res, status, name, values = {}) {
  const html = fs.readFileSync(path.join(VIEWS, name), "utf8").replace(/\[\[(\w+)\]\]/g, (_, k) => esc(values[k] ?? ""));
  res.writeHead(status, { "Content-Type": "text/html; charset=utf-8", ...PRIVATE });
  res.end(html);
}
async function body(req, max = 100000) {
  if (!/^application\/json(?:;|$)/i.test(req.headers["content-type"] || "")) return null; // blokkeert ook formulieren vanaf andere sites
  let raw = "";
  for await (const c of req) { raw += c; if (raw.length > max) return null; }
  try { const d = JSON.parse(raw); return d && typeof d === "object" && !Array.isArray(d) ? d : null; } catch { return null; }
}

const secret = crypto.scryptSync(PASSWORD || crypto.randomBytes(16), "aivy-crm", 32);
const sign = (v) => crypto.createHmac("sha256", secret).update(v).digest("base64url");
const same = (a, b) => { const x = crypto.createHash("sha256").update(a).digest(), y = crypto.createHash("sha256").update(b).digest(); return crypto.timingSafeEqual(x, y); };
function loggedIn(req) {
  const m = (req.headers.cookie || "").match(/(?:^|;\s*)aivy_crm=(\d+)\.([\w-]+)/);
  return Boolean(PASSWORD && m && Number(m[1]) > Date.now() && same(sign(m[1]), m[2]));
}
let logins = { start: 0, fails: 0 };

async function crmApi(req, res, parts) {
  if (!PASSWORD || !store) return json(res, 503, { error: !store ? "De opslag van het CRM is onleesbaar." : "Het CRM staat nog uit: stel CRM_WACHTWOORD in." });
  if (parts[0] === "login" && req.method === "POST") {
    const now = Date.now();
    if (now - logins.start > 300000) logins = { start: now, fails: 0 };
    if (logins.fails >= 10) return json(res, 429, { error: "Te veel pogingen. Wacht vijf minuten." });
    const d = await body(req, 2000);
    if (!d || !same(String(d.wachtwoord || ""), PASSWORD)) { logins.fails++; return json(res, 401, { error: "Dat wachtwoord klopt niet." }); }
    const exp = String(now + 30 * 86400000);
    const secure = req.headers["x-forwarded-proto"] === "https" ? "; Secure" : "";
    return json(res, 200, { ok: true }, { "Set-Cookie": `aivy_crm=${exp}.${sign(exp)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=2592000${secure}` });
  }
  if (!loggedIn(req)) return json(res, 401, { error: "Log eerst in." });
  if (parts[0] === "uitloggen" && req.method === "POST") return json(res, 200, { ok: true }, { "Set-Cookie": "aivy_crm=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0" });
  if (parts[0] !== "prospects") return json(res, 404, { error: "Niet gevonden" });

  if (parts.length === 1 && req.method === "GET") return json(res, 200, { prospects: store.all(), fases: FASES, bellen: LIVE, blijvend: store.persistent });
  if (parts.length === 1 && req.method === "POST") {
    const d = await body(req);
    const rows = d && Array.isArray(d.prospects) ? d.prospects.slice(0, 300) : null;
    if (!rows) return json(res, 400, { error: "Ongeldige invoer" });
    const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
    const known = new Set(store.all().map((p) => host(p.website) || p.bedrijfsnaam.toLowerCase()));
    let added = 0, skipped = 0;
    const ids = [];
    for (const r of rows) {
      if (!r || typeof r !== "object") { skipped++; continue; }
      const key = host(normalizeUrl(r.website)) || clean(r.bedrijfsnaam, 100).toLowerCase();
      if (!key || known.has(key)) { skipped++; continue; }
      const p = createProspect(r);
      if (p) { known.add(key); added++; ids.push(p.id); } else skipped++;
    }
    store.save();
    return json(res, 200, { added, skipped, ids });
  }
  const p = store.byId(parts[1]);
  if (!p) return json(res, 404, { error: "Deze prospect bestaat niet meer." });
  if (parts[2] === "inlezen" && req.method === "POST") {
    if (!p.website) return json(res, 422, { error: "Vul eerst een website in." });
    if (!["wachtrij", "bezig"].includes(p.status)) enqueue(p);
    store.save();
    return json(res, 200, p);
  }
  if (parts.length === 2 && req.method === "PATCH") {
    const d = await body(req);
    if (!d) return json(res, 400, { error: "Ongeldige invoer" });
    if (typeof d.website === "string" && d.website.trim() && !normalizeUrl(d.website)) return json(res, 422, { error: "Dat websiteadres klopt niet." });
    for (const k of Object.keys(FIELDS)) {
      if (typeof d[k] !== "string") continue;
      const v = k === "website" ? normalizeUrl(d[k]) : clean(d[k], FIELDS[k]);
      if (v === p[k]) continue;
      p[k] = v;
      if (FROM_SITE.includes(k)) p.handmatig = v ? [...new Set([...p.handmatig, k])] : p.handmatig.filter((x) => x !== k);
    }
    if (FASES.includes(d.fase)) p.fase = d.fase;
    if (!["wachtrij", "bezig"].includes(p.status)) refreshStatus(p);
    store.save();
    return json(res, 200, p);
  }
  if (parts.length === 2 && req.method === "DELETE") { store.remove(p.id); return json(res, 200, { ok: true }); }
  return json(res, 405, { error: "Niet toegestaan" });
}

async function demoApi(req, res, parts) {
  const p = store && store.byToken(parts[0]);
  if (!p || parts[1] !== "gesprek") return json(res, 404, { error: "Deze demo bestaat niet." });
  if (parts.length === 2 && req.method === "POST") {
    if (!(await body(req, 1000))) return json(res, 400, { error: "Ongeldige invoer" });
    if (!LIVE) return json(res, 503, { error: "Bellen met Aivy staat nog niet aan." });
    if (!takeCall(p.id)) return json(res, 429, { error: "Het maximum aantal demogesprekken voor vandaag is bereikt." });
    const places = [p.plaats, ...p.werkgebied.split(/[,;]/)].map((s) => s.trim()).filter((s) => s && s.length < 30).slice(0, 15);
    const call = await retell("POST", "/v3/create-web-call", {
      agent_id: AGENTS.voice,
      retell_llm_dynamic_variables: variables(p),
      metadata: { prospect: p.id },
      agent_override: { agent: { boosted_keywords: ["dakkapel", "bitumen", "EPDM", "dakgoot", "dakpannen", "VvE", "lekkage", ...places] } },
    });
    return json(res, 200, { callId: call.call_id, accessToken: call.access_token, transport: call.transport, iceServers: call.ice_servers });
  }
  if (parts.length === 3 && req.method === "GET" && /^call_\w+$/.test(parts[2])) {
    const call = await retell("GET", "/v2/get-call/" + parts[2]);
    if (!call.metadata || call.metadata.prospect !== p.id) return json(res, 404, { error: "Gesprek niet gevonden." });
    const a = call.call_analysis;
    if (!a) return json(res, 200, { klaar: false });
    const c = a.custom_analysis_data || {};
    const out = { klaar: true };
    for (const k of ["score", "naam", "terugbelnummer", "beste_belmoment", "soort_werk", "type_dak", "leeftijd_dak", "adres", "termijn", "eigendom", "budget"]) if (c[k]) out[k] = String(c[k]);
    return json(res, 200, out);
  }
  return json(res, 405, { error: "Niet toegestaan" });
}

// Geeft true terug als dit verzoek hier is afgehandeld.
function handle(req, res, pathname) {
  const parts = pathname.split("/").filter(Boolean);
  const guard = (promise) => promise.catch((e) => {
    console.error("Demo-fout", e.message);
    if (!res.headersSent) json(res, 502, { error: "Dat lukte nu niet. Probeer het zo nog eens." }); else res.end();
  });
  if (pathname === "/crm" || pathname === "/crm/") { page(res, 200, loggedIn(req) ? "crm.html" : "login.html"); return true; }
  if (parts[0] === "demo" && parts.length === 2) {
    const p = store && store.byToken(parts[1]);
    if (!p) return false;
    page(res, 200, "demo.html", { bedrijf: p.bedrijfsnaam || "jouw bedrijf", token: p.token });
    return true;
  }
  if (parts[0] === "api" && parts[1] === "crm") { guard(crmApi(req, res, parts.slice(2))); return true; }
  if (parts[0] === "api" && parts[1] === "demo") { guard(demoApi(req, res, parts.slice(2))); return true; }
  return false;
}

module.exports = { handle, variables };

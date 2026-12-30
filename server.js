const http = require("http");
const fs = require("fs");
const path = require("path");
const demo = require("./lib/demo");

const PORT = process.env.PORT || 8080;
const ROOT = path.join(__dirname, "public");
const WEBHOOK = process.env.LEAD_WEBHOOK_URL || "";
const VISIBILITY_WEBHOOK = process.env.AIVY_VISIBILITY_LEAD_WEBHOOK_URL || WEBHOOK;
function livePaymentLink(value) {
  try {
    const link = new URL(value);
    if (link.protocol === "https:" && link.hostname === "buy.stripe.com" &&
        !link.username && !link.password && !link.port &&
        /^\/[A-Za-z0-9]+$/.test(link.pathname)) {
      link.search = "";
      link.hash = "";
      return link.href;
    }
  } catch {}
  return "";
}
const PAYMENT_LINK = livePaymentLink(process.env.AIVY_VISIBILITY_PAYMENT_LINK || "");
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
};

function send(res, status, body, type = "text/plain; charset=utf-8") {
  res.writeHead(status, { "Content-Type": type });
  res.end(body);
}

async function handleLead(req, res) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 20000) return send(res, 413, "Te groot");
  }
  let data;
  try { data = JSON.parse(raw); } catch { return send(res, 400, "Ongeldig"); }
  const allowed = ["naam", "bedrijf", "branche", "medewerkers", "telefoon", "email", "pagina"];
  const lead = { ontvangen: new Date().toISOString() };
  for (const k of allowed) if (data[k]) lead[k] = String(data[k]).slice(0, 300);
  if (!lead.naam || !lead.telefoon) return send(res, 400, "Naam en telefoon zijn verplicht");
  console.log("NIEUWE AANVRAAG", JSON.stringify(lead));
  if (WEBHOOK) {
    try {
      await fetch(WEBHOOK, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(lead) });
    } catch (e) { console.error("Webhook mislukt", e.message); }
  }
  send(res, 200, JSON.stringify({ ok: true }), "application/json");
}

function json(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(data));
}

// Protect the public form from excessive requests without retaining client addresses.
let visibilityWindow = { start: 0, count: 0 };
async function handleVisibilityLead(req, res) {
  if (req.headers["sec-fetch-site"] === "cross-site") return json(res, 403, { error: "Ongeldige aanvraag." });
  if (!/^application\/json(?:;|$)/i.test(req.headers["content-type"] || "")) return json(res, 415, { error: "Ongeldige aanvraag." });
  const now = Date.now();
  if (now - visibilityWindow.start >= 60000) visibilityWindow = { start: now, count: 0 };
  if (++visibilityWindow.count > 60) return json(res, 429, { error: "Te veel aanvragen. Probeer het over een minuut opnieuw." });
  let raw = "";
  try {
    for await (const chunk of req) {
      raw += chunk;
      if (Buffer.byteLength(raw) > 8192) return json(res, 413, { error: "Aanvraag is te groot." });
    }
  } catch { return json(res, 400, { error: "Aanvraag kon niet worden gelezen." }); }
  let data;
  try { data = JSON.parse(raw); } catch { return json(res, 400, { error: "Ongeldige aanvraag." }); }
  if (!data || typeof data !== "object" || Array.isArray(data)) return json(res, 400, { error: "Ongeldige aanvraag." });
  if (data.extra) return json(res, 400, { error: "Ongeldige aanvraag." });
  const company = typeof data.company === "string" ? data.company.trim() : "";
  const email = typeof data.email === "string" ? data.email.trim() : "";
  const website = typeof data.website === "string" ? data.website.trim() : "";
  if (!company || company.length > 100) return json(res, 422, { error: "Vul je bedrijfsnaam in." });
  if (email.length > 150 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json(res, 422, { error: "Vul een geldig e-mailadres in." });
  let domain;
  try {
    if (!website || website.length > 250 || /\s/.test(website)) throw new Error();
    const parsed = new URL(/^https?:\/\//i.test(website) ? website : "https://" + website);
    if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password || parsed.port ||
        !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$/i.test(parsed.hostname)) throw new Error();
    domain = parsed.hostname;
  } catch { return json(res, 422, { error: "Vul een geldig websiteadres in, bijvoorbeeld www.bedrijf.nl." }); }
  if (!["scan", "abonnement"].includes(data.intent)) return json(res, 422, { error: "Kies een geldige aanvraag." });
  const lead = {
    ontvangen: new Date().toISOString(),
    dienst: "ai-vindbaarheid",
    intent: data.intent,
    bedrijf: company,
    website: domain,
    email,
    marketing_toestemming: data.marketing === "yes",
    pagina: "/ai-vindbaarheid/"
  };
  console.log("NIEUWE AI-VINDBAARHEID AANVRAAG", JSON.stringify(lead));
  if (VISIBILITY_WEBHOOK) {
    try {
      const result = await fetch(VISIBILITY_WEBHOOK, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(lead),
        signal: AbortSignal.timeout(5000)
      });
      if (!result.ok) console.error("AI-vindbaarheid webhook mislukt: HTTP", result.status);
    } catch { console.error("AI-vindbaarheid webhook mislukt"); }
  }
  return json(res, 200, { ok: true });
}

http.createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname === "/health") return send(res, 200, "ok");
  if (url.pathname === "/favicon.ico") { res.writeHead(301, { Location: "/logo.svg" }); return res.end(); }
  if (url.pathname === "/api/aanvraag" && req.method === "POST") return handleLead(req, res);
  if (url.pathname === "/api/ai-vindbaarheid/config" && req.method === "GET") return json(res, 200, { checkoutAvailable: Boolean(PAYMENT_LINK) });
  if (url.pathname === "/api/ai-vindbaarheid/aanvraag" && req.method === "POST") {
    return handleVisibilityLead(req, res).catch(() => {
      if (!res.headersSent) json(res, 500, { error: "Versturen lukt nu niet. Probeer het later opnieuw." });
      else res.end();
    });
  }
  if (url.pathname === "/ai-vindbaarheid/bestellen" && req.method === "GET") {
    res.writeHead(303, { Location: PAYMENT_LINK || "/ai-vindbaarheid/#prijzen", "Cache-Control": "no-store" });
    return res.end();
  }

  if (demo.handle(req, res, url.pathname)) return;

  let p;
  try { p = decodeURIComponent(url.pathname); } catch { return send(res, 400, "Ongeldig"); }
  if (p.endsWith("/")) p += "index.html";
  const file = path.normalize(path.join(ROOT, p));
  if (!file.startsWith(ROOT)) return send(res, 403, "Verboden");
  fs.stat(file, (err, st) => {
    if (!err && st.isDirectory()) {
      res.writeHead(301, { Location: url.pathname + "/" });
      return res.end();
    }
    if (err) {
      return fs.readFile(path.join(ROOT, "404.html"), (e2, buf) =>
        e2 ? send(res, 404, "Niet gevonden") : send(res, 404, buf, TYPES[".html"]));
    }
    res.writeHead(200, {
      "Content-Type": TYPES[path.extname(file)] || "application/octet-stream",
      "Cache-Control": url.search ? "public, max-age=31536000, immutable" : "no-cache",
      "Last-Modified": st.mtime.toUTCString(),
    });
    fs.createReadStream(file).pipe(res);
  });
}).listen(PORT, () => console.log(`Aivy-website draait op poort ${PORT}`));

const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 8080;
const ROOT = path.join(__dirname, "public");
const WEBHOOK = process.env.LEAD_WEBHOOK_URL || "";
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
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

http.createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname === "/health") return send(res, 200, "ok");
  if (url.pathname === "/favicon.ico") { res.writeHead(301, { Location: "/logo.svg" }); return res.end(); }
  if (url.pathname === "/api/aanvraag" && req.method === "POST") return handleLead(req, res);

  let p = decodeURIComponent(url.pathname);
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

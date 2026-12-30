// Leest de website van een prospect: homepage plus de nuttigste onderliggende pagina's, als platte tekst.
const http = require("http");
const https = require("https");
const dns = require("dns");
const net = require("net");
const zlib = require("zlib");

const UA = "Mozilla/5.0 (compatible; AivyWebsiteReader/1.0)";
const MAX_BYTES = 3 * 1024 * 1024;
const MAX_PAGES = 7;
const MAX_TEXT = 24000;

const blocked = new net.BlockList();
[["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
 ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 4], ["240.0.0.0", 4]].forEach(([a, n]) => blocked.addSubnet(a, n, "ipv4"));

// Alleen openbare adressen: voorkomt dat een ingevulde of doorgestuurde url het interne netwerk bereikt.
function isPublic(ip) {
  if (net.isIPv4(ip)) return !blocked.check(ip, "ipv4");
  if (!/^[23]/.test(ip)) return false; // alleen global unicast 2000::/3 (sluit ::1, fc00::, fe80::, ::ffff: uit)
  return !/^(2002:|2001:0?:|2001:0{1,4}:)/i.test(ip); // 6to4 en Teredo kunnen een intern IPv4-adres bevatten
}

function guardedLookup(host, opts, cb) {
  dns.lookup(host, { ...opts, all: true }, (err, list) => {
    if (err) return cb(err);
    const ok = list.filter((a) => isPublic(a.address));
    if (!ok.length) return cb(new Error("adres niet toegestaan"));
    if (opts.all) return cb(null, ok);
    cb(null, ok[0].address, ok[0].family);
  });
}

function normalizeUrl(value) {
  const raw = String(value || "").trim();
  if (!raw || raw.length > 300 || /\s/.test(raw)) return "";
  try {
    const u = new URL(/^https?:\/\//i.test(raw) ? raw : "https://" + raw);
    if (!["http:", "https:"].includes(u.protocol) || u.username || u.password || u.port || net.isIP(u.hostname) || !u.hostname.includes(".")) return "";
    u.hash = "";
    return u.href;
  } catch { return ""; }
}

function getOnce(url, { allowPrivate, timeout = 12000 } = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    if (!allowPrivate && (net.isIP(u.hostname.replace(/[[\]]/g, "")) || u.port || !/^https?:$/.test(u.protocol))) return reject(new Error("adres niet toegestaan"));
    const req = (u.protocol === "https:" ? https : http).get(u, {
      lookup: allowPrivate ? undefined : guardedLookup,
      headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml,text/plain;q=0.8", "Accept-Language": "nl-NL,nl;q=0.9", "Accept-Encoding": "gzip, deflate, br" },
    }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        clearTimeout(timer);
        return resolve({ redirect: new URL(res.headers.location, u).href });
      }
      const enc = (res.headers["content-encoding"] || "").toLowerCase();
      const dec = enc === "gzip" ? zlib.createGunzip() : enc === "br" ? zlib.createBrotliDecompress() : enc === "deflate" ? zlib.createInflate() : null;
      const stream = dec ? res.pipe(dec) : res;
      const chunks = [];
      let size = 0;
      const fail = (e) => { clearTimeout(timer); req.destroy(); reject(e); };
      stream.on("data", (c) => { size += c.length; if (size > MAX_BYTES) return fail(new Error("pagina te groot")); chunks.push(c); });
      stream.on("error", fail);
      res.on("error", fail);
      stream.on("end", () => {
        clearTimeout(timer);
        const buf = Buffer.concat(chunks);
        const type = res.headers["content-type"] || "";
        const charset = (type.match(/charset=["']?([\w-]+)/i) || buf.subarray(0, 2048).toString("latin1").match(/<meta[^>]+charset=["']?([\w-]+)/i) || [])[1] || "utf-8";
        let body;
        try { body = new TextDecoder(charset).decode(buf); } catch { body = buf.toString("utf8"); }
        resolve({ status: res.statusCode, type, body, url: u.href });
      });
    });
    const timer = setTimeout(() => req.destroy(new Error("website reageert te traag")), timeout);
    req.on("error", (e) => { clearTimeout(timer); reject(e); });
  });
}

async function get(url, opts) {
  for (let i = 0; i < 6; i++) {
    const r = await getOnce(url, opts);
    if (!r.redirect) return r;
    url = r.redirect;
  }
  throw new Error("te veel doorverwijzingen");
}

// robots.txt: het blok voor alle bots (*), langste regel wint.
function robotsAllows(txt, pathname) {
  let agents = [], inRules = false, best = { len: -1, allow: true };
  for (const line of txt.split(/\r?\n/)) {
    const m = line.replace(/#.*/, "").match(/^\s*([\w-]+)\s*:\s*(.*?)\s*$/);
    if (!m) continue;
    const key = m[1].toLowerCase();
    if (key === "user-agent") { if (inRules) { agents = []; inRules = false; } agents.push(m[2]); continue; }
    if (key !== "allow" && key !== "disallow") continue;
    inRules = true;
    if (!agents.includes("*") || !m[2]) continue;
    const re = new RegExp("^" + m[2].replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*+/g, ".*").replace(/\$(?!$)/g, "\\$"));
    if (re.test(pathname) && (m[2].length > best.len || (m[2].length === best.len && key === "allow"))) best = { len: m[2].length, allow: key === "allow" };
  }
  return best.allow;
}

const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", euro: "€", eacute: "é", euml: "ë", iuml: "ï", ouml: "ö", uuml: "ü", egrave: "è", agrave: "à", ndash: "-", mdash: "-", rsquo: "'", lsquo: "'", ldquo: '"', rdquo: '"', hellip: "...", copy: "©", reg: "®", bull: "•", middot: "·", sup2: "²", deg: "°" };
function decode(s) {
  return s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => {
    if (e[0] === "#") {
      const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : " ";
    }
    return ENT[e] ?? ENT[e.toLowerCase()] ?? m;
  });
}

function parsePage(html, url) {
  const attr = (tag, name) => decode((tag.match(new RegExp("\\b" + name + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)')", "i")) || []).slice(1).find((x) => x !== undefined) || "");
  const title = decode((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "").trim();
  const meta = {};
  for (const tag of html.match(/<meta\b[^>]*>/gi) || []) {
    const k = (attr(tag, "property") || attr(tag, "name")).toLowerCase();
    if (k && !meta[k]) meta[k] = attr(tag, "content").trim();
  }
  const orgs = [];
  for (const m of html.matchAll(/<script[^>]+ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const walk = (o, d = 0) => {
        if (!o || typeof o !== "object" || d > 5) return;
        if (Array.isArray(o)) return o.forEach((x) => walk(x, d + 1));
        if (o["@graph"]) walk(o["@graph"], d + 1);
        if (o.name && (o.telephone || o.address || /Organization|Business|Contractor/i.test(String(o["@type"])))) orgs.push(o);
      };
      walk(JSON.parse(m[1]));
    } catch {}
  }
  const links = [];
  for (const m of html.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)) {
    const href = attr(m[0].slice(0, m[0].indexOf(">") + 1), "href");
    if (!href) continue;
    if (/^tel:/i.test(href)) { meta.tel = meta.tel || href.slice(4).trim(); continue; }
    try { const u = new URL(href, url); u.hash = ""; links.push({ url: u.href, label: m[1].replace(/<[^>]+>/g, " ") }); } catch {}
  }
  const text = decode(html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|template|iframe|head)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/?(p|div|br|li|ul|ol|h[1-6]|tr|section|article|header|footer|nav|main|table|details|summary|dt|dd|button)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " "))
    .split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter((l) => l.length > 1);
  return { title, meta, orgs, links, lines: text };
}

const WANT = [[/contact/i, 9], [/dienst|service|werkzaam|specialis|wat-?we|aanbod/i, 8], [/over-?ons|over ons|wie-?zijn|about|bedrijf|team/i, 7],
  [/werkgebied|regio/i, 7], [/tarie|prij[sz]|kosten/i, 6], [/faq|vragen/i, 6], [/spoed|lekkage/i, 5], [/garantie|keurmerk/i, 4], [/dak/i, 2]];
function pickLinks(links, base) {
  const host = new URL(base).hostname.replace(/^www\./, "");
  const seen = new Set([new URL(base).pathname.replace(/\/$/, "")]);
  return links.map((l) => {
    const u = new URL(l.url);
    if (!/^https?:$/.test(u.protocol) || u.hostname.replace(/^www\./, "") !== host || /\.(pdf|jpe?g|png|webp|gif|zip|docx?)$/i.test(u.pathname)) return null;
    const hay = u.pathname + " " + l.label;
    if (/privacy|cookie|voorwaarden|login|winkelwagen|\/tag\/|\/category\/|\/blog\/./i.test(hay)) return null;
    const score = Math.max(0, ...WANT.map(([re, s]) => (re.test(hay) ? s : 0))) - u.pathname.split("/").filter(Boolean).length * 0.5;
    return { url: u.origin + u.pathname, key: u.pathname.replace(/\/$/, ""), score };
  }).filter((l) => l && l.score > 0).sort((a, b) => b.score - a.score)
    .filter((l) => !seen.has(l.key) && seen.add(l.key)).slice(0, MAX_PAGES - 1);
}

async function scrape(website, opts = {}) {
  const start = opts.allowPrivate ? website : normalizeUrl(website);
  if (!start) throw new Error("ongeldig websiteadres");
  const variants = [start];
  if (!opts.allowPrivate) {
    const u = new URL(start), v = new URL(start);
    v.hostname = u.hostname.startsWith("www.") ? u.hostname.slice(4) : "www." + u.hostname;
    const h = new URL(start); h.protocol = "http:";
    variants.push(v.href, h.href);
  }
  let home, lastErr;
  for (const v of variants) {
    try {
      const r = await get(v, opts);
      if (r.status >= 400) throw new Error("website gaf foutcode " + r.status);
      if (r.type && !/html/i.test(r.type)) throw new Error("geen gewone webpagina");
      home = r; break;
    } catch (e) { lastErr = e; }
  }
  if (!home) throw new Error(/ENOTFOUND|EAI_AGAIN/.test(lastErr.code || "") ? "website bestaat niet (meer)" : lastErr.message);
  const robots = await get(new URL("/robots.txt", home.url).href, { ...opts, timeout: 6000 }).then((r) => (r.status === 200 && !/html/i.test(r.type) ? r.body : ""), () => "");
  if (!robotsAllows(robots, new URL(home.url).pathname)) throw new Error("website staat automatisch uitlezen niet toe (robots.txt)");

  const first = parsePage(home.body, home.url);
  const pages = [{ url: home.url, ...first }];
  const next = pickLinks(first.links, home.url).filter((l) => robotsAllows(robots, new URL(l.url).pathname));
  const rest = await Promise.all(next.map((l) => get(l.url, opts)
    .then((r) => (r.status < 400 && /html/i.test(r.type || "html") ? { url: r.url, ...parsePage(r.body, r.url) } : null), () => null)));
  pages.push(...rest.filter(Boolean));

  const seen = new Set();
  const cap = Math.floor(MAX_TEXT / pages.length);
  let text = "";
  for (const p of pages) {
    let part = `\n## Pagina: ${p.title || p.url}\n`;
    if (p === pages[0] && p.meta.description) part += p.meta.description + "\n";
    for (const line of p.lines) {
      if (seen.has(line)) continue; // menu's en footers staan op elke pagina
      seen.add(line);
      if (part.length + line.length > Math.max(cap, 5000)) break;
      part += line + "\n";
    }
    text += part;
  }
  const org = pages.flatMap((p) => p.orgs)[0] || {};
  const address = Array.isArray(org.address) ? org.address[0] : org.address;
  const str = (v) => (typeof v === "string" ? v.trim() : "");
  return {
    url: home.url,
    paginas: pages.map((p) => p.url),
    tekst: text.trim().slice(0, MAX_TEXT),
    basis: {
      bedrijfsnaam: str(org.name) || first.meta["og:site_name"] || first.title.split(/\s[|–-]\s/)[0].slice(0, 80),
      telefoon: str(org.telephone) || pages.map((p) => p.meta.tel).find(Boolean) || "",
      plaats: str(address && address.addressLocality),
    },
  };
}

module.exports = { scrape, normalizeUrl, isPublic, robotsAllows, parsePage };

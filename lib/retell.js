// Kleine Retell-client. De sleutel staat in RETELL_API_KEY op de server en gaat nooit naar de browser.
const API = "https://api.retellai.com";

async function retell(method, pathname, body, timeout = 20000) {
  const headers = { "Content-Type": "application/json" };
  if (process.env.RETELL_API_KEY) headers.Authorization = "Bearer " + process.env.RETELL_API_KEY;
  const res = await fetch(API + pathname, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(timeout),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Retell ${method} ${pathname.split("/").slice(0, 3).join("/")} gaf ${res.status}: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}
module.exports = { retell };

{
  const $ = (s) => document.querySelector(s);
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const VELDEN = [
    ["bedrijfsnaam", "Bedrijfsnaam", "Zo spreekt Aivy de naam uit"], ["ondernemer", "Voornaam eigenaar", "Leeg: Aivy zegt \"onze dakdekker\""],
    ["website", "Website"], ["telefoon", "Telefoon"], ["plaats", "Vestigingsplaats"], ["terugbeltermijn", "Terugbeltermijn"],
    ["diensten", "Diensten", "", 3], ["niet_aanbod", "Doen ze niet", "", 2], ["werkgebied", "Werkgebied", "", 2], ["prijzen", "Prijzen die Aivy mag noemen", "", 2],
    ["website_info", "Overige informatie", "Openingstijden, garantie, keurmerken en dergelijke", 5], ["notitie", "Eigen notitie", "Alleen voor jullie, Aivy gebruikt dit niet", 3],
  ];
  const STATUS = { wachtrij: "In de wachtrij", bezig: "Website wordt gelezen", klaar: "Demo klaar", aanvullen: "Gegevens aanvullen" };
  let data = { prospects: [], fases: [] }, open = null, timer = 0;

  async function api(method, url, body) {
    let r;
    try { r = await fetch("/api/crm/" + url, { method, headers: body ? { "Content-Type": "application/json" } : {}, body: body && JSON.stringify(body) }); }
    catch { throw new Error("Geen verbinding. Probeer het opnieuw."); }
    if (r.status === 401) { location.reload(); throw new Error("Log opnieuw in."); }
    const d = await r.json();
    if (!r.ok) throw new Error(d.error || "Dat lukte niet.");
    return d;
  }
  const meld = (t, fout) => { $("#melding").textContent = t; $("#melding").classList.toggle("is-fout", Boolean(fout)); };
  const poging = (fn) => async (e) => { if (e) e.preventDefault(); try { await fn(e); } catch (x) { if (open) $("#b-fout").textContent = x.message; else meld(x.message, true); } };
  const link = (p) => location.origin + "/demo/" + p.token;

  async function laad() {
    clearTimeout(timer);
    data = await api("GET", "prospects");
    const w = [];
    if (!data.blijvend) w.push("Er is nog geen vaste opslag gekoppeld. Bij de volgende update van de website is deze lijst weg.");
    if (!data.bellen) w.push("De Retell-sleutel ontbreekt. Bellen en automatisch invullen werken daarom nog niet.");
    $("#waarschuwing").hidden = !w.length;
    $("#waarschuwing").textContent = w.join(" ");
    const ff = $("#fase-filter");
    if (ff.options.length === 1) data.fases.forEach((f) => ff.append(new Option(f[0].toUpperCase() + f.slice(1), f)));
    toon();
    if (data.prospects.some((p) => ["wachtrij", "bezig"].includes(p.status))) timer = setTimeout(() => laad().catch((e) => meld(e.message, true)), 2500);
  }

  function toon() {
    const q = $("#zoek").value.toLowerCase(), f = $("#fase-filter").value;
    const rows = data.prospects.filter((p) => (!f || p.fase === f) && (p.bedrijfsnaam + " " + p.plaats + " " + p.website).toLowerCase().includes(q));
    $("#aantal").textContent = `${rows.length} van ${data.prospects.length}`;
    $("#leeg").hidden = data.prospects.length > 0;
    if ($("#prospects").contains(document.activeElement) && document.activeElement.tagName === "SELECT") return; // geen keuzelijst dichtklappen
    $("#prospects").replaceChildren(...rows.map((p) => {
      const host = p.website ? new URL(p.website).hostname.replace(/^www\./, "") : "geen website";
      const fase = el("select", { ariaLabel: "Fase" }, ...data.fases.map((x) => new Option(x[0].toUpperCase() + x.slice(1), x, false, x === p.fase)));
      fase.onchange = poging(async () => { Object.assign(p, await api("PATCH", "prospects/" + p.id, { fase: fase.value })); });
      const kopie = el("button", { type: "button", className: "link", textContent: "Kopieer link" });
      kopie.onclick = async () => { try { await navigator.clipboard.writeText(link(p)); kopie.textContent = "Gekopieerd"; } catch { prompt("Kopieer de link:", link(p)); } setTimeout(() => (kopie.textContent = "Kopieer link"), 1500); };
      const pas = el("button", { type: "button", className: "link", textContent: "Gegevens" });
      pas.onclick = () => bewerk(p);
      const st = el("span", { className: "p-status", textContent: STATUS[p.status] }); st.dataset.status = p.status;
      return el("li", {},
        el("div", { className: "wie" }, el("b", { textContent: p.bedrijfsnaam || host }), el("small", { textContent: [p.plaats, p.telefoon, host].filter(Boolean).join(" · ") })),
        el("div", {}, st, ...(p.fout ? [el("small", { className: "fout", textContent: p.fout })] : [])),
        fase,
        el("div", { className: "acties" }, el("a", { className: "btn main small", href: link(p), target: "_blank", rel: "noopener", textContent: "Open demo" }), kopie, pas));
    }));
  }

  function bewerk(p) {
    open = p;
    $("#b-titel").textContent = p.bedrijfsnaam || "Nieuwe prospect";
    $("#b-fout").textContent = p.fout || "";
    $("#b-velden").replaceChildren(...VELDEN.map(([k, label, hint, rows]) => {
      const inp = el(rows ? "textarea" : "input", { id: "v-" + k, name: k, value: p[k] || "" });
      if (rows) inp.rows = rows;
      return el("div", { className: rows ? "breed" : "" }, el("label", { htmlFor: "v-" + k, textContent: label }), inp, ...(hint ? [el("small", { textContent: hint })] : []));
    }));
    $("#b-bron").textContent = p.gelezen_op ? `Gelezen op ${new Date(p.gelezen_op).toLocaleString("nl-NL", { dateStyle: "medium", timeStyle: "short" })}: ${p.paginas.length} pagina's. Wat je zelf aanpast, blijft staan bij opnieuw inlezen.` : "";
    $("#b-opnieuw").hidden = !p.website;
    $("#bewerk").showModal();
  }
  const velden = () => Object.fromEntries(new FormData($("#b-form")));
  $("#bewerk").addEventListener("close", () => { open = null; });
  $("#b-sluit").onclick = () => $("#bewerk").close();
  $("#b-form").onsubmit = poging(async () => { await api("PATCH", "prospects/" + open.id, velden()); $("#bewerk").close(); await laad(); });
  $("#b-opnieuw").onclick = poging(async () => { await api("PATCH", "prospects/" + open.id, velden()); await api("POST", "prospects/" + open.id + "/inlezen", {}); $("#bewerk").close(); await laad(); });
  $("#b-weg").onclick = poging(async () => {
    const b = $("#b-weg");
    if (b.dataset.zeker !== open.id) { b.dataset.zeker = open.id; b.textContent = "Zeker weten? Klik nog eens"; setTimeout(() => { b.dataset.zeker = ""; b.textContent = "Verwijderen"; }, 4000); return; }
    await api("DELETE", "prospects/" + open.id); $("#bewerk").close(); await laad();
  });

  async function voegToe(prospects) {
    const r = await api("POST", "prospects", { prospects });
    meld(`${r.added} toegevoegd${r.skipped ? `, ${r.skipped} overgeslagen (stond er al in of onvolledig)` : ""}.`);
    await laad();
    return r;
  }
  $("#nieuw").onsubmit = poging(async () => {
    const website = $("#n-website").value.trim(), bedrijfsnaam = $("#n-naam").value.trim();
    if (!website && !bedrijfsnaam) return meld("Vul een website of een bedrijfsnaam in.", true);
    const r = await voegToe([{ website, bedrijfsnaam }]);
    if (r.added) $("#nieuw").reset();
    if (r.added && !website) bewerk(data.prospects.find((p) => p.id === r.ids[0]));
  });

  // Rijen uit Excel: kolommen via de kopregel, anders herkennen aan de inhoud.
  function leesLijst(tekst) {
    const rows = tekst.split(/\r?\n/).map((l) => l.split(l.includes("\t") ? "\t" : /[;,]/).map((c) => c.trim().replace(/^"|"$/g, ""))).filter((r) => r.some(Boolean));
    const kop = (rows[0] || []).map((c) => c.toLowerCase());
    const kol = { bedrijfsnaam: kop.findIndex((c) => /^(bedrijf|bedrijfsnaam|naam)$/.test(c)), website: kop.indexOf("website"), telefoon: kop.findIndex((c) => /^telefoon/.test(c)), plaats: kop.indexOf("plaats") };
    const metKop = kol.bedrijfsnaam >= 0 || kol.website >= 0;
    return (metKop ? rows.slice(1) : rows).map((r) => {
      const p = {};
      if (metKop) for (const k in kol) p[k] = r[kol[k]] || "";
      else for (const c of r) {
        if (!p.website && /^(https?:\/\/)?([\w-]+\.)+[a-z]{2,}(\/\S*)?$/i.test(c)) p.website = c;
        else if (!p.telefoon && /^[+\d][\d\s()/-]{8,}$/.test(c)) p.telefoon = c;
        else if (!p.bedrijfsnaam && /[a-z]{2}/i.test(c)) p.bedrijfsnaam = c;
      }
      p.bedrijfsnaam = (p.bedrijfsnaam || "").replace(/\s+B\.?V\.?$/i, "");
      p.plaats = (p.plaats || "").replace(/\s*\(.*\)$/, "").replace(/^landelijk$/i, "");
      return p;
    });
  }
  $("#plak-knop").onclick = poging(async () => {
    const lijst = leesLijst($("#plak").value);
    if (!lijst.length) return meld("Plak eerst een lijst.", true);
    await voegToe(lijst);
    $("#plak").value = "";
    $("#lijst").open = false;
  });
  $("#zoek").oninput = toon;
  $("#fase-filter").onchange = toon;
  $("#uit").onclick = poging(async () => { await api("POST", "uitloggen", {}); location.reload(); });
  laad().catch((e) => meld(e.message, true));
}

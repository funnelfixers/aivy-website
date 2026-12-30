{
  const token = document.body.dataset.token;
  const $ = (s) => document.querySelector(s);

  /* Rekenschuifjes */
  const eur = new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
  const fmt = { gemist: String, kans: (v) => v + "%", waarde: (v) => eur.format(v) };
  const reken = () => {
    const v = {};
    for (const id in fmt) {
      const el = document.getElementById(id);
      v[id] = Number(el.value);
      document.getElementById(id + "-out").textContent = fmt[id](v[id]);
      el.setAttribute("aria-valuetext", fmt[id](v[id]));
      el.style.setProperty("--progress", (v[id] - el.min) / (el.max - el.min) * 100 + "%");
    }
    const klussen = v.gemist * v.kans / 100;
    $("#uitkomst").textContent = eur.format(klussen * v.waarde);
    $("#som").textContent = `${v.gemist} gesprekken × ${v.kans}% = ${klussen.toLocaleString("nl-NL", { maximumFractionDigits: 1 })} klussen van gemiddeld ${eur.format(v.waarde)}`;
  };
  for (const id in fmt) document.getElementById(id).addEventListener("input", reken);
  reken();

  /* Bellen */
  const toestel = $(".toestel"), staat = $(".staat"), bel = $(".bel"), tijdens = $(".tijdens"), stil = $(".stil");
  const balken = [...document.querySelectorAll(".golf i")];
  let client = null, callId = "", klok = 0, bezig = false, fout = "", gestart = false;
  const zet = (s, tekst) => { toestel.dataset.staat = s; staat.textContent = tekst; };
  const golf = (n) => balken.forEach((b, i) => { b.style.transform = `scaleY(${0.25 + Math.min(1, n * 9) * (1 - Math.abs(3 - i) * 0.2)})`; });

  const klaar = () => {
    if (!bezig) return;
    bezig = false;
    clearInterval(klok);
    golf(0);
    tijdens.hidden = true;
    bel.hidden = false;
    bel.disabled = false;
    bel.textContent = gestart ? "Bel nog een keer" : "Probeer opnieuw";
    if (fout && !gestart) return zet("fout", fout);
    zet("klaar", "Gesprek afgelopen");
    samenvatting(callId);
  };

  bel.addEventListener("click", async () => {
    bezig = true; fout = ""; gestart = false;
    bel.disabled = true;
    zet("bezig", "Verbinden…");
    try {
      if (!navigator.mediaDevices) throw new Error("Deze browser ondersteunt bellen niet. Open de link in Chrome of Safari.");
      const mic = await navigator.mediaDevices.getUserMedia({ audio: true }).catch(() => { throw new Error("Geen toegang tot je microfoon. Sta de microfoon toe in je browser en probeer opnieuw."); });
      mic.getTracks().forEach((t) => t.stop());
      const r = await fetch(`/api/demo/${token}/gesprek`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      callId = d.callId;
      client = new RetellSDK.RetellWebClient();
      client.on("call_started", () => {
        gestart = true;
        bel.hidden = true;
        tijdens.hidden = false;
        stil.setAttribute("aria-pressed", "false");
        stil.textContent = "Microfoon uit";
        const t0 = Date.now();
        const tik = () => { const s = Math.floor((Date.now() - t0) / 1000); zet("live", `In gesprek ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`); };
        tik();
        klok = setInterval(tik, 1000);
      });
      client.on("audio", (a) => { let s = 0; for (const x of a) s += x * x; golf(Math.sqrt(s / a.length)); });
      client.on("call_ended", klaar);
      client.on("error", (e) => { console.error(e); fout = "De verbinding met Aivy lukte niet. Probeer het opnieuw."; if (!gestart) klaar(); });
      await client.startCall({ ...d, emitRawAudioSamples: true });
    } catch (e) {
      fout = e instanceof TypeError ? "Geen verbinding met internet. Probeer het opnieuw." : e.message;
      klaar();
    }
  });
  $(".op").addEventListener("click", () => client && client.stopCall());
  stil.addEventListener("click", () => {
    const uit = stil.getAttribute("aria-pressed") !== "true";
    if (uit) client.mute(); else client.unmute();
    stil.setAttribute("aria-pressed", String(uit));
    stil.textContent = uit ? "Microfoon aan" : "Microfoon uit";
  });

  /* Samenvatting na het gesprek */
  const LABELS = { naam: "Naam", terugbelnummer: "Terugbellen op", soort_werk: "Werk", type_dak: "Dak", leeftijd_dak: "Leeftijd dak", adres: "Adres", termijn: "Wanneer", eigendom: "Pand", budget: "Budget", beste_belmoment: "Bereikbaar" };
  async function samenvatting(id) {
    const kaart = $(".kaart");
    $("#samenvatting").hidden = false;
    kaart.replaceChildren(Object.assign(document.createElement("p"), { textContent: "Aivy schrijft de samenvatting…" }));
    $("#samenvatting").scrollIntoView({ block: "center" });
    for (let i = 0; i < 20; i++) {
      await new Promise((r) => setTimeout(r, 2500));
      if (bezig || id !== callId) return;
      const d = await fetch(`/api/demo/${token}/gesprek/${id}`).then((r) => r.json()).catch(() => ({}));
      if (!d.klaar) continue;
      const score = document.createElement("strong");
      score.className = "score";
      score.dataset.score = d.score || "";
      score.textContent = d.score ? d.score[0].toUpperCase() + d.score.slice(1) : "Nieuw gesprek";
      const dl = document.createElement("dl");
      for (const k in LABELS) if (d[k] && !/^(onbekend|niet genoemd|n\.?v\.?t\.?)\.?$/i.test(d[k])) {
        dl.append(Object.assign(document.createElement("dt"), { textContent: LABELS[k] }), Object.assign(document.createElement("dd"), { textContent: d[k] }));
      }
      kaart.replaceChildren(score, dl.children.length ? dl : Object.assign(document.createElement("p"), { textContent: "Het gesprek was te kort voor een samenvatting." }));
      return;
    }
    kaart.replaceChildren(Object.assign(document.createElement("p"), { textContent: "De samenvatting laat langer op zich wachten dan normaal." }));
  }
}

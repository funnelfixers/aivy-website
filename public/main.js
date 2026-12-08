/* Contactgegevens: vul deze in, dan verschijnen ze automatisch in de footer. Leeg = verborgen. */
const CONTACT = {
  email: "",      // bijv. "hallo@aivy.nl"
  telefoon: "",   // bijv. "+31 20 123 4567"
  kvk: "",        // bijv. "12345678"
  privacy: "",    // link naar privacyverklaring
};

{
  const burger = document.querySelector(".burger");
  const menu = document.querySelector(".menu");
  if (burger && menu) {
    burger.addEventListener("click", () => {
      const open = menu.classList.toggle("open");
      burger.setAttribute("aria-expanded", open ? "true" : "false");
    });
    menu.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => menu.classList.remove("open")));
  }

  // Contact in footer
  const fill = (key, render) => {
    document.querySelectorAll(`[data-contact="${key}"]`).forEach((el) => {
      const v = CONTACT[key];
      if (!v) { el.remove(); return; }
      render(el, v);
    });
  };
  fill("email", (el, v) => { const a = document.createElement("a"); a.href = "mailto:" + v; a.textContent = v; el.appendChild(a); });
  fill("telefoon", (el, v) => { const a = document.createElement("a"); a.href = "tel:" + v.replace(/\s/g, ""); a.textContent = v; el.appendChild(a); });
  fill("kvk", (el, v) => { el.textContent = "KvK " + v; });
  fill("privacy", (el, v) => { const a = document.createElement("a"); a.href = v; a.textContent = "Privacyverklaring"; el.appendChild(a); });

  // Branche-tabs
  const tabs = document.querySelectorAll(".tab");
  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      tabs.forEach((t) => {
        const on = t === tab;
        t.setAttribute("aria-selected", on ? "true" : "false");
        document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
      });
    });
  });

  // Rekenhulp gemiste omzet
  const calc = document.querySelector(".calc");
  if (calc) {
    const eur = new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
    const ids = ["gemist", "kans", "waarde"];
    const fmt = { gemist: (v) => v + " per week", kans: (v) => v + "%", waarde: (v) => eur.format(v) };
    const run = () => {
      const v = Object.fromEntries(ids.map((id) => [id, Number(document.getElementById(id).value)]));
      ids.forEach((id) => { document.getElementById(id + "-out").textContent = fmt[id](v[id]); });
      const klussen = v.gemist * 52 / 12 * (v.kans / 100);
      const omzet = klussen * v.waarde;
      document.getElementById("calc-num").textContent = eur.format(Math.round(omzet / 10) * 10);
      document.getElementById("calc-sum").textContent =
        `${v.gemist} gemiste oproepen × 4,33 weken × ${v.kans}% × ${eur.format(v.waarde)} = ongeveer ${klussen.toFixed(1).replace(".", ",")} klussen per maand`;
    };
    ids.forEach((id) => document.getElementById(id).addEventListener("input", run));
    run();
  }

  // Aanvraagformulier
  document.querySelectorAll("form.lead").forEach((form) => {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const msg = form.querySelector(".form-msg");
      const btn = form.querySelector("button[type=submit]");
      const label = btn.textContent;
      const data = Object.fromEntries(new FormData(form).entries());
      data.pagina = window.location.pathname;
      btn.disabled = true;
      btn.textContent = "Versturen…";
      try {
        const res = await fetch("/api/aanvraag", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
        if (!res.ok) throw new Error("fout");
        form.reset();
        msg.className = "form-msg ok";
        msg.textContent = "Bedankt, je aanvraag is binnen. We nemen zo snel mogelijk contact met je op om de test in te plannen.";
      } catch (err) {
        msg.className = "form-msg err";
        msg.textContent = "Het versturen lukte niet. Probeer het over een paar minuten opnieuw.";
      } finally {
        btn.disabled = false;
        btn.textContent = label;
      }
    });
  });
}

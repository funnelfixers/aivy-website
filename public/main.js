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

/* Carrousels */
{
  document.querySelectorAll("[data-carousel]").forEach((root) => {
    const track = root.querySelector(".carousel");
    const prev = root.querySelector("[data-prev]");
    const next = root.querySelector("[data-next]");
    const dots = root.querySelector(".car-dots");
    const items = Array.from(track.children);
    if (dots) dots.innerHTML = items.map(() => "<i></i>").join("");
    const step = () => (items[1] ? items[1].offsetLeft - items[0].offsetLeft : track.clientWidth);
    const update = () => {
      const max = track.scrollWidth - track.clientWidth - 4;
      if (prev) prev.disabled = track.scrollLeft <= 4;
      if (next) next.disabled = track.scrollLeft >= max;
      if (dots) {
        const i = Math.round(track.scrollLeft / step());
        const last = track.scrollLeft >= max ? items.length - 1 : i;
        dots.querySelectorAll("i").forEach((d, n) => d.classList.toggle("on", n === last));
      }
    };
    if (prev) prev.addEventListener("click", () => track.scrollBy({ left: -step(), behavior: "smooth" }));
    if (next) next.addEventListener("click", () => track.scrollBy({ left: step(), behavior: "smooth" }));
    track.addEventListener("scroll", () => requestAnimationFrame(update), { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(track);
    update();
  });
}

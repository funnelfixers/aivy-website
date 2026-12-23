(() => {
  const burger = document.querySelector(".burger");
  const menu = document.getElementById("visibility-menu");
  burger.addEventListener("click", () => {
    burger.setAttribute("aria-expanded", String(menu.classList.toggle("open")));
  });
  menu.querySelectorAll("a").forEach(a => a.addEventListener("click", () => {
    menu.classList.remove("open");
    burger.setAttribute("aria-expanded", "false");
  }));
  const mainCta = document.getElementById("purchase-cta");
  const note = document.getElementById("purchase-note");
  const form = document.getElementById("scan-form");
  const intent = document.getElementById("scan-intent");
  const heading = document.getElementById("form-heading");
  const submit = document.getElementById("scan-submit");
  const msg = document.getElementById("scan-message");
  function mode(order) {
    intent.value = order ? "abonnement" : "scan";
    heading.textContent = order ? "Meld je aan voor Aivy AI-vindbaarheid" : "Vraag je gratis scan aan";
    submit.textContent = order ? "Aanmelding versturen →" : "Vraag gratis scan aan →";
    msg.textContent = "";
    msg.className = "";
  }
  mainCta.addEventListener("click", () => {
    if (mainCta.getAttribute("href") === "#gratis-scan") mode(true);
  });
  document.querySelectorAll('a[href="#gratis-scan"]:not(#purchase-cta)').forEach(a => a.addEventListener("click", () => mode(false)));
  fetch("/api/ai-vindbaarheid/config", { cache: "no-store" }).then(r => r.ok ? r.json() : null).then(cfg => {
    if (!cfg || !cfg.checkoutAvailable) return;
    mainCta.href = "/ai-vindbaarheid/bestellen";
    mainCta.textContent = "Start voor €99 per maand →";
    note.textContent = "Reken veilig af via Stripe. Abonnement van €99 per maand excl. btw.";
  }).catch(() => {});
  form.addEventListener("submit", async e => {
    e.preventDefault();
    submit.disabled = true;
    msg.textContent = "Aanvraag versturen…";
    msg.className = "";
    const data = Object.fromEntries(new FormData(form));
    try {
      const r = await fetch("/api/ai-vindbaarheid/aanvraag", { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(data) });
      const result = await r.json().catch(() => ({}));
      if (!r.ok || !result.ok) throw new Error(result.error || "Versturen lukt nu niet. Probeer het later opnieuw.");
      const isOrder = data.intent === "abonnement";
      form.reset();
      mode(isOrder);
      msg.textContent = isOrder ? "Bedankt! Je aanmelding is ontvangen. Er is niets afgeschreven." : "Bedankt! Je aanvraag is ontvangen. We nemen contact op via je e-mailadres.";
      msg.className = "success";
    } catch (e) {
      msg.textContent = e.message || "Versturen lukt nu niet. Probeer het later opnieuw.";
      msg.className = "error";
    } finally { submit.disabled = false; }
  });
})();

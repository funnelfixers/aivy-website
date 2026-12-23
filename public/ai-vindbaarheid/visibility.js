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
  // The hero takes visitors to the existing scan-request form, with their URL already filled in.
  const heroForm = document.getElementById("hero-scan-form");
  const heroWebsite = document.getElementById("hero-website");
  const websiteField = document.getElementById("website");
  heroWebsite.addEventListener("input", () => heroWebsite.setCustomValidity(""));
  heroForm.addEventListener("submit", e => {
    e.preventDefault();
    const website = heroWebsite.value.trim();
    try {
      if (!website || /\s/.test(website)) throw new Error();
      const parsed = new URL(/^https?:\/\//i.test(website) ? website : "https://" + website);
      if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password || parsed.port ||
          !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$/i.test(parsed.hostname)) throw new Error();
    } catch {
      heroWebsite.setCustomValidity("Vul een geldig websiteadres in, bijvoorbeeld jouwbedrijf.nl.");
      heroWebsite.reportValidity();
      return;
    }
    mode(false);
    websiteField.value = website;
    document.getElementById("gratis-scan").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    document.getElementById("company").focus({preventScroll:true});
  });

  // Interactive illustration, not a live query or simulated real search result.
  const examples = {
    chatgpt: { name: "ChatGPT", intro: "Dit zijn twee bedrijven die je kunt overwegen:", one: "Concurrent A", reasonOne: "Duidelijk dienstenaanbod", two: "Concurrent B", reasonTwo: "Goede online informatie" },
    gemini: { name: "Gemini", intro: "Bij het vergelijken van opties komen deze bedrijven naar voren:", one: "Concurrent B", reasonOne: "Relevante dienstenpagina", two: "Concurrent A", reasonTwo: "Duidelijke bedrijfsinformatie" },
    claude: { name: "Claude", intro: "Je kunt deze opties vergelijken op aanbod en ervaring:", one: "Concurrent C", reasonOne: "Uitgebreide uitleg over diensten", two: "Concurrent A", reasonTwo: "Heldere antwoorden op vragen" },
    perplexity: { name: "Perplexity", intro: "Op basis van beschikbare bedrijfsinformatie zijn dit mogelijke opties:", one: "Concurrent B", reasonOne: "Informatie op de website", two: "Concurrent C", reasonTwo: "Overzichtelijk dienstenaanbod" }
  };
  const demo = document.getElementById("demo-body");
  const modelTabs = [...document.querySelectorAll(".demo-tab")];
  const setText = (id, value) => { document.getElementById(id).textContent = value; };
  modelTabs.forEach(tab => tab.addEventListener("click", () => {
    const model = tab.dataset.model;
    const example = examples[model];
    if (!example || tab.getAttribute("aria-pressed") === "true") return;
    modelTabs.forEach(button => {
      button.classList.toggle("active", button === tab);
      button.setAttribute("aria-pressed", String(button === tab));
    });
    document.getElementById("model-icon").className = "model-icon dot-" + model;
    setText("model-name", example.name);
    setText("demo-response-text", example.intro);
    setText("competitor-one", example.one);
    setText("reason-one", example.reasonOne);
    setText("competitor-two", example.two);
    setText("reason-two", example.reasonTwo);
    demo.classList.remove("is-switching");
    // Restart the short transition even when users switch models rapidly.
    void demo.offsetWidth;
    demo.classList.add("is-switching");
  }));

  // Subtle, one-time scroll-triggered product motion.
  const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
  const motionItems = [...document.querySelectorAll(".motion-item")];
  const finishMotion = item => {
    item.classList.add("is-visible");
    item.querySelectorAll("[data-count]").forEach(node => { node.textContent = node.dataset.count; });
  };
  if ("IntersectionObserver" in window && !motionPreference.matches) {
    document.documentElement.classList.add("motion-ready");
    const animateCount = node => {
      const target = Number(node.dataset.count);
      if (!Number.isFinite(target)) return;
      const duration = 950;
      const start = performance.now();
      const tick = now => {
        if (motionPreference.matches) {
          node.textContent = String(target);
          return;
        }
        const t = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        node.textContent = String(Math.round(target * eased));
        if (t < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        const item = entry.target;
        observer.unobserve(item);
        item.classList.add("is-visible");
        item.querySelectorAll("[data-count]").forEach(animateCount);
      });
    }, { threshold: 0.13, rootMargin: "0px 0px -15px 0px" });
    motionItems.forEach(item => observer.observe(item));
    motionPreference.addEventListener("change", event => {
      if (!event.matches) return;
      observer.disconnect();
      document.documentElement.classList.remove("motion-ready");
      motionItems.forEach(finishMotion);
    });
  } else {
    motionItems.forEach(finishMotion);
  }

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
      heroForm.reset();
      mode(isOrder);
      msg.textContent = isOrder ? "Bedankt! Je aanmelding is ontvangen. Er is niets afgeschreven." : "Bedankt! Je aanvraag is ontvangen. We nemen contact op via je e-mailadres.";
      msg.className = "success";
    } catch (e) {
      msg.textContent = e.message || "Versturen lukt nu niet. Probeer het later opnieuw.";
      msg.className = "error";
    } finally { submit.disabled = false; }
  });
})();

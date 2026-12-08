document.addEventListener("DOMContentLoaded", () => {
  const toggle = document.querySelector(".menu-toggle");
  const links = document.querySelector(".nav-links");
  if (toggle && links) {
    toggle.addEventListener("click", () => links.classList.toggle("open"));
    links.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => links.classList.remove("open")));
  }

  document.querySelectorAll("form.lead-form").forEach((form) => {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const msg = form.querySelector(".form-msg");
      const btn = form.querySelector("button[type=submit]");
      const data = Object.fromEntries(new FormData(form).entries());
      data.pagina = window.location.pathname;
      btn.disabled = true;
      btn.textContent = "Versturen...";
      try {
        const res = await fetch("/api/aanvraag", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        });
        if (!res.ok) throw new Error("fout");
        form.reset();
        msg.className = "form-msg ok";
        msg.textContent = "Bedankt! We nemen zo snel mogelijk contact met je op om de test in te plannen.";
      } catch (err) {
        msg.className = "form-msg err";
        msg.textContent = "Er ging iets mis bij het versturen. Mail ons gerust direct.";
      } finally {
        btn.disabled = false;
        btn.textContent = "Vraag de gratis test aan";
      }
    });
  });
});

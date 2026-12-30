# Aivy AI website

Statische website van Aivy AI (homepage + landingspagina dakdekkers), geserveerd met een kleine Node-server zonder dependencies.

- `public/index.html`: homepage voor alle branches
- `public/dakdekkers/index.html`: landingspagina dakdekkers met pakketten
- `server.js`: serveert `public/` en ontvangt aanvragen via `POST /api/aanvraag`

Aanvragen uit het formulier verschijnen in de Railway-logs als `NIEUWE AANVRAAG`. Zet `LEAD_WEBHOOK_URL` om ze ook door te sturen (bijv. naar Make, Zapier of n8n).

Lokaal draaien: `npm start` (poort 8080, of `PORT`).

**Let op bij wijzigingen in CSS of JS:** verhoog het `?v=`-nummer achter `styles.css` en `main.js` in de HTML-bestanden. Die bestanden worden lang gecached; met een nieuw nummer haalt elke browser direct de nieuwe versie op.

## Foto's
Alle foto's komen van Unsplash (gratis Unsplash-licentie, geen Unsplash+), geladen vanaf images.unsplash.com:
- Hero home: photo-1749532125405-70950966b0e5 (loodgieter in badkamer)
- Hero dakdekkers: photo-1726589004565-bedfba94d3a2 (Christer Lässman, man op dak)
- Dakpannen: photo-1745478433539-90d9a2e8579e (clement proust)
- Twee dakdekkers: photo-1635424709961-f3a150459ad4 (Raze Solar)
- Vakman aan de telefoon: photo-1646227655588-b44f246c04fb (Marc Zeman)
- Branche-tabs: photo-1676210134190-3f2c0d5cf58d, photo-1584622650111-993a426fbf0a, photo-1717281234297-3def5ae3eee1, photo-1759497860802-9cba5782b455
Vervangen: zoek de id in de HTML en zet er een andere Unsplash-id voor in de plaats.

## AI-vindbaarheid

- Landingspagina: `/ai-vindbaarheid/`; gratis scan en vrijblijvende abonnementsaanmelding.
- Aanvragen: `POST /api/ai-vindbaarheid/aanvraag`. Te vinden in Railway-logs onder `NIEUWE AI-VINDBAARHEID AANVRAAG`.
- **Leadopvolging:** stel `AIVY_VISIBILITY_LEAD_WEBHOOK_URL` in voor een eigen beveiligde webhook (bijv. CRM). Als die ontbreekt, wordt de bestaande `LEAD_WEBHOOK_URL` gebruikt. Zonder webhook moeten aanvragen handmatig uit de logs worden opgevolgd. Logs zijn geen duurzaam CRM; richt vóór actieve acquisitie betrouwbare opslag, melding en passende bewaartermijnen in.
- **Betalingen:** maak in Stripe een terugkerend product aan voor €99 EUR per maand excl. btw, met passende belastinginstellingen en maandelijkse opzegmogelijkheid. Gebruik de gecontroleerde *live* Stripe Payment Link als Railway-variabele `AIVY_VISIBILITY_PAYMENT_LINK` (`https://buy.stripe.com/...`). De server weigert testlinks en externe checkout-hosts. Checkout schakelt na herstart automatisch in. Controleer het bedrag, de termijn, btw en abonnementsvoorwaarden in Stripe vóór ingebruikname. Zet ook de Stripe-klantenportal en betaalbevestiging aan.
- Zolang er geen betalingslink is ingesteld, toont de pagina een vrijblijvende aanmelding; er wordt niets afgeschreven.
- De scan, geautomatiseerde website-optimalisatie, betalingstriggers, abonnementsopvolging en maandrapportage zijn nog niet geïmplementeerd; het rapport op de pagina bevat expliciet fictieve voorbeelddata. Regel ook bedrijfsgegevens, privacyverklaring en abonnementsvoorwaarden vóór commerciële lancering.

## Prospect-CRM en persoonlijke demo's

- `/crm`: lijst met prospects achter een wachtwoord. Vul een website in, of plak rijen uit Excel. De server leest de homepage en maximaal zes onderliggende pagina's, haalt er bedrijfsnaam, diensten, werkgebied, prijzen en dergelijke uit en zet een demo klaar. Alles is met de hand aan te passen; eigen aanpassingen blijven staan bij opnieuw inlezen.
- `/demo/<code>`: de demo voor één bedrijf, met belknop (webcall), samenvatting na het gesprek en rekenschuifjes. De link is niet te raden en werkt zonder inloggen. Maximaal 20 gesprekken per demo en 100 in totaal per dag, 8 minuten per gesprek.
- Er is één Retell-agent voor alle demo's. Per gesprek krijgt die de gegevens van het bedrijf mee. Een verbetering in het script geldt zo meteen voor elke demo.
- `retell/prompt-demo.md` (gespreksscript) en `retell/prompt-websitelezer.md` (gegevens uit de website halen). Na een wijziging: `RETELL_API_KEY=... node retell/setup.js`.
- Sites die automatisch uitlezen verbieden in robots.txt worden overgeslagen; die vul je zelf in.

Nodig op Railway:

| Wat | Waarvoor |
| --- | --- |
| `CRM_WACHTWOORD` | inloggen op `/crm`; zonder deze variabele staat het CRM uit |
| `RETELL_API_KEY` | bellen en websites samenvatten; blijft op de server |
| Volume (bijv. op `/data`) | bewaren van de prospectlijst; zonder volume is die weg bij elke deploy |

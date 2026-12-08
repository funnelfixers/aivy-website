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

# Aivy AI website

Statische website van Aivy AI (homepage + landingspagina dakdekkers), geserveerd met een kleine Node-server zonder dependencies.

- `public/index.html`: homepage voor alle branches
- `public/dakdekkers/index.html`: landingspagina dakdekkers met pakketten
- `server.js`: serveert `public/` en ontvangt aanvragen via `POST /api/aanvraag`

Aanvragen uit het formulier verschijnen in de Railway-logs als `NIEUWE AANVRAAG`. Zet `LEAD_WEBHOOK_URL` om ze ook door te sturen (bijv. naar Make, Zapier of n8n).

Lokaal draaien: `npm start` (poort 8080, of `PORT`).

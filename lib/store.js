// Prospects in één JSON-bestand. Op Railway hoort hier een volume onder, anders is alles weg na een deploy.
const fs = require("fs");
const path = require("path");

const DIR = process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || path.join(__dirname, "..", "data");
const FILE = path.join(DIR, "prospects.json");
const persistent = Boolean(process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || !process.env.RAILWAY_ENVIRONMENT_ID);

let items = [];
// Een onleesbaar bestand laat de start bewust mislukken voor het CRM: leeg beginnen zou de lijst overschrijven.
if (fs.existsSync(FILE)) items = JSON.parse(fs.readFileSync(FILE, "utf8"));

function save() {
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(FILE + ".tmp", JSON.stringify(items));
  fs.renameSync(FILE + ".tmp", FILE);
}
module.exports = {
  persistent, save,
  all: () => items,
  byId: (id) => items.find((p) => p.id === id),
  byToken: (t) => items.find((p) => p.token === t),
  add(p) { items.unshift(p); },
  remove(id) { items = items.filter((p) => p.id !== id); save(); },
};

// Maakt of vernieuwt de twee Retell-agents voor de prospect-demo:
//   voice: de telefoonassistent die per bedrijf andere gegevens krijgt
//   lezer: een chat-agent die websitetekst omzet in bedrijfsgegevens
// Gebruik: RETELL_API_KEY=key_... node retell/setup.js
// Bestaan de agents al (retell/agents.json), dan worden alleen de prompts bijgewerkt.
const fs = require("fs");
const path = require("path");
const { retell } = require("../lib/retell");

const FILE = path.join(__dirname, "agents.json");
const read = (f) => fs.readFileSync(path.join(__dirname, f), "utf8");
const BASE_AGENT = "agent_2a88762d1fe394d1402af8f748"; // goedgekeurde dakdekkers-demo: stem en analyse komen hiervandaan

const BEGIN = "Goedendag, u spreekt met {{agentnaam}}, de digitale assistent van {{bedrijfsnaam}}. " +
  "{{ondernemer_opening}} is op dit moment aan het werk, maar ik noteer uw vraag en zorg dat u wordt teruggebeld. " +
  "Dit gesprek wordt vastgelegd. Waarmee kan ik u helpen?";

async function main() {
  const ids = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, "utf8")) : {};
  const save = () => fs.writeFileSync(FILE, JSON.stringify(ids, null, 2) + "\n");

  const voiceLlm = {
    start_speaker: "agent",
    begin_message: BEGIN,
    general_prompt: read("prompt-demo.md"),
    general_tools: [{ type: "end_call", name: "end_call", description: "Beëindig het gesprek na de afsluiting, of als de beller ophangt of geen lead is." }],
  };
  const lezerLlm = { start_speaker: "user", general_prompt: read("prompt-websitelezer.md"), model_temperature: 0 };

  if (ids.voice_llm) await retell("PATCH", "/update-retell-llm/" + ids.voice_llm, voiceLlm);
  else { ids.voice_llm = (await retell("POST", "/create-retell-llm", voiceLlm)).llm_id; save(); }
  if (ids.lezer_llm) await retell("PATCH", "/update-retell-llm/" + ids.lezer_llm, lezerLlm);
  else { ids.lezer_llm = (await retell("POST", "/create-retell-llm", lezerLlm)).llm_id; save(); }

  if (!ids.voice) {
    const base = await retell("GET", "/get-agent/" + BASE_AGENT);
    ids.voice = (await retell("POST", "/create-agent", {
      agent_name: "Aivy prospect-demo",
      response_engine: { type: "retell-llm", llm_id: ids.voice_llm },
      voice_id: base.voice_id,
      voice_model: base.voice_model,
      language: "nl-NL",
      post_call_analysis_data: base.post_call_analysis_data.map((f) =>
        f.name === "binnen_werkgebied" ? { ...f, description: "Of het adres binnen het werkgebied van het bedrijf valt." } : f),
      data_storage_setting: "everything",
      data_storage_retention_days: 30,
      max_call_duration_ms: 480000,
      end_call_after_silence_ms: 20000,
      boosted_keywords: ["dakkapel", "bitumen", "EPDM", "dakgoot", "dakpannen", "VvE", "lekkage"],
    })).agent_id;
    save();
  }
  if (!ids.lezer) {
    ids.lezer = (await retell("POST", "/create-chat-agent", {
      agent_name: "Aivy websitelezer",
      response_engine: { type: "retell-llm", llm_id: ids.lezer_llm },
      language: "nl-NL",
      data_storage_retention_days: 1,
      end_chat_after_silence_ms: 120000,
    })).agent_id;
    save();
  }
  console.log("Klaar", ids);
}
main().catch((e) => { console.error(e.message); process.exit(1); });

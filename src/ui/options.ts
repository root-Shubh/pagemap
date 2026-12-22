import { CLAUDE_MODELS } from "../ai/claude";
import { openaiModels } from "../ai/openai";
import { DEFAULTS, loadSettings, saveSettings, type Settings } from "../settings";
import { h } from "./dom";

const field = <T extends HTMLElement = HTMLInputElement>(id: string) =>
  document.getElementById(id) as unknown as T;
const keys = Object.keys(DEFAULTS) as (keyof Settings)[];
const saved = field<HTMLElement>("saved");

async function start() {
  field<HTMLSelectElement>("claudeModel").append(
    ...CLAUDE_MODELS.map((m) => h("option", { value: m }, m)),
  );
  const settings = await loadSettings();
  for (const key of keys) field(key).value = settings[key];

  field<HTMLFormElement>("form").addEventListener("submit", async (e) => {
    e.preventDefault();
    await saveSettings(
      Object.fromEntries(keys.map((k) => [k, field(k).value.trim()])) as Partial<Settings>,
    );
    saved.textContent = "Saved.";
  });

  field<HTMLButtonElement>("list").addEventListener("click", async () => {
    saved.textContent = "Loading models…";
    try {
      const models = await openaiModels(field("openaiKey").value.trim());
      field<HTMLDataListElement>("models").replaceChildren(
        ...models.map((m) => h("option", { value: m })),
      );
      saved.textContent = `${models.length} models. Pick one in the model box.`;
    } catch (error) {
      saved.textContent = error instanceof Error ? error.message : String(error);
    }
  });
}
void start();

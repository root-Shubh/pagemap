export interface Settings {
  engine: "none" | "claude" | "openai" | "builtin";
  claudeKey: string;
  claudeModel: string;
  openaiKey: string;
  openaiModel: string;
  githubToken: string;
}

export const DEFAULTS: Settings = {
  engine: "none",
  claudeKey: "",
  claudeModel: "claude-opus-5-6",
  openaiKey: "",
  openaiModel: "",
  githubToken: "",
};

// Local storage only: keys are never synced to a browser account.
export async function loadSettings(): Promise<Settings> {
  return {
    ...DEFAULTS,
    ...((await chrome.storage.local.get(
      Object.keys(DEFAULTS) as (keyof Settings)[],
    )) as Partial<Settings>),
  };
}

export const saveSettings = (s: Partial<Settings>) => chrome.storage.local.set(s);

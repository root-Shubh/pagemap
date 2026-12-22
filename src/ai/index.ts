import type { Settings } from "../settings";
import { builtin } from "./builtin";
import { claude } from "./claude";
import { openai } from "./openai";
import type { Provider } from "./provider";

/** The configured engine, or null when AI is off or not set up. */
export function provider(s: Settings): Provider | null {
  if (s.engine === "claude" && s.claudeKey) return claude(s.claudeKey, s.claudeModel);
  if (s.engine === "openai" && s.openaiKey && s.openaiModel)
    return openai(s.openaiKey, s.openaiModel);
  if (s.engine === "builtin") return builtin();
  return null;
}

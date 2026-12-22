import type { Provider } from "./provider";

interface Session {
  prompt(text: string, options: object): Promise<string>;
  destroy(): void;
}
interface LanguageModelApi {
  availability(): Promise<"unavailable" | "downloadable" | "downloading" | "available">;
  create(options: object): Promise<Session>;
}

const api = () => (globalThis as { LanguageModel?: LanguageModelApi }).LanguageModel;

/** The on-device model holds far less text than the hosted ones. */
export const BUILTIN_CHARS = 9_000;

export function builtin(): Provider {
  return {
    name: "Chrome built-in AI",
    destination: "this computer only",
    maxChars: BUILTIN_CHARS,
    async generate({ system, user }, schema, signal) {
      const model = api();
      if (!model || (await model.availability()) === "unavailable") {
        throw new Error(
          "Chrome's built-in AI is not available on this browser or computer. Pick another engine in Settings.",
        );
      }
      const session = await model.create({
        signal,
        initialPrompts: [{ role: "system", content: system }],
      });
      try {
        return JSON.parse(
          await session.prompt(user, { signal, responseConstraint: schema }),
        ) as unknown;
      } finally {
        session.destroy();
      }
    },
  };
}

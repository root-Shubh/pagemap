import Anthropic from "@anthropic-ai/sdk";
import type { Provider } from "./provider";

export const CLAUDE_MODELS = ["claude-opus-5-6", "claude-sonnet-5-6", "claude-haiku-5-5"];

export function claude(apiKey: string, model: string): Provider {
  // The key is the user's own and stays in this extension's storage.
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  return {
    name: `Claude (${model})`,
    destination: "Anthropic",
    async generate({ system, user }, schema, signal) {
      // Haiku has no server-side fallback.
      const fallback = !model.includes("haiku");
      const stream = client.beta.messages.stream(
        {
          model,
          max_tokens: 32_000,
          system,
          messages: [{ role: "user", content: user }],
          output_config: {
            effort: "medium",
            format: { type: "json_schema", schema: schema as Record<string, unknown> },
          },
          ...(fallback
            ? { betas: ["server-side-fallback-2026-07-01" as const], fallbacks: "default" as const }
            : {}),
        },
        { signal },
      );
      try {
        const reply = await stream.finalMessage();
        if (reply.stop_reason === "refusal")
          throw new Error("Claude declined to analyze this page.");
        if (reply.stop_reason === "max_tokens")
          throw new Error("The reply was cut off. Try a smaller selection.");
        if (reply.stop_reason !== "end_turn")
          throw new Error("Claude did not finish the reply. Try again.");
        const text = reply.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
        return JSON.parse(text) as unknown;
      } catch (error) {
        if (error instanceof Anthropic.AuthenticationError) {
          throw new Error("Anthropic rejected the API key in Settings.", { cause: error });
        }
        if (error instanceof Anthropic.RateLimitError) {
          throw new Error("Anthropic rate limit reached. Wait a moment and try again.", {
            cause: error,
          });
        }
        if (error instanceof Anthropic.APIError)
          throw new Error(`Anthropic: ${error.message}`, { cause: error });
        throw error;
      }
    },
  };
}

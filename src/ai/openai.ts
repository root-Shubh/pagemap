import OpenAI from "openai";
import type { Provider } from "./provider";

const client = (apiKey: string) => new OpenAI({ apiKey, dangerouslyAllowBrowser: true });

export async function openaiModels(apiKey: string): Promise<string[]> {
  const ids: string[] = [];
  for await (const model of client(apiKey).models.list()) ids.push(model.id);
  return ids.sort();
}

export function openai(apiKey: string, model: string): Provider {
  return {
    name: `OpenAI (${model})`,
    destination: "OpenAI",
    async generate({ system, user }, schema, signal) {
      try {
        const reply = await client(apiKey).chat.completions.create(
          {
            model,
            messages: [
              { role: "system", content: system },
              { role: "user", content: user },
            ],
            response_format: {
              type: "json_schema",
              json_schema: {
                name: "analysis",
                strict: true,
                schema: schema as Record<string, unknown>,
              },
            },
          },
          { signal },
        );
        const choice = reply.choices[0];
        if (choice?.message.refusal) throw new Error("OpenAI declined to analyze this page.");
        if (choice?.finish_reason !== "stop" || !choice.message.content) {
          throw new Error("OpenAI did not finish the reply. Try again.");
        }
        return JSON.parse(choice.message.content) as unknown;
      } catch (error) {
        if (error instanceof OpenAI.AuthenticationError) {
          throw new Error("OpenAI rejected the API key in Settings.", { cause: error });
        }
        if (error instanceof OpenAI.APIError)
          throw new Error(`OpenAI: ${error.message}`, { cause: error });
        throw error;
      }
    },
  };
}

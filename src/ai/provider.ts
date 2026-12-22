export interface Provider {
  name: string;
  /** Where page text goes, shown to the user before they send it. */
  destination: string;
  maxChars?: number;
  generate(
    prompt: { system: string; user: string },
    schema: object,
    signal: AbortSignal,
  ): Promise<unknown>;
}

const STOP = new Set(
  "a an and are as at be but by can for from had has have he her his i if in into is it its of on or our she so than that the their them then there these they this to was we were which who will with would you your not no also more most other some such only over after before about when where what how all any been being do does did".split(
    " ",
  ),
);

export function sentences(text: string): string[] {
  return text
    .split(/\n+|(?<=[.!?])\s+(?=["'([]?[A-Z0-9])/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 40 && s.length <= 400 && /\s/.test(s));
}

const words = (s: string): string[] =>
  (s.toLowerCase().match(/\p{L}{3,}/gu) ?? []).filter((w) => !STOP.has(w));

/** Picks the sentences that carry the page's most frequent words, in page order. */
export function summarize(text: string, count = 5): string[] {
  // Pages repeat teasers and pull quotes; each sentence counts once.
  const all = [...new Set(sentences(text))];
  const frequency = new Map<string, number>();
  for (const w of words(text)) frequency.set(w, (frequency.get(w) ?? 0) + 1);
  return all
    .map((s, i) => {
      const w = words(s);
      const score = w.reduce((sum, x) => sum + (frequency.get(x) ?? 0), 0) / Math.max(w.length, 8);
      // Openings usually state the point.
      return { s, i, score: score * (i < 3 ? 1.3 : 1) };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, count)
    .sort((a, b) => a.i - b.i)
    .map((x) => x.s);
}

export function keywords(text: string, count = 8): { word: string; count: number }[] {
  const frequency = new Map<string, number>();
  for (const w of words(text)) frequency.set(w, (frequency.get(w) ?? 0) + 1);
  return [...frequency]
    .filter(([, n]) => n > 1)
    .sort((a, b) => b[1] - a[1])
    .slice(0, count)
    .map(([word, n]) => ({ word, count: n }));
}

export function readingMinutes(text: string): number {
  return Math.max(1, Math.round((text.match(/\S+/g)?.length ?? 0) / 220));
}

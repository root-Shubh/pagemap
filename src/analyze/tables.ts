import type { Table } from "../types";

export interface ChartData {
  kind: "bar" | "line";
  label: string;
  value: string;
  points: { x: string; y: number }[];
}

export const MAX_POINTS = 30;

export function toNumber(cell: string): number | null {
  const s = cell
    .replace(/\[[^\]]*\]/g, "")
    .replace(/[,\s$€£₹%]/g, "")
    .replace(/^\((.*)\)$/, "-$1")
    .replace(/^−/, "-");
  const m = /^(-?\d+(?:\.\d+)?)([KMBT])?$/i.exec(s);
  if (!m) return null;
  const scale = { k: 1e3, m: 1e6, b: 1e9, t: 1e12 }[(m[2] ?? "").toLowerCase()] ?? 1;
  return Number(m[1]) * scale;
}

const isYear = (s: string): boolean => /^(1[89]|20)\d\d$/.test(s.trim());
const isTime = (s: string): boolean =>
  isYear(s) ||
  /^(\d{4}-\d\d|q[1-4]\b|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(s.trim());

/** Columns that are mostly numbers, leaving out year and rank columns. */
export function numericColumns(table: Table): number[] {
  return table.headers
    .map((header, i) => ({ header, i }))
    .filter(({ header, i }) => {
      const cells = table.rows.map((r) => r[i] ?? "").filter((c) => c !== "");
      if (cells.length < 2 || /^(#|rank|no\.?|id|year)$/i.test(header)) return false;
      if (cells.every(isYear)) return false;
      return cells.filter((c) => toNumber(c) !== null).length / cells.length >= 0.8;
    })
    .map(({ i }) => i);
}

export function labelColumn(table: Table, value: number): number {
  const numeric = new Set(numericColumns(table));
  const text = table.headers.findIndex((_, i) => i !== value && !numeric.has(i));
  return text >= 0 ? text : value === 0 ? 1 : 0;
}

export function chartFor(table: Table, value = numericColumns(table)[0]): ChartData | null {
  if (value === undefined) return null;
  const label = labelColumn(table, value);
  const points = table.rows
    .map((r) => ({ x: r[label] ?? "", y: toNumber(r[value] ?? "") }))
    .filter((p): p is { x: string; y: number } => p.y !== null && p.x !== "")
    .slice(0, MAX_POINTS);
  if (points.length < 2) return null;
  const kind = points.every((p) => isTime(p.x)) ? "line" : "bar";
  return { kind, label: table.headers[label] ?? "", value: table.headers[value] ?? "", points };
}

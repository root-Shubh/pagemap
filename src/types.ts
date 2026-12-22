export interface Heading {
  level: number;
  text: string;
}

export interface Table {
  caption: string;
  headers: string[];
  rows: string[][];
}

export interface Figure {
  src: string;
  caption: string;
}

export interface PageData {
  url: string;
  title: string;
  /** Text the user has selected, if any. */
  selection: string;
  headings: Heading[];
  text: string;
  tables: Table[];
  figures: Figure[];
  /** Mermaid sources found in the page. */
  mermaid: string[];
}

export interface DiagramNode {
  id: string;
  label: string;
  sub?: string;
  group?: string;
  /** Link opened when the node is clicked. Set by our code, never by a model. */
  url?: string;
}

export interface DiagramEdge {
  from: string;
  to: string;
  label?: string;
  dashed?: boolean;
}

export interface Diagram {
  title: string;
  groups: { id: string; label: string }[];
  nodes: DiagramNode[];
  edges: DiagramEdge[];
}

export interface Analysis {
  summary: string;
  keyPoints: string[];
  diagrams: Diagram[];
}

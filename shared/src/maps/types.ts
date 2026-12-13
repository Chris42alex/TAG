export interface Point {
  x: number;
  y: number;
}

/** Axis-aligned rectangle; x and y are its top-left corner. */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A one-way ledge. `y` is the top at its left end; `rise` is how much lower the right end is. */
export interface Ledge extends Rect {
  rise?: number;
}

/** The gameplay half of a map. How it looks lives in the client. */
export interface MapDefinition {
  id: string;
  name: string;
  /** One-way ledges. The floor along the bottom is part of every map. */
  platforms: readonly Ledge[];
  spawnPoints: readonly Point[];
}

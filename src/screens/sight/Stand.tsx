import outlines from "../../../content/sight/outline.json";

/** Someone from the side, standing, square by square like our icons. For the squat; the others are read from how their cards begin. */
const BODY = `
..####...
.######..
.######..
.#######.
.######..
..####...
..###....
.######..
.#######.
.#######.
.#######.
.#######.
.#######.
.######..
.######..
.######..
.######..
.######..
.#######.
.#######.
.#######.
.######..
.######..
..#####..
..#####..
..#####..
..#####..
..#####..
..####...
..####...
..####...
.#####...
.#####...
.####....
..###....
..###....
..###....
..####...
..#######
..#######`.trim().split("\n");
/** A body in squares, filled in. */
export function Drawn({ rows }: { rows: readonly string[] }) {
  return <svg viewBox={`0 0 ${rows[0].length} ${rows.length}`} aria-hidden="true">{rows.flatMap((row, y) => [...row].map((c, x) => c === "#" && <rect key={`${x} ${y}`} x={x} y={y} width="1.02" height="1.02" />))}</svg>;
}
const ALL = outlines as Readonly<Record<string, string[]>>;

/** Where to stand, drawn over the preview until someone stands there. */
export function Stand({ move = "squat", className }: { move?: string; className: string }) {
  const rows = ALL[move] ?? BODY, there = (x: number, y: number) => rows[y]?.[x] === "#";
  const edge = rows.flatMap((row, y) => [...row].map((_, x) => [x, y] as const)).filter(([x, y]) => there(x, y) && !(there(x - 1, y) && there(x + 1, y) && there(x, y - 1) && there(x, y + 1)));
  // Someone who sits is lower than someone who stands, and is drawn so.
  return (
    <svg className={className} viewBox={`0 ${Math.min(0, rows.length - BODY.length)} ${rows[0].length} ${Math.max(BODY.length, rows.length)}`} preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      {edge.map(([x, y]) => <rect key={`${x} ${y}`} x={x + 0.14} y={y + 0.14} width=".72" height=".72" />)}
    </svg>
  );
}

/** Someone from the side, standing, square by square like our icons. */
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
const there = (x: number, y: number) => BODY[y]?.[x] === "#";
const EDGE = BODY.flatMap((row, y) => [...row].map((_, x) => [x, y] as const)).filter(([x, y]) => there(x, y) && !(there(x - 1, y) && there(x + 1, y) && there(x, y - 1) && there(x, y + 1)));

/** Where to stand, drawn over the preview until someone stands there. */
export const Stand = ({ className }: { className: string }) => (
  <svg className={className} viewBox={`0 0 ${BODY[0].length} ${BODY.length}`} aria-hidden="true">
    {EDGE.map(([x, y]) => <rect key={`${x} ${y}`} x={x + 0.14} y={y + 0.14} width=".72" height=".72" />)}
  </svg>
);

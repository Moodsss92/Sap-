/**
 * Chaîne des transferts de stock intercompany (SVG en ligne, sans librairie).
 * Clés de special procurement du Team 2 guide (E1.4 · OMD9) :
 * D1 Delft → Antwerp · A1 Antwerp → Breda · B1 Breda → Antwerp / Brussels.
 */
const PLANTS = {
  P2BR: { x: 170, y: 95, name: "Breda" },
  P2DE: { x: 170, y: 255, name: "Delft" },
  P2BX: { x: 570, y: 95, name: "Brussels" },
  P2AN: { x: 570, y: 255, name: "Antwerp" },
} as const;
type PlantKey = keyof typeof PLANTS;

const W = 128; // largeur d'un plant
const H = 54;

const FLOWS: { from: PlantKey; to: PlantKey; key: string; bend: number; lx: number; ly: number }[] = [
  { from: "P2BR", to: "P2BX", key: "B1", bend: 0, lx: 370, ly: 80 },
  { from: "P2DE", to: "P2AN", key: "D1", bend: 0, lx: 370, ly: 240 },
  { from: "P2BR", to: "P2AN", key: "B1", bend: -40, lx: 330, ly: 150 },
  { from: "P2AN", to: "P2BR", key: "A1", bend: -40, lx: 410, ly: 208 },
];

/** Point de sortie / d'entrée sur le bord du rectangle, vers l'autre plant. */
function edge(p: { x: number; y: number }, q: { x: number; y: number }) {
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const sx = dx === 0 ? Infinity : W / 2 / Math.abs(dx);
  const sy = dy === 0 ? Infinity : H / 2 / Math.abs(dy);
  const s = Math.min(sx, sy);
  return { x: p.x + dx * s, y: p.y + dy * s };
}

function path(f: (typeof FLOWS)[number]) {
  const a = PLANTS[f.from];
  const b = PLANTS[f.to];
  const p = edge(a, b);
  const q = edge(b, a);
  if (!f.bend) return `M ${p.x} ${p.y} L ${q.x - Math.sign(q.x - p.x) * 6} ${q.y}`;
  // Courbe décalée perpendiculairement pour séparer les flux opposés
  const mx = (p.x + q.x) / 2;
  const my = (p.y + q.y) / 2;
  const len = Math.hypot(q.x - p.x, q.y - p.y);
  const nx = (-(q.y - p.y) / len) * f.bend;
  const ny = ((q.x - p.x) / len) * f.bend;
  return `M ${p.x} ${p.y} Q ${mx + nx} ${my + ny} ${q.x} ${q.y}`;
}

export function ProcessChain() {
  const blue = "rgb(var(--blue))";
  const label = "rgb(var(--label))";
  const muted = "rgb(var(--label3))";
  return (
    <figure className="w-full">
      <svg
        viewBox="0 0 740 340"
        className="h-auto w-full"
        role="img"
        aria-labelledby="chain-title chain-desc"
      >
        <title id="chain-title">Intercompany stock transfer chain</title>
        <desc id="chain-desc">
          Company code C2NL groups Breda P2BR and Delft P2DE; C2BE groups Brussels P2BX and Antwerp P2AN. Transfers: D1 Delft to
          Antwerp, A1 Antwerp to Breda, B1 Breda to Antwerp and Brussels.
        </desc>
        <defs>
          <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" style={{ fill: blue }} />
          </marker>
        </defs>

        {/* Company codes */}
        {[
          { x: 30, cc: "C2NL", sub: "Philo Televisions NL" },
          { x: 430, cc: "C2BE", sub: "Philo Televisions BE" },
        ].map((g) => (
          <g key={g.cc}>
            <rect x={g.x} y={20} width={280} height={300} rx={18} style={{ fill: "rgb(var(--fill) / 0.08)", stroke: "rgb(var(--sep))" }} strokeDasharray="6 5" />
            <text x={g.x + 18} y={46} style={{ fill: label }} fontSize={15} fontWeight={700}>
              {g.cc}
            </text>
            <text x={g.x + 70} y={46} style={{ fill: muted }} fontSize={12}>
              {g.sub}
            </text>
          </g>
        ))}

        {/* Flux */}
        {FLOWS.map((f) => (
          <g key={`${f.from}-${f.to}`}>
            <path d={path(f)} fill="none" style={{ stroke: blue }} strokeWidth={2.2} markerEnd="url(#arrow)" />
            <g transform={`translate(${f.lx} ${f.ly})`}>
              <rect x={-17} y={-11} width={34} height={22} rx={11} style={{ fill: "rgb(var(--card))", stroke: blue }} strokeWidth={1.2} />
              <text textAnchor="middle" y={4.5} style={{ fill: blue }} fontSize={12} fontWeight={700}>
                {f.key}
              </text>
            </g>
          </g>
        ))}

        {/* Plants */}
        {(Object.keys(PLANTS) as PlantKey[]).map((k) => {
          const p = PLANTS[k];
          return (
            <g key={k}>
              <rect x={p.x - W / 2} y={p.y - H / 2} width={W} height={H} rx={12} style={{ fill: "rgb(var(--card))", stroke: "rgb(var(--sep))" }} />
              <text x={p.x} y={p.y - 3} textAnchor="middle" style={{ fill: label }} fontSize={14} fontWeight={600}>
                {p.name}
              </text>
              <text x={p.x} y={p.y + 15} textAnchor="middle" style={{ fill: blue }} fontSize={12} fontFamily="ui-monospace, Menlo, monospace" fontWeight={600}>
                {k}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-2 text-[12.5px] text-label3">
        Special procurement keys (E1.4 · OMD9): <b>D1</b> Delft → Antwerp · <b>A1</b> Antwerp → Breda · <b>B1</b> Breda → Antwerp
        and Brussels.
      </figcaption>
    </figure>
  );
}

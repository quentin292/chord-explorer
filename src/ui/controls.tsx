const NEEDLE = { cx: 146, cy: 214, r: 130 }
const at = (degrees: number, r: number) => { const a = ((degrees - 90) * Math.PI) / 180; return [NEEDLE.cx + r * Math.cos(a), NEEDLE.cy + r * Math.sin(a)] }
/** Cadran à aiguille : dissonance d'un accord, de calme à tendu. */
export function Meter({ value }: { value: number }) {
  const [a, b, c] = [at(-48, NEEDLE.r), at(19, NEEDLE.r), at(48, NEEDLE.r)]
  return (
    <div className="meter" role="img" aria-label={`Tension de l’accord : ${Math.round(value * 100)} sur 100`} data-tip="Tension de l’accord seul, mesurée sur ses intervalles. Les demi-tons, le triton et la quinte augmentée la font monter.">
      <svg viewBox="0 0 292 220" aria-hidden="true">
        {Array.from({ length: 21 }, (_, i) => { const d = -48 + 4.8 * i; const [p, q] = [at(d, NEEDLE.r), at(d, NEEDLE.r + (i % 5 ? 8 : 15))]; return <line key={i} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} className={i > 14 ? 'hot' : ''} strokeWidth={i % 5 ? 1.2 : 2} /> })}
        <path d={`M${a}A${NEEDLE.r} ${NEEDLE.r} 0 0 1 ${b}`} strokeWidth="1.6" />
        <path d={`M${b}A${NEEDLE.r} ${NEEDLE.r} 0 0 1 ${c}`} strokeWidth="4" className="hot" />
        {[['Calme', -41], ['Coloré', 0], ['Tendu', 41]].map(([label, d]) => { const p = at(Number(d), NEEDLE.r + 27); return <text key={label} x={p[0]} y={p[1]} transform={`rotate(${Number(d) * 0.55} ${p})`} className={Number(d) > 20 ? 'hot' : ''}>{label}</text> })}
        <g className="needle" style={{ transform: `rotate(${-48 + 96 * value}deg)`, transformOrigin: `${NEEDLE.cx}px ${NEEDLE.cy}px` }}><line x1={NEEDLE.cx} y1={NEEDLE.cy} x2={NEEDLE.cx} y2={NEEDLE.cy - NEEDLE.r - 4} strokeWidth="2" /></g>
        <path d="M108 220a38 38 0 0 1 76 0z" className="hub" />
      </svg>
    </div>
  )
}

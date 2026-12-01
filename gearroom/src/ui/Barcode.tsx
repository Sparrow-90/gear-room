import './shared.css';
const QUIET = 6;

// Deterministic decorative bars derived from character codes of `value`.
function bars(value: string): { x: number; w: number }[] {
  const out: { x: number; w: number }[] = [];
  let x = QUIET;
  out.push({ x, w: 1 }, { x: x + 2, w: 1 }); // start guard
  x += 4;
  for (const ch of value) {
    const code = ch.charCodeAt(0);
    for (let bit = 0; bit < 4; bit++) {
      const w = ((code >> (bit * 2)) & 3) + 1;
      out.push({ x, w });
      x += w + 1 + ((code >> bit) & 1);
    }
  }
  out.push({ x, w: 1 }, { x: x + 2, w: 1 }); // end guard
  return out;
}

export function Barcode({ value, height = 40 }: { value: string; height?: number }) {
  const list = bars(value);
  const last = list[list.length - 1];
  const width = last.x + last.w + QUIET;
  return (
    <div className="barcode">
      <svg aria-hidden="true" focusable="false" viewBox={`0 0 ${width} ${height}`} width={width} height={height} preserveAspectRatio="none">
        {list.map((b, i) => (
          <rect key={i} x={b.x} y={0} width={b.w} height={height} fill="currentColor" />
        ))}
      </svg>
      <span className="barcode__value">{value}</span>
    </div>
  );
}

import { brl } from '../lib/finance';

const COLORS = ['#4fb286', '#5b8dd6', '#d9a441', '#d1603d', '#9b72d4', '#4fb2a6', '#e0709a', '#b8c94f', '#e08a4f', '#4f8de0'];

export default function PieChart({ data, size = 160, incomeForPct = 0 }) {
  const total = Object.values(data).reduce((a, b) => a + b, 0);
  if (!total) return <div className="empty">Sem dados</div>;

  const entries = Object.entries(data).sort((a, b) => b[1] - a[1]);
  let angle = -Math.PI / 2;
  const r = size / 2, cx = r, cy = r;
  const slices = [];

  entries.forEach(([, val], i) => {
    const sweep = (val / total) * 2 * Math.PI;
    const x1 = cx + r * Math.cos(angle), y1 = cy + r * Math.sin(angle);
    const x2 = cx + r * Math.cos(angle + sweep), y2 = cy + r * Math.sin(angle + sweep);
    const lg = sweep > Math.PI ? 1 : 0;
    slices.push(
      <path key={i} d={`M${cx},${cy} L${x1},${y1} A${r},${r} 0 ${lg},1 ${x2},${y2} Z`} fill={COLORS[i % COLORS.length]} opacity=".9" />
    );
    angle += sweep;
  });

  return (
    <>
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size}>{slices}</svg>
      <div className="legend">
        {entries.map(([label, val], i) => (
          <div className="legend-item" key={label}>
            <div className="legend-dot" style={{ background: COLORS[i % COLORS.length] }} />
            {label}: {brl(val)}
            {incomeForPct > 0 && (
              <span style={{ color: 'var(--text-faint)' }}> ({Math.round((val / incomeForPct) * 100)}% da renda)</span>
            )}
          </div>
        ))}
      </div>
    </>
  );
}

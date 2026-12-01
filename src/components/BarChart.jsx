import { ymLabel } from '../lib/finance';

export default function BarChart({ months, series }) {
  const maxVal = Math.max(...series.flatMap(s => s.values), 1);
  const w = 400, h = 160;
  const leftPad = 6, rightPad = 6, groupGap = 8, barGap = 2;
  const n = months.length, s = series.length;
  const groupW = (w - leftPad - rightPad - (n - 1) * groupGap) / n;
  const barW = Math.max(4, Math.floor((groupW - (s - 1) * barGap) / s));
  const groupWUsed = barW * s + (s - 1) * barGap;

  const bars = [];
  const xLabels = [];
  months.forEach((m, i) => {
    const gx = leftPad + i * (groupW + groupGap);
    series.forEach((se, si) => {
      const v = se.values[i] || 0;
      const bh = Math.max(2, Math.round((v / maxVal) * (h - 20)));
      const x = gx + si * (barW + barGap);
      bars.push(<rect key={`${i}-${si}`} x={x} y={h - 20 - bh} width={barW} height={bh} rx="2" fill={se.color} opacity=".85" />);
    });
    xLabels.push(<text key={i} x={gx + groupWUsed / 2} y={h - 4} textAnchor="middle" fontSize="9" fill="#5a616f">{ymLabel(m)}</text>);
  });

  return (
    <>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: h }}>{bars}{xLabels}</svg>
      <div className="legend">
        {series.map(se => (
          <div className="legend-item" key={se.label}>
            <div className="legend-dot" style={{ background: se.color }} />{se.label}
          </div>
        ))}
      </div>
    </>
  );
}

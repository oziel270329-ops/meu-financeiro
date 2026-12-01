import { ymLabel } from '../lib/finance';

export default function LineChart({ months, values }) {
  const w = 500, h = 120, padX = 32;
  const min = Math.min(...values), max = Math.max(...values, 0.01);
  const range = max - min || 1;
  const xAt = i => Math.round(padX + i * ((w - 2 * padX) / (months.length - 1 || 1)));
  const yAt = v => Math.round(h - 20 - ((v - min) / range) * (h - 30));

  const pts = values.map((v, i) => `${xAt(i)},${yAt(v)}`).join(' ');
  const hasZeroLine = min < 0 && max > 0;
  const zeroY = yAt(0);

  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: h }}>
      {hasZeroLine && <line x1="0" y1={zeroY} x2={w} y2={zeroY} stroke="#2d323d" strokeDasharray="4" />}
      <polyline points={pts} fill="none" stroke="#4fb286" strokeWidth="2.5" strokeLinejoin="round" />
      {values.map((v, i) => (
        <circle key={i} cx={xAt(i)} cy={yAt(v)} r="4" fill={v >= 0 ? '#4fb286' : '#d1603d'} />
      ))}
      {values.map((v, i) => (
        <text key={`val-${i}`} x={xAt(i)} y={yAt(v) - 6} textAnchor="middle" fontSize="10"
          fontFamily="'JetBrains Mono',monospace" fill={v >= 0 ? '#4fb286' : '#d1603d'}>
          {v >= 0 ? '+' : ''}{Math.round(v).toLocaleString('pt-BR')}
        </text>
      ))}
      {months.map((m, i) => (
        <text key={`lbl-${i}`} x={xAt(i)} y={h - 4} textAnchor="middle" fontSize="9" fill="#5a616f">{ymLabel(m)}</text>
      ))}
    </svg>
  );
}

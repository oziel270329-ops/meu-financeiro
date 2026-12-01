import { useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  allCardsTotalForMonth, brl, fixedTotalForMonth, totalForMonth, ymAdd, ymFull, ymNow,
} from '../lib/finance';

export default function Projecao() {
  const { recurringDebts, cards, purchases, expenses } = useApp();
  const [range, setRange] = useState(12);
  const now = ymNow();
  const months = Array.from({ length: range }, (_, i) => ymAdd(now, i));
  let cum = 0;

  return (
    <div>
      <div className="page-title">Projeção</div>
      <div className="form-row" style={{ marginBottom: 18 }}>
        <div className="field" style={{ maxWidth: 160 }}>
          <label>Horizonte</label>
          <select value={range} onChange={e => setRange(parseInt(e.target.value))}>
            <option value={6}>6 meses</option>
            <option value={12}>12 meses</option>
            <option value={24}>24 meses</option>
            <option value={36}>36 meses</option>
          </select>
        </div>
      </div>
      <div className="panel">
        <table>
          <thead>
            <tr><th>Mês</th><th style={{ textAlign: 'right' }}>Fixas</th><th style={{ textAlign: 'right' }}>Cartões</th><th style={{ textAlign: 'right' }}>Extras</th><th style={{ textAlign: 'right' }}>Total</th><th style={{ textAlign: 'right' }}>Acumulado</th></tr>
          </thead>
          <tbody>
            {months.map(m => {
              const f = fixedTotalForMonth(recurringDebts.data, m);
              const c = allCardsTotalForMonth(cards.data, purchases.data, m);
              const g = totalForMonth(expenses.data, m);
              const t = f + c + g;
              cum += t;
              return (
                <tr key={m} style={m === now ? { background: 'var(--amber-dim)' } : undefined}>
                  <td>{ymFull(m)}{m === now && <span className="tag amber" style={{ marginLeft: 6 }}>atual</span>}</td>
                  <td className="num" data-label="Fixas">{brl(f)}</td>
                  <td className="num" data-label="Cartões">{brl(c)}</td>
                  <td className="num" data-label="Extras">{g ? brl(g) : <span style={{ color: 'var(--text-faint)' }}>—</span>}</td>
                  <td className="num" data-label="Total" style={{ fontWeight: 700 }}>{brl(t)}</td>
                  <td className="num" data-label="Acumulado" style={{ color: 'var(--text-dim)' }}>{brl(cum)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

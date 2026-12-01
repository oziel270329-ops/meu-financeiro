import { useApp } from '../context/AppContext';
import { allCardsTotalForMonth, brlInt, fixedTotalForMonth, ymAdd, ymLabel, ymNow } from '../lib/finance';

export default function MonthTape() {
  const { viewMonth, setViewMonth, recurringDebts, cards, purchases } = useApp();
  const months = Array.from({ length: 12 }, (_, i) => ymAdd(ymNow(), i - 3));
  const values = months.map(m => fixedTotalForMonth(recurringDebts.data, m) + allCardsTotalForMonth(cards.data, purchases.data, m));
  const max = Math.max(...values, 1);

  return (
    <div className="tape">
      {months.map((m, i) => {
        const v = values[i];
        const h = Math.max(3, Math.round((v / max) * 70));
        const active = m === viewMonth;
        return (
          <div key={m} className={`tape-month${active ? ' active-month' : ''}`} onClick={() => setViewMonth(m)}>
            <div className="tape-bar-wrap">
              <div className="tape-bar" style={{ height: h, background: active ? 'var(--amber)' : 'var(--blue)' }} />
            </div>
            <div className="tape-val">{brlInt(v)}</div>
            <div className="tape-label">{ymLabel(m)}</div>
          </div>
        );
      })}
    </div>
  );
}

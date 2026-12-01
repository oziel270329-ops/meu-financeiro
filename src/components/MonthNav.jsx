import { useApp } from '../context/AppContext';
import { ymAdd, ymFull, ymNow } from '../lib/finance';

export default function MonthNav() {
  const { viewMonth, setViewMonth } = useApp();
  return (
    <div className="month-nav">
      <button className="btn-icon" onClick={() => setViewMonth(ymAdd(viewMonth, -1))}>◀</button>
      <div className="current">{ymFull(viewMonth)}</div>
      <button className="btn-icon" onClick={() => setViewMonth(ymAdd(viewMonth, 1))}>▶</button>
      <button className="btn secondary btn-sm" onClick={() => setViewMonth(ymNow())}>Hoje</button>
    </div>
  );
}

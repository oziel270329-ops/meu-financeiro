import { useApp } from '../context/AppContext';
import MonthTape from '../components/MonthTape';
import MonthNav from '../components/MonthNav';
import PieChart from '../components/PieChart';
import BarChart from '../components/BarChart';
import LineChart from '../components/LineChart';
import {
  allCardsTotalForMonth, brl, fixedDebtsForMonth, fixedTotalForMonth, forMonth, investGoalForMonth,
  monthGrandTotal, purchaseAmountForMonth, totalForMonth, totalOutstandingDebt, ymAdd, ymFull, ymLabel,
} from '../lib/finance';

export default function Dashboard() {
  const { viewMonth, recurringDebts, cards, purchases, expenses, incomes, investments, settings } = useApp();
  const ym = viewMonth;

  const income = totalForMonth(incomes.data, ym);
  const fixed = fixedTotalForMonth(recurringDebts.data, ym);
  const cardsTotal = allCardsTotalForMonth(cards.data, purchases.data, ym);
  const extra = totalForMonth(expenses.data, ym);
  const total = fixed + cardsTotal + extra;
  const saldo = income - total;
  const outstanding = totalOutstandingDebt(recurringDebts.data, purchases.data, cards.data);

  // Comprometimento de renda (só fixas + cartões, igual ao original)
  const compPct = income > 0 ? Math.round(((fixed + cardsTotal) / income) * 100) : 0;
  const compColor = compPct >= 90 ? 'var(--red)' : compPct >= 70 ? 'var(--amber)' : 'var(--green)';
  const compEmoji = compPct >= 90 ? '🔴' : compPct >= 70 ? '🟡' : '🟢';
  const compBarW = Math.min(100, compPct);

  // Gastos por categoria (fixas + cartão + extras)
  const byCat = {};
  forMonth(expenses.data, ym).forEach(e => { byCat[e.category] = (byCat[e.category] || 0) + Number(e.amount); });
  purchases.data.forEach(p => {
    const v = purchaseAmountForMonth(p, ym);
    if (v > 0) { const cat = p.category || 'Outros'; byCat[cat] = (byCat[cat] || 0) + v; }
  });
  fixedDebtsForMonth(recurringDebts.data, ym).forEach(d => {
    const cat = d.category || 'Outros';
    byCat[cat] = (byCat[cat] || 0) + (d.overrides?.[ym]?.amount ?? Number(d.amount));
  });

  // Meta de investimento
  const goalPct = settings.data.investGoalPct || 0;
  const goal = investGoalForMonth(incomes.data, goalPct, ym);
  const invested = totalForMonth(investments.data, ym);
  const pctOfGoal = goal > 0 ? Math.round((invested / goal) * 100) : (invested > 0 ? 100 : 0);
  const investBarW = Math.min(100, pctOfGoal);
  const investColor = invested >= goal && goal > 0 ? 'var(--green)' : invested >= goal * 0.5 ? 'var(--amber)' : 'var(--red)';
  const investEmoji = invested >= goal && goal > 0 ? '🟢' : invested >= goal * 0.5 ? '🟡' : '🔴';

  // Onde foi sua renda
  const fixedPct = income > 0 ? (fixed / income) * 100 : 0;
  const cardsPct = income > 0 ? (cardsTotal / income) * 100 : 0;
  const extraPct = income > 0 ? (extra / income) * 100 : 0;
  const totalPct = income > 0 ? (total / income) * 100 : 0;
  const sobraPct = Math.max(0, 100 - totalPct);
  const scale = totalPct > 100 ? 100 / totalPct : 1;

  const prevYm = ymAdd(ym, -1);
  const prevIncome = totalForMonth(incomes.data, prevYm);
  const prevTotal = fixedTotalForMonth(recurringDebts.data, prevYm) + allCardsTotalForMonth(cards.data, purchases.data, prevYm) + totalForMonth(expenses.data, prevYm);
  const prevTotalPct = prevIncome > 0 ? (prevTotal / prevIncome) * 100 : null;

  // Últimos 6 meses (gráficos de barra e linha)
  const last6 = Array.from({ length: 6 }, (_, i) => ymAdd(ym, -5 + i));
  const barSeries = [
    { label: 'Entradas', color: '#4fb286', values: last6.map(m => totalForMonth(incomes.data, m)) },
    { label: 'Saídas', color: '#d1603d', values: last6.map(m => monthGrandTotal(recurringDebts.data, cards.data, purchases.data, expenses.data, m)) },
  ];
  const saldoLine = last6.map(m => totalForMonth(incomes.data, m) - monthGrandTotal(recurringDebts.data, cards.data, purchases.data, expenses.data, m));

  return (
    <div>
      <div className="page-title">Dashboard</div>
      <div className="page-sub">Resumo de {ymFull(ym)}</div>
      <MonthNav />

      <div className="stat-grid">
        <div className="stat">
          <div className="stat-label">Entradas do mês</div>
          <div className="stat-value green mono">{brl(income)}</div>
          <div className="stat-note">{forMonth(incomes.data, ym).length} lançamento(s)</div>
        </div>
        <div className="stat">
          <div className="stat-label">Contas fixas</div>
          <div className="stat-value blue mono">{brl(fixed)}</div>
          <div className="stat-note">{fixedDebtsForMonth(recurringDebts.data, ym).length} ativa(s)</div>
        </div>
        <div className="stat">
          <div className="stat-label">Faturas de cartão</div>
          <div className="stat-value amber mono">{brl(cardsTotal)}</div>
          <div className="stat-note">{cards.data.length} cartão(ões)</div>
        </div>
        <div className="stat">
          <div className="stat-label">Gastos extras</div>
          <div className="stat-value red mono">{brl(extra)}</div>
          <div className="stat-note">{forMonth(expenses.data, ym).length} lançamento(s)</div>
        </div>
        <div className="stat">
          <div className="stat-label">Total do mês</div>
          <div className="stat-value mono">{brl(total)}</div>
        </div>
        <div className="stat">
          <div className="stat-label">Saldo do mês</div>
          <div className={`stat-value mono ${saldo >= 0 ? 'green' : 'red'}`}>{brl(saldo)}</div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-title">Comprometimento de renda — {ymFull(ym)}</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 10 }}>
          <div style={{ fontSize: 28, fontWeight: 700, fontFamily: "'JetBrains Mono',monospace", color: compColor }}>
            {compEmoji} {compPct}%
          </div>
          <div style={{ fontSize: 13, color: 'var(--text-dim)' }}>
            {brl(fixed + cardsTotal)} de {brl(income)} comprometidos com fixas + cartões
            <br />
            <span style={{ color: 'var(--text-faint)', fontSize: 12 }}>
              Sobra livre: <b style={{ color: 'var(--green)' }}>{brl(Math.max(0, income - fixed - cardsTotal))}</b> antes dos gastos extras
            </span>
          </div>
        </div>
        <div style={{ background: 'var(--bg-elevated)', borderRadius: 6, height: 10, overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${compBarW}%`, background: compColor, borderRadius: 6, transition: '.5s' }} />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-faint)', marginTop: 4 }}>
          <span>0%</span>
          <span style={{ color: 'var(--green)' }}>Confortável &lt;70%</span>
          <span style={{ color: 'var(--amber)' }}>Apertado 70-90%</span>
          <span style={{ color: 'var(--red)' }}>Crítico &gt;90%</span>
          <span>100%</span>
        </div>
      </div>

      <div className="panel">
        <div className="panel-title">Dívida total em aberto</div>
        <div className="stat-value red mono" style={{ fontSize: 26 }}>{brl(outstanding)}</div>
      </div>

      {!goalPct ? (
        <div className="panel">
          <div className="panel-title">Meta de investimento</div>
          <div className="hint">Você ainda não definiu quanto da renda quer investir. Configure em Investir.</div>
        </div>
      ) : (
        <div className="panel">
          <div className="panel-title">Meta de investimento ({goalPct}% da renda) — {ymFull(ym)}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 10 }}>
            <div style={{ fontSize: 28, fontWeight: 700, fontFamily: "'JetBrains Mono',monospace", color: investColor }}>
              {investEmoji} {pctOfGoal}%
            </div>
            <div style={{ fontSize: 13, color: 'var(--text-dim)' }}>
              Meta: <b>{brl(goal)}</b> · Investido: <b style={{ color: 'var(--green)' }}>{brl(invested)}</b>
            </div>
          </div>
          <div style={{ background: 'var(--bg-elevated)', borderRadius: 6, height: 10, overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${investBarW}%`, background: investColor, borderRadius: 6, transition: '.5s' }} />
          </div>
        </div>
      )}

      {income > 0 && (
        <div className="panel">
          <div className="panel-title">Onde foi sua renda — {ymFull(ym)}</div>
          <div style={{ background: 'var(--bg-elevated)', borderRadius: 6, height: 22, overflow: 'hidden', display: 'flex', marginBottom: 12 }}>
            {fixedPct > 0 && <div style={{ width: `${fixedPct * scale}%`, background: 'var(--blue)' }} title={`Fixas ${Math.round(fixedPct)}%`} />}
            {cardsPct > 0 && <div style={{ width: `${cardsPct * scale}%`, background: 'var(--amber)' }} title={`Cartão ${Math.round(cardsPct)}%`} />}
            {extraPct > 0 && <div style={{ width: `${extraPct * scale}%`, background: 'var(--red)' }} title={`Extras ${Math.round(extraPct)}%`} />}
            {sobraPct > 0 && <div style={{ width: `${sobraPct * scale}%`, background: 'var(--green)' }} title={`Sobrou ${Math.round(sobraPct)}%`} />}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, fontSize: 12.5, marginBottom: 10 }}>
            <span><i style={dotStyle('var(--blue)')} />Fixas: <b>{Math.round(fixedPct)}%</b></span>
            <span><i style={dotStyle('var(--amber)')} />Cartão: <b>{Math.round(cardsPct)}%</b></span>
            <span><i style={dotStyle('var(--red)')} />Extras: <b>{Math.round(extraPct)}%</b></span>
            <span><i style={dotStyle('var(--green)')} />{totalPct > 100 ? 'Estourou' : 'Sobrou'}: <b>{totalPct > 100 ? '-' + Math.round(totalPct - 100) : Math.round(sobraPct)}%</b></span>
          </div>
          {prevTotalPct !== null && (
            <div className="hint" style={{ margin: 0 }}>
              {(() => {
                const delta = Math.round(totalPct - prevTotalPct);
                const arrow = delta > 0 ? '▲' : delta < 0 ? '▼' : '—';
                const color = delta > 0 ? 'var(--red)' : delta < 0 ? 'var(--green)' : 'var(--text-dim)';
                return (
                  <>
                    <span style={{ color, fontWeight: 700 }}>{arrow} {Math.abs(delta)}p.p.</span>{' '}
                    <span style={{ color: 'var(--text-faint)' }}>vs {ymLabel(prevYm)} ({Math.round(prevTotalPct)}% da renda)</span>
                  </>
                );
              })()}
            </div>
          )}
        </div>
      )}

      <div className="panel">
        <div className="panel-title">Navegar por mês — clique para selecionar</div>
        <MonthTape />
      </div>

      <div className="chart-grid">
        <div className="panel">
          <div className="panel-title">Gastos por categoria (fixas + cartão + extras) — {ymLabel(ym)}</div>
          {Object.keys(byCat).length ? <PieChart data={byCat} incomeForPct={income} /> : <div className="empty">Nenhum gasto ou compra de cartão este mês</div>}
        </div>
        <div className="panel">
          <div className="panel-title">Entradas x Saídas — últimos 6 meses</div>
          <BarChart months={last6} series={barSeries} />
        </div>
      </div>

      <div className="panel">
        <div className="panel-title">Evolução do saldo — últimos 6 meses</div>
        <LineChart months={last6} values={saldoLine} />
      </div>
    </div>
  );
}

function dotStyle(color) {
  return { display: 'inline-block', width: 9, height: 9, borderRadius: 2, background: color, marginRight: 5 };
}

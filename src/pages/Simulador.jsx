import { useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  allCardsTotalForMonth, brl, fixedTotalForMonth, totalForMonth, ymAdd, ymFull, ymLabel, ymNow,
} from '../lib/finance';

export default function Simulador() {
  const { recurringDebts, cards, purchases, expenses, incomes } = useApp();
  const [renda, setRenda] = useState('');
  const [parcela, setParcela] = useState('');
  const [parcelas, setParcelas] = useState(12);
  const [mes, setMes] = useState(ymNow());

  const income = totalForMonth(incomes.data, ymNow());
  const meses = parseInt(parcelas) || 12;
  const parcMensal = parseFloat(parcela) || 0;
  const valor = Math.round(parcMensal * meses * 100) / 100;
  const mesInicio = mes || ymNow();
  const rendaBase = parseFloat(renda) || income;

  const totalFor = m => fixedTotalForMonth(recurringDebts.data, m) + allCardsTotalForMonth(cards.data, purchases.data, m) + totalForMonth(expenses.data, m);

  let content = null;
  if (parcMensal > 0 && rendaBase > 0) {
    const months = Array.from({ length: meses }, (_, i) => ymAdd(mesInicio, i));
    const mesesVermelhos = months.filter(m => rendaBase - (totalFor(m) + parcMensal) < 0).length;
    const piorMes = months.reduce((worst, m) => {
      const s = rendaBase - (totalFor(m) + parcMensal);
      return s < worst.s ? { m, s } : worst;
    }, { m: null, s: Infinity });

    content = (
      <>
        <div className="stat-grid" style={{ marginTop: 16 }}>
          <div className="stat"><div className="stat-label">Parcela mensal</div><div className="stat-value amber mono">{brl(parcMensal)}</div></div>
          <div className="stat"><div className="stat-label">Total a pagar</div><div className="stat-value red mono">{brl(valor)}</div></div>
          <div className="stat">
            <div className="stat-label">Meses no vermelho</div>
            <div className={`stat-value ${mesesVermelhos > 0 ? 'red' : 'green'} mono`}>{mesesVermelhos}</div>
            <div className="stat-note">de {meses} meses</div>
          </div>
          <div className="stat">
            <div className="stat-label">Pior mês</div>
            <div className="stat-value mono" style={{ fontSize: 16, color: piorMes.s < 0 ? 'var(--red)' : 'var(--green)' }}>{piorMes.m ? ymLabel(piorMes.m) : '—'}</div>
            <div className="stat-note">{brl(piorMes.s)} de saldo</div>
          </div>
        </div>
        <div className="panel">
          <div className="panel-title">Impacto mês a mês</div>
          <table>
            <thead><tr><th>Mês</th><th>Gastos atuais</th><th>+ Parcela</th><th>Total</th><th>Saldo</th><th>Comprometimento</th></tr></thead>
            <tbody>
              {months.map(m => {
                const totalSemSim = totalFor(m);
                const totalComSim = totalSemSim + parcMensal;
                const saldoComSim = rendaBase - totalComSim;
                const compPct = Math.min(100, Math.round((totalComSim / rendaBase) * 100));
                const semaforo = saldoComSim < 0 ? '🔴' : saldoComSim < rendaBase * 0.1 ? '🟡' : '🟢';
                return (
                  <tr key={m} style={saldoComSim < 0 ? { background: 'var(--red-dim)' } : undefined}>
                    <td>{ymFull(m)}{m === ymNow() && <span className="tag amber" style={{ marginLeft: 6 }}>hoje</span>}</td>
                    <td className="num" data-label="Gastos atuais" style={{ color: 'var(--text-dim)' }}>{brl(totalSemSim)}</td>
                    <td className="num" data-label="+ Parcela" style={{ color: 'var(--amber)' }}>{brl(parcMensal)}</td>
                    <td className="num" data-label="Total" style={{ fontWeight: 700 }}>{brl(totalComSim)}</td>
                    <td className="num" data-label="Saldo" style={{ color: saldoComSim >= 0 ? 'var(--green)' : 'var(--red)', fontWeight: 700 }}>{semaforo} {brl(saldoComSim)}</td>
                    <td data-label="Comprometimento">
                      <div style={{ background: 'var(--bg-elevated)', borderRadius: 3, height: 6, width: 80, overflow: 'hidden', display: 'inline-block' }}>
                        <div style={{ height: '100%', width: `${compPct}%`, background: compPct >= 90 ? 'var(--red)' : compPct >= 70 ? 'var(--amber)' : 'var(--green)', borderRadius: 3 }} />
                      </div>
                      <span style={{ fontSize: 10, color: 'var(--text-faint)', marginLeft: 4 }}>{compPct}%</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </>
    );
  }

  return (
    <div>
      <div className="page-title">Simulador de Compra</div>
      <div className="page-sub">Veja como uma nova parcela impacta seu orçamento mês a mês antes de comprar.</div>
      <div className="panel">
        <div className="panel-title">Configure a simulação</div>
        <div className="form-row">
          <div className="field">
            <label>Renda mensal (R$)</label>
            <input type="number" step="0.01" min="0" placeholder="Auto (do mês atual)" value={renda} onChange={e => setRenda(e.target.value)} />
          </div>
          <div className="field">
            <label>Valor da parcela (R$)</label>
            <input type="number" step="0.01" min="0" value={parcela} onChange={e => setParcela(e.target.value)} />
          </div>
          <div className="field">
            <label>Quantidade de vezes</label>
            <input type="number" min="1" max="120" value={parcelas} onChange={e => setParcelas(e.target.value)} />
          </div>
          <div className="field">
            <label>Mês da 1ª parcela</label>
            <input type="month" value={mes} onChange={e => setMes(e.target.value)} />
          </div>
        </div>
        {income > 0 && !renda && (
          <div className="hint">💡 Usando sua renda de {ymLabel(ymNow())}: <b>{brl(income)}</b>. Preencha o campo acima para usar um valor diferente.</div>
        )}
      </div>
      {content}
    </div>
  );
}

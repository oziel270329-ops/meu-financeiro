import { useApp } from '../context/AppContext';
import {
  brl, installmentValue, purchaseAmountForMonth, ymAdd, ymDiff, ymLabel, ymNow,
} from '../lib/finance';

export default function Parcelamentos() {
  const { cards, purchases } = useApp();
  const now = ymNow();
  const cardMap = {};
  cards.data.forEach(c => { cardMap[c.id] = c.name; });

  const ativos = purchases.data.filter(p => {
    if (p.recurring) return false;
    if ((p.installments || 1) < 2) return false;
    const last = ymAdd(p.firstMonth, p.installments - 1);
    return last >= now;
  }).sort((a, b) => {
    const remA = ymDiff(ymAdd(a.firstMonth, a.installments - 1), now);
    const remB = ymDiff(ymAdd(b.firstMonth, b.installments - 1), now);
    return remA - remB;
  });

  const quitados = purchases.data.filter(p => {
    if (p.recurring) return false;
    if ((p.installments || 1) < 2) return false;
    const last = ymAdd(p.firstMonth, p.installments - 1);
    return last < now;
  }).sort((a, b) => ymAdd(b.firstMonth, b.installments - 1).localeCompare(ymAdd(a.firstMonth, a.installments - 1)));

  const totalDevedor = ativos.reduce((s, p) => {
    let rem = 0;
    for (let i = 0; i < p.installments; i++) {
      const ym = ymAdd(p.firstMonth, i);
      if (ym >= now) rem += installmentValue(p, i);
    }
    return s + rem;
  }, 0);
  const totalMesAtual = ativos.reduce((s, p) => s + purchaseAmountForMonth(p, now), 0);

  return (
    <div>
      <div className="page-title">Parcelamentos Ativos</div>
      <div className="page-sub">Todas as compras parceladas em andamento, com progresso e saldo devedor.</div>

      <div className="stat-grid">
        <div className="stat">
          <div className="stat-label">Parcelamentos ativos</div>
          <div className="stat-value amber mono">{ativos.length}</div>
          <div className="stat-note">{quitados.length} quitado(s)</div>
        </div>
        <div className="stat">
          <div className="stat-label">Total ainda a pagar</div>
          <div className="stat-value red mono">{brl(totalDevedor)}</div>
          <div className="stat-note">saldo devedor total</div>
        </div>
        <div className="stat">
          <div className="stat-label">Impacto este mês</div>
          <div className="stat-value blue mono">{brl(totalMesAtual)}</div>
          <div className="stat-note">nas faturas de {ymLabel(now)}</div>
        </div>
      </div>

      {ativos.length ? (
        <div className="panel">
          <div className="panel-title">Compras em andamento</div>
          <table>
            <thead><tr><th>Descrição</th><th>Total</th><th>Parcela</th><th>Progresso</th><th>Situação</th><th>Termina</th><th>Falta pagar</th></tr></thead>
            <tbody>
              {ativos.map(p => {
                const idx = ymDiff(now, p.firstMonth);
                const pagas = Math.max(0, Math.min(idx + 1, p.installments));
                const restantes = p.installments - pagas;
                const last = ymAdd(p.firstMonth, p.installments - 1);
                let devedor = 0;
                for (let i = 0; i < p.installments; i++) {
                  const ym = ymAdd(p.firstMonth, i);
                  if (ym >= now) devedor += installmentValue(p, i);
                }
                const pct = Math.round((pagas / p.installments) * 100);
                const urgente = restantes <= 2;
                return (
                  <tr key={p.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{p.description}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-faint)' }}>{cardMap[p.cardId] || 'Cartão'} · {p.category || 'Outros'}</div>
                    </td>
                    <td className="num" data-label="Total">{brl(p.totalAmount)}</td>
                    <td className="num" data-label="Parcela" style={{ color: 'var(--amber)' }}>{brl(installmentValue(p, 0))}</td>
                    <td data-label="Progresso" className="wide">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <div style={{ background: 'var(--bg-elevated)', borderRadius: 4, height: 6, width: 80, overflow: 'hidden' }}>
                          <div style={{ height: '100%', width: `${pct}%`, background: 'var(--green)', borderRadius: 4 }} />
                        </div>
                        <span style={{ fontSize: 11, color: 'var(--text-dim)' }}>{pagas}/{p.installments}</span>
                      </div>
                    </td>
                    <td data-label="Situação"><span className={`tag ${urgente ? 'red' : 'blue'}`}>{restantes} restante{restantes !== 1 ? 's' : ''}</span></td>
                    <td data-label="Termina" style={{ color: 'var(--text-dim)', fontSize: 12 }}>{ymLabel(last)}</td>
                    <td className="num" data-label="Falta pagar" style={{ color: 'var(--red)', fontWeight: 700 }}>{brl(devedor)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : <div className="panel"><div className="empty">Nenhum parcelamento ativo no momento.</div></div>}

      {quitados.length > 0 && (
        <div className="panel">
          <div className="panel-title" style={{ color: 'var(--green)' }}>✅ Quitados ({quitados.length})</div>
          <table>
            <thead><tr><th>Descrição</th><th>Cartão</th><th>Total pago</th><th>Parcelas</th><th>Quitado em</th></tr></thead>
            <tbody>
              {quitados.map(p => (
                <tr key={p.id}>
                  <td>{p.description}</td>
                  <td style={{ color: 'var(--text-dim)', fontSize: 12 }} data-label="Cartão">{cardMap[p.cardId] || 'Cartão'}</td>
                  <td className="num" data-label="Total pago" style={{ color: 'var(--green)' }}>{brl(p.totalAmount)}</td>
                  <td data-label="Parcelas">{p.installments}x</td>
                  <td data-label="Quitado em">{ymLabel(ymAdd(p.firstMonth, p.installments - 1))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

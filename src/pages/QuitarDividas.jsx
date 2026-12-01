import { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { useConfirm } from '../components/ConfirmDialog';
import {
  CAT_FIXA_NAO_QUITAVEL, allCardsTotalForMonth, brl, fixedTotalForMonth, monthsRemainingFixed,
  monthsRemainingPurchase, purchaseAmountForMonth, remainingBalanceFixed, remainingBalancePurchase,
  totalForMonth, ymAdd, ymFull, ymLabel, ymNow,
} from '../lib/finance';

function gerarCenario(candidatos, valorNum, nome, desc, sortFn) {
  const ordenado = [...candidatos].sort(sortFn);
  let restante = valorNum;
  const ids = [];
  for (const c of ordenado) {
    if (c.saldo <= restante) { ids.push(c.id); restante -= c.saldo; }
  }
  if (!ids.length) return null;
  const selecionadas = candidatos.filter(c => ids.includes(c.id));
  return {
    nome, desc, ids,
    totalGasto: valorNum - restante,
    sobra: restante,
    liberaMes: selecionadas.reduce((s, c) => s + c.parcela, 0),
    qtd: ids.length,
  };
}

export default function QuitarDividas() {
  const { recurringDebts, cards, purchases, expenses, incomes } = useApp();
  const confirm = useConfirm();
  const [valor, setValor] = useState('');
  const [mesPagamento, setMesPagamento] = useState(ymNow());
  const [selecionados, setSelecionados] = useState({});
  const [cenarioAtivo, setCenarioAtivo] = useState(null);

  const candidatos = useMemo(() => {
    const fromPurchases = purchases.data
      .filter(p => !p.paidOffMonth && (p.recurring ? !!p.endMonth : (p.installments || 1) > 1))
      .map(p => {
        const card = cards.data.find(c => c.id === p.cardId);
        const saldo = remainingBalancePurchase(p, card, mesPagamento);
        const meses = monthsRemainingPurchase(p, mesPagamento);
        const parcela = p.recurring ? p.totalAmount : Math.round((p.totalAmount / p.installments) * 100) / 100;
        return { id: 'purchase:' + p.id, tipo: 'Cartão' + (card ? ' · ' + card.name : ''), nome: p.description, saldo, meses, parcela };
      })
      .filter(x => x.saldo > 0);

    const fromFixed = recurringDebts.data
      .filter(d => !d.paidOffMonth && d.endMonth && !CAT_FIXA_NAO_QUITAVEL.includes(d.category))
      .map(d => {
        const saldo = remainingBalanceFixed(d, mesPagamento);
        const meses = monthsRemainingFixed(d, mesPagamento);
        return { id: 'fixed:' + d.id, tipo: 'Conta fixa', nome: d.name, saldo, meses, parcela: Number(d.amount) };
      })
      .filter(x => x.saldo > 0);

    return [...fromPurchases, ...fromFixed].sort((a, b) => a.saldo - b.saldo);
  }, [purchases.data, recurringDebts.data, cards.data, mesPagamento]);

  const valorNum = parseFloat(valor) || 0;

  const cenarios = useMemo(() => {
    if (valorNum <= 0 || !candidatos.length) return [];
    const lista = [
      gerarCenario(candidatos, valorNum, 'Bola de Neve', 'Quita as de menor saldo primeiro — elimina o máximo de dívidas possível.', (a, b) => a.saldo - b.saldo),
      gerarCenario(candidatos, valorNum, 'Maior Alívio Mensal', 'Quita as de maior parcela primeiro — libera mais dinheiro no orçamento o quanto antes.', (a, b) => b.parcela - a.parcela),
      gerarCenario(candidatos, valorNum, 'Quitação Mais Rápida', 'Quita as que já estavam quase no fim — fecha logo o que falta pouco.', (a, b) => a.meses - b.meses),
      gerarCenario(candidatos, valorNum, 'Maior Prazo', 'Quita as que ainda tinham mais tempo pela frente — te livra dos compromissos mais longos.', (a, b) => b.meses - a.meses),
    ].filter(Boolean);
    // remove cenários com exatamente a mesma seleção (comum quando há poucas dívidas)
    const vistos = new Set();
    return lista.filter(c => {
      const key = [...c.ids].sort().join(',');
      if (vistos.has(key)) return false;
      vistos.add(key);
      return true;
    });
  }, [candidatos, valorNum]);

  const totalSelecionado = candidatos.filter(c => selecionados[c.id]).reduce((s, c) => s + c.saldo, 0);
  const economiaMensal = candidatos.filter(c => selecionados[c.id]).reduce((s, c) => s + c.parcela, 0);
  const sobra = valorNum - totalSelecionado;

  function usarCenario(cenario) {
    setCenarioAtivo(cenario.nome);
    setSelecionados(Object.fromEntries(cenario.ids.map(id => [id, true])));
  }
  function toggle(id) {
    setCenarioAtivo(null);
    setSelecionados(s => ({ ...s, [id]: !s[id] }));
  }

  const selectedIdsSet = new Set(Object.keys(selecionados).filter(k => selecionados[k]));

  function despesasSemQuitadas(ym) {
    let fixed = 0;
    recurringDebts.data.forEach(d => {
      if (selectedIdsSet.has('fixed:' + d.id) && ym >= mesPagamento) return;
      if (d.startMonth <= ym && (!d.endMonth || d.endMonth >= ym) && !(d.paidOffMonth && ym >= d.paidOffMonth)) {
        const o = d.overrides?.[ym];
        fixed += o && o.amount != null ? Number(o.amount) : Number(d.amount);
      }
    });
    let cardsTotal = 0;
    purchases.data.forEach(p => {
      if (selectedIdsSet.has('purchase:' + p.id) && ym >= mesPagamento) return;
      cardsTotal += purchaseAmountForMonth(p, ym);
    });
    const extras = totalForMonth(expenses.data, ym);
    return { fixed, cardsTotal, extras, total: fixed + cardsTotal + extras };
  }

  const next6 = Array.from({ length: 6 }, (_, i) => ymAdd(mesPagamento, i));

  async function confirmarQuitacao() {
    const ids = Object.keys(selecionados).filter(k => selecionados[k]);
    if (!ids.length) return;
    const ok = await confirm(`Confirmar quitação de ${ids.length} dívida(s) totalizando ${brl(totalSelecionado)}? Isso vai remover essas contas dos seus meses a partir de ${ymFull(mesPagamento)}.`);
    if (!ok) return;
    for (const id of ids) {
      const [type, realId] = id.split(':');
      if (type === 'purchase') await purchases.update(realId, { paidOffMonth: mesPagamento });
      else await recurringDebts.update(realId, { paidOffMonth: mesPagamento });
    }
    setSelecionados({});
    setCenarioAtivo(null);
    setValor('');
  }

  return (
    <div>
      <div className="page-title">Quitar Dívidas</div>
      <div className="page-sub">Diga quanto você vai ter disponível e a partir de qual mês, e veja quais dívidas dá pra quitar.</div>

      <div className="panel">
        <div className="panel-title">Quanto e a partir de quando?</div>
        <div className="form-row">
          <div className="field" style={{ maxWidth: 200 }}>
            <label>Valor disponível (R$)</label>
            <input type="number" step="0.01" min="0" value={valor} onChange={e => { setValor(e.target.value); setCenarioAtivo(null); }} />
          </div>
          <div className="field" style={{ maxWidth: 180 }}>
            <label>A partir de qual mês</label>
            <input type="month" value={mesPagamento} onChange={e => { setMesPagamento(e.target.value || ymNow()); setSelecionados({}); setCenarioAtivo(null); }} />
          </div>
        </div>
        <div className="hint">O saldo restante de cada dívida é calculado a partir de {ymFull(mesPagamento)}.</div>
      </div>

      {cenarios.length > 0 && (
        <div className="panel">
          <div className="panel-title">Cenários sugeridos</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
            {cenarios.map(cen => {
              const ativo = cenarioAtivo === cen.nome;
              return (
                <div
                  key={cen.nome}
                  onClick={() => usarCenario(cen)}
                  style={{
                    background: ativo ? 'var(--amber-dim)' : 'var(--bg-elevated)',
                    border: `1px solid ${ativo ? 'var(--amber)' : 'var(--border)'}`,
                    borderRadius: 10, padding: 14, cursor: 'pointer',
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 4 }}>{cen.nome}{ativo && ' ✓'}</div>
                  <div className="hint" style={{ marginTop: 0, marginBottom: 10, minHeight: 32 }}>{cen.desc}</div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-dim)', display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <span>Quita <b style={{ color: 'var(--text)' }}>{cen.qtd}</b> dívida(s)</span>
                    <span>Gasta <b className="mono" style={{ color: 'var(--red)' }}>{brl(cen.totalGasto)}</b></span>
                    <span>Sobra <b className="mono" style={{ color: 'var(--green)' }}>{brl(cen.sobra)}</b></span>
                    <span>Libera <b className="mono" style={{ color: 'var(--blue)' }}>{brl(cen.liberaMes)}</b>/mês</span>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="hint">Clique num cenário pra aplicar a seleção abaixo — você ainda pode ajustar manualmente marcando/desmarcando antes de confirmar.</div>
        </div>
      )}

      <div className="panel">
        <div className="panel-title">Dívidas quitáveis ({candidatos.length})</div>
        {candidatos.length ? (
          <table style={{ tableLayout: 'fixed', width: '100%' }}>
            <thead><tr>
              <th style={{ width: '32px' }}></th>
              <th style={{ width: '28%' }}>Nome</th>
              <th style={{ width: '20%' }}>Tipo</th>
              <th style={{ width: '14%', textAlign: 'right' }}>Parcela</th>
              <th style={{ width: '16%' }}>Meses restantes</th>
              <th style={{ width: '18%', textAlign: 'right' }}>Saldo restante</th>
            </tr></thead>
            <tbody>
              {candidatos.map(c => (
                <tr key={c.id} onClick={() => toggle(c.id)} style={{ cursor: 'pointer' }}>
                  <td onClick={e => e.stopPropagation()}>
                    <input type="checkbox" checked={!!selecionados[c.id]} onChange={() => toggle(c.id)} />
                  </td>
                  <td data-label="Nome">{c.nome}</td>
                  <td data-label="Tipo"><span className="tag blue">{c.tipo}</span></td>
                  <td className="num" data-label="Parcela">{brl(c.parcela)}</td>
                  <td data-label="Meses restantes">{c.meses} {c.meses === 1 ? 'mês' : 'meses'}</td>
                  <td className="num" data-label="Saldo restante" style={{ color: 'var(--red)', fontWeight: 700 }}>{brl(c.saldo)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <div className="empty">Nenhuma dívida com data de término definida pra quitar a partir de {ymLabel(mesPagamento)}. Moradia, Utilidades, Telefonia/Internet, Doações e contas indefinidas não entram aqui, já que são despesas permanentes, não dívidas a eliminar.</div>}
      </div>

      {candidatos.length > 0 && (
        <div className="panel">
          <div className="panel-title">Resumo da seleção</div>
          <div className="stat-grid">
            <div className="stat">
              <div className="stat-label">Total selecionado</div>
              <div className="stat-value red mono">{brl(totalSelecionado)}</div>
              <div className="stat-note">{Object.values(selecionados).filter(Boolean).length} dívida(s)</div>
            </div>
            <div className="stat">
              <div className="stat-label">{sobra >= 0 ? 'Sobra' : 'Falta'}</div>
              <div className={`stat-value mono ${sobra >= 0 ? 'green' : 'red'}`}>{brl(Math.abs(sobra))}</div>
              <div className="stat-note">de {brl(valorNum)} disponíveis</div>
            </div>
            <div className="stat">
              <div className="stat-label">Libera por mês</div>
              <div className="stat-value blue mono">{brl(economiaMensal)}</div>
              <div className="stat-note">a partir de {ymLabel(mesPagamento)}</div>
            </div>
          </div>
          <button
            className="btn"
            disabled={!Object.values(selecionados).some(Boolean)}
            onClick={confirmarQuitacao}
          >
            ✅ Confirmar quitação das selecionadas
          </button>
        </div>
      )}

      {Object.values(selecionados).some(Boolean) && (
        <div className="panel">
          <div className="panel-title">Como fica seu saldo real a partir de {ymLabel(mesPagamento)}</div>
          <div className="hint" style={{ marginTop: 0 }}>Entradas menos todas as despesas (fixas + cartão + extras), já sem as dívidas quitadas nessa simulação.</div>
          <table>
            <thead>
              <tr>
                <th>Mês</th>
                <th style={{ textAlign: 'right' }}>Entradas</th>
                <th style={{ textAlign: 'right' }}>Despesas antes</th>
                <th style={{ textAlign: 'right' }}>Saldo antes</th>
                <th style={{ textAlign: 'right' }}>Despesas depois</th>
                <th style={{ textAlign: 'right' }}>Saldo depois</th>
                <th style={{ textAlign: 'right' }}>Ganho real</th>
              </tr>
            </thead>
            <tbody>
              {next6.map(m => {
                const rendaMes = totalForMonth(incomes.data, m);
                const antes = fixedTotalForMonth(recurringDebts.data, m) + allCardsTotalForMonth(cards.data, purchases.data, m) + totalForMonth(expenses.data, m);
                const { total: depois } = despesasSemQuitadas(m);
                const saldoAntes = rendaMes - antes;
                const saldoReal = rendaMes - depois;
                const ganho = saldoReal - saldoAntes;
                return (
                  <tr key={m}>
                    <td>{ymLabel(m)}</td>
                    <td className="num" data-label="Entradas" style={{ color: 'var(--green)' }}>{brl(rendaMes)}</td>
                    <td className="num" data-label="Despesas antes" style={{ color: 'var(--text-faint)' }}>{brl(antes)}</td>
                    <td className="num" data-label="Saldo antes" style={{ color: saldoAntes >= 0 ? 'var(--text-dim)' : 'var(--red)' }}>{brl(saldoAntes)}</td>
                    <td className="num" data-label="Despesas depois" style={{ fontWeight: 700 }}>{brl(depois)}</td>
                    <td className="num" data-label="Saldo depois" style={{ color: saldoReal >= 0 ? 'var(--green)' : 'var(--red)', fontWeight: 700 }}>{brl(saldoReal)}</td>
                    <td className="num" data-label="Ganho real" style={{ color: 'var(--blue)', fontWeight: 700 }}>+{brl(ganho)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="hint">"Antes" é como ficaria sem quitar nada; "Depois" já considera as dívidas selecionadas nessa simulação como quitadas. "Ganho real" é quanto sobra a mais por mês graças à quitação.</div>
          <div className="hint" style={{ marginTop: 4 }}>Se você ainda não lançou as Entradas de meses futuros, elas aparecem como R$ 0,00 aqui — vale lançar (ou pelo menos uma previsão) pra essa projeção ficar realista.</div>
        </div>
      )}
    </div>
  );
}

import { useState } from 'react';
import { useApp } from '../context/AppContext';
import { useConfirm } from '../components/ConfirmDialog';
import {
  allCardsTotalForMonth, brl, fixedTotalForMonth, totalForMonth, totalOutstandingDebt,
  ymAdd, ymFull, ymLabel, ymNow,
} from '../lib/finance';

const emptyForm = { name: '', limit: '', closingDay: 20, dueDay: 27 };

const RESET_GROUPS = [
  { key: 'fixas', label: 'Despesas fixas (contas recorrentes)' },
  { key: 'cartoes', label: 'Cartões cadastrados e compras lançadas neles' },
  { key: 'gastos', label: 'Despesas variáveis do dia a dia' },
  { key: 'entradas', label: 'Entradas (salário, renda extra)' },
  { key: 'investimentos', label: 'Investimentos' },
];

export default function Config() {
  const { cards, purchases, recurringDebts, expenses, incomes, investments, who } = useApp();
  const confirm = useConfirm();
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(emptyForm);

  const [selectedReset, setSelectedReset] = useState({});
  const [resetWord, setResetWord] = useState('');
  const [resetting, setResetting] = useState(false);
  const [resetDone, setResetDone] = useState(null);

  function toggleReset(key) {
    setResetDone(null);
    setSelectedReset(s => ({ ...s, [key]: !s[key] }));
  }

  function countFor(key) {
    if (key === 'fixas') return recurringDebts.data.length;
    if (key === 'cartoes') return cards.data.length + purchases.data.length;
    if (key === 'gastos') return expenses.data.length;
    if (key === 'entradas') return incomes.data.length;
    if (key === 'investimentos') return investments.data.length;
    return 0;
  }

  function handleExport() {
    const data = {
      exportadoEm: new Date().toISOString(),
      cards: cards.data,
      purchases: purchases.data,
      recurringDebts: recurringDebts.data,
      expenses: expenses.data,
      incomes: incomes.data,
      investments: investments.data,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `meu-financeiro-export-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function handleExportRelatorio() {
    const hoje = ymNow();
    const meses = Array.from({ length: 13 }, (_, i) => ymAdd(hoje, i)); // mês atual + 12 à frente

    const ativos = investments.data.reduce((s, i) => s + Number(i.amount || 0), 0);
    const passivos = totalOutstandingDebt(recurringDebts.data, purchases.data, cards.data);
    const patrimonioLiquido = ativos - passivos;

    let txt = 'RELATÓRIO FINANCEIRO — Meu Financeiro\n';
    txt += `Gerado em: ${new Date().toLocaleString('pt-BR')}\n`;
    txt += '='.repeat(64) + '\n\n';

    txt += `BALANÇO PATRIMONIAL SIMPLIFICADO (posição em ${ymFull(hoje)})\n`;
    txt += '-'.repeat(64) + '\n';
    txt += 'ATIVOS\n';
    txt += `  Total aportado em investimentos (acumulado)....... ${brl(ativos)}\n\n`;
    txt += 'PASSIVOS\n';
    txt += `  Saldo devedor (cartões + dívidas fixas c/ término). ${brl(passivos)}\n\n`;
    txt += `PATRIMÔNIO LÍQUIDO (Ativos - Passivos)............... ${brl(patrimonioLiquido)}\n\n`;
    txt += 'Obs: este app não controla saldo em conta corrente/poupança. "Ativos" aqui é só o\n';
    txt += 'total já aportado em investimentos, e "Passivos" é o que ainda falta pagar de\n';
    txt += 'cartões e dívidas fixas com data de término definida.\n\n';
    txt += '='.repeat(64) + '\n\n';

    txt += `DRE PROJETADA — ${ymLabel(hoje)} a ${ymLabel(meses[meses.length - 1])}\n`;
    txt += '-'.repeat(64) + '\n';

    let acumulado = 0;
    meses.forEach(m => {
      const receitas = totalForMonth(incomes.data, m);
      const fixas = fixedTotalForMonth(recurringDebts.data, m);
      const cartoes = allCardsTotalForMonth(cards.data, purchases.data, m);
      const variaveis = totalForMonth(expenses.data, m);
      const aportes = totalForMonth(investments.data, m);
      const resultado = receitas - fixas - cartoes - variaveis - aportes;
      acumulado += resultado;

      txt += `\n${ymFull(m)}${m === hoje ? ' (mês atual)' : ''}\n`;
      txt += `  (+) Receitas.......................... ${brl(receitas)}\n`;
      txt += `  (-) Despesas fixas.................... ${brl(fixas)}\n`;
      txt += `  (-) Faturas de cartão................. ${brl(cartoes)}\n`;
      txt += `  (-) Despesas variáveis................ ${brl(variaveis)}\n`;
      txt += `  (-) Investimentos/aportes............. ${brl(aportes)}\n`;
      txt += `  (=) RESULTADO DO MÊS.................. ${brl(resultado)}\n`;
      txt += `      Resultado acumulado no período..... ${brl(acumulado)}\n`;
    });

    txt += '\n' + '='.repeat(64) + '\n';
    txt += 'Dados brutos (cartões, compras, dívidas fixas, gastos, entradas e investimentos)\n';
    txt += 'disponíveis no botão "Exportar tudo (.json)" acima, se precisar de mais detalhe.\n';

    const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `meu-financeiro-dre-balanco-${hoje}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  const selectedKeys = RESET_GROUPS.filter(g => selectedReset[g.key]).map(g => g.key);
  const totalSelecionado = selectedKeys.reduce((s, k) => s + countFor(k), 0);
  const podeResetar = selectedKeys.length > 0 && resetWord.trim().toUpperCase() === 'APAGAR' && !resetting;

  async function handleReset() {
    if (!podeResetar) return;
    const labels = selectedKeys.map(k => RESET_GROUPS.find(g => g.key === k).label).join(', ');
    const ok = await confirm(
      `Isso vai apagar definitivamente ${totalSelecionado} lançamento(s) de: ${labels}. ` +
      `Essa ação não pode ser desfeita e some tanto para você quanto para quem mais usa o sistema. Confirma?`
    );
    if (!ok) return;
    setResetting(true);
    setResetDone(null);
    try {
      if (selectedReset.cartoes) {
        for (const p of purchases.data) await purchases.remove(p.id);
        for (const c of cards.data) await cards.remove(c.id);
      }
      if (selectedReset.fixas) {
        for (const d of recurringDebts.data) await recurringDebts.remove(d.id);
      }
      if (selectedReset.gastos) {
        for (const e of expenses.data) await expenses.remove(e.id);
      }
      if (selectedReset.entradas) {
        for (const i of incomes.data) await incomes.remove(i.id);
      }
      if (selectedReset.investimentos) {
        for (const i of investments.data) await investments.remove(i.id);
      }
      setResetDone(`Pronto! ${totalSelecionado} lançamento(s) apagado(s). Pode começar a lançar tudo de novo.`);
      setSelectedReset({});
      setResetWord('');
    } finally {
      setResetting(false);
    }
  }

  function startEdit(c) {
    setEditId(c.id);
    setForm({ name: c.name, limit: c.limit, closingDay: c.closingDay, dueDay: c.dueDay });
  }
  function cancelEdit() { setEditId(null); setForm(emptyForm); }

  async function handleSubmit(e) {
    e.preventDefault();
    const payload = { name: form.name, limit: parseFloat(form.limit), closingDay: parseInt(form.closingDay), dueDay: parseInt(form.dueDay) };
    if (editId) { await cards.update(editId, payload); cancelEdit(); }
    else { await cards.add(payload); setForm(emptyForm); }
  }
  const [limpando, setLimpando] = useState(null);
  async function handleClearCard(c) {
    const lista = purchases.data.filter(p => p.cardId === c.id);
    if (!lista.length) return;
    if (!(await confirm(`Apagar os ${lista.length} lançamento(s) do cartão "${c.name}"? O cartão continua cadastrado, só as compras são removidas. Essa ação não pode ser desfeita.`))) return;
    setLimpando(c.id);
    try { for (const p of lista) await purchases.remove(p.id); }
    finally { setLimpando(null); }
  }
  async function handleDelete(c) {
    if (await confirm(`Excluir o cartão "${c.name}" e todas as compras lançadas nele? Essa ação não pode ser desfeita.`)) {
      const toDelete = purchases.data.filter(p => p.cardId === c.id);
      for (const p of toDelete) await purchases.remove(p.id);
      await cards.remove(c.id);
    }
  }

  return (
    <div>
      <div className="page-title">Configurações</div>

      <div className="panel">
        <div className="panel-title">Logado como</div>
        <div className="hint" style={{ marginTop: 0 }}>{who}</div>
      </div>

      <div className="panel">
        <div className="panel-title">{editId ? 'Editar cartão' : 'Novo cartão de crédito'}</div>
        <form onSubmit={handleSubmit}>
          <div className="form-row">
            <div className="field" style={{ flex: 2 }}>
              <label>Nome</label>
              <input required value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
            </div>
            <div className="field">
              <label>Limite (R$)</label>
              <input type="number" step="0.01" min="0" required value={form.limit} onChange={e => setForm(f => ({ ...f, limit: e.target.value }))} />
            </div>
            <div className="field">
              <label>Fechamento</label>
              <input type="number" min="1" max="31" required value={form.closingDay} onChange={e => setForm(f => ({ ...f, closingDay: e.target.value }))} />
            </div>
            <div className="field">
              <label>Vencimento</label>
              <input type="number" min="1" max="31" required value={form.dueDay} onChange={e => setForm(f => ({ ...f, dueDay: e.target.value }))} />
            </div>
          </div>
          <div className="form-row">
            <button className="btn" type="submit">{editId ? 'Salvar' : 'Adicionar cartão'}</button>
            {editId && <button type="button" className="btn secondary" onClick={cancelEdit}>Cancelar</button>}
          </div>
          {editId && <div className="hint">Alterar o limite aqui não mexe nas compras já lançadas.</div>}
        </form>
      </div>

      <div className="panel">
        <div className="panel-title">Cartões cadastrados ({cards.data.length})</div>
        {cards.data.length ? (
          <table>
            <thead><tr><th>Nome</th><th>Limite</th><th>Fecha</th><th>Vence</th><th>Lançamentos</th><th></th></tr></thead>
            <tbody>
              {cards.data.map(c => (
                <tr key={c.id}>
                  <td>{c.name}</td>
                  <td className="num" data-label="Limite">{brl(c.limit)}</td>
                  <td data-label="Fecha">dia {c.closingDay}</td>
                  <td data-label="Vence">dia {c.dueDay}</td>
                  <td data-label="Lançamentos" style={{ whiteSpace: 'nowrap' }}>
                    {purchases.data.filter(p => p.cardId === c.id).length}
                    {' '}
                    <button className="btn secondary" style={{ padding: '4px 8px', fontSize: 12 }}
                      disabled={limpando === c.id || !purchases.data.some(p => p.cardId === c.id)}
                      onClick={() => handleClearCard(c)}>
                      {limpando === c.id ? 'Apagando...' : 'Limpar lançamentos'}
                    </button>
                  </td>
                  <td>
                    <button className="btn-icon" onClick={() => startEdit(c)}>✎</button>
                    <button className="btn-icon" onClick={() => handleDelete(c)}>✕</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <div className="empty">Nenhum cartão cadastrado.</div>}
      </div>

      <div className="panel">
        <div className="panel-title">Exportar dados</div>
        <div className="hint" style={{ marginTop: 0 }}>
          Baixa um arquivo .json com tudo que está no sistema (cartões, compras, despesas, entradas, investimentos).
          Útil pra conferir os dados ou mandar pra análise.
        </div>
        <button className="btn" style={{ marginTop: 10 }} onClick={handleExport}>⬇ Exportar tudo (.json)</button>
        <div className="hint" style={{ marginTop: 14 }}>
          Baixa um relatório em texto com Balanço Patrimonial simplificado (hoje) e DRE projetada
          mês a mês (mês atual + 12 meses à frente). Pronto pra colar ou anexar numa conversa com a IA.
        </div>
        <button className="btn secondary" style={{ marginTop: 10 }} onClick={handleExportRelatorio}>📊 Exportar Balanço + DRE (.txt)</button>
      </div>

      <div className="panel" style={{ border: '1px solid var(--red)' }}>
        <div className="panel-title" style={{ color: 'var(--red)' }}>Zona de risco — resetar dados</div>
        <div className="hint" style={{ marginTop: 0 }}>
          Use isso quando quiser apagar os lançamentos antigos e relançar tudo do zero (cartões, despesas, entradas...).
          Marque só o que quiser apagar — o que não marcar continua intacto. Vale para você e para quem mais usa o sistema.
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, margin: '14px 0' }}>
          {RESET_GROUPS.map(g => (
            <label key={g.key} style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
              <input type="checkbox" checked={!!selectedReset[g.key]} onChange={() => toggleReset(g.key)} style={{ width: 'auto', padding: 0 }} />
              <span>{g.label}</span>
              <span className="hint" style={{ margin: 0 }}>({countFor(g.key)} lançamento{countFor(g.key) === 1 ? '' : 's'})</span>
            </label>
          ))}
        </div>
        {selectedKeys.length > 0 && (
          <div className="form-row" style={{ alignItems: 'flex-end' }}>
            <div className="field">
              <label>Digite APAGAR para liberar o botão</label>
              <input value={resetWord} onChange={e => setResetWord(e.target.value)} placeholder="APAGAR" />
            </div>
            <button className="btn danger" disabled={!podeResetar} onClick={handleReset}>
              {resetting ? 'Apagando...' : `Apagar ${totalSelecionado} lançamento${totalSelecionado === 1 ? '' : 's'}`}
            </button>
          </div>
        )}
        {resetDone && <div className="hint" style={{ color: 'var(--green)' }}>{resetDone}</div>}
      </div>
    </div>
  );
}

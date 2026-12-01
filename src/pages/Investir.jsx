import { useState } from 'react';
import { useApp } from '../context/AppContext';
import { useConfirm } from '../components/ConfirmDialog';
import MonthNav from '../components/MonthNav';
import { CAT_INVEST, brl, forMonth, investGoalForMonth, totalForMonth, ymFull, ymLabel } from '../lib/finance';

const emptyForm = { description: '', category: CAT_INVEST[0], amount: '', date: '', notes: '' };

export default function Investir() {
  const { incomes, investments, settings, viewMonth, who } = useApp();
  const confirm = useConfirm();
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [pctInput, setPctInput] = useState(String(settings.data.investGoalPct || 0));

  const income = totalForMonth(incomes.data, viewMonth);
  const goalPct = settings.data.investGoalPct || 0;
  const goal = investGoalForMonth(incomes.data, goalPct, viewMonth);
  const invested = totalForMonth(investments.data, viewMonth);
  const pctOfGoal = goal > 0 ? Math.round((invested / goal) * 100) : (invested > 0 ? 100 : 0);
  const barW = Math.min(100, pctOfGoal);
  const semColor = invested >= goal && goal > 0 ? 'var(--green)' : invested >= goal * 0.5 ? 'var(--amber)' : 'var(--red)';
  const semEmoji = invested >= goal && goal > 0 ? '🟢' : invested >= goal * 0.5 ? '🟡' : '🔴';
  const falta = Math.max(0, goal - invested);
  const list = forMonth(investments.data, viewMonth).sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  function startEdit(item) {
    setEditId(item.id);
    setForm({ description: item.description, category: item.category, amount: item.amount, date: item.date || '', notes: item.notes || '' });
  }
  function cancelEdit() { setEditId(null); setForm(emptyForm); }

  async function savePct() {
    const v = parseFloat(pctInput);
    await settings.save({ investGoalPct: isNaN(v) ? 0 : Math.max(0, Math.min(100, v)) });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (editId) {
      await investments.update(editId, {
        description: form.description, category: form.category, amount: parseFloat(form.amount),
        date: form.date || null, notes: form.notes,
      });
      cancelEdit();
    } else {
      await investments.add({
        month: viewMonth, description: form.description, category: form.category,
        amount: parseFloat(form.amount), date: form.date || null, notes: form.notes, who,
      });
      setForm(emptyForm);
    }
  }
  async function handleDelete(id) {
    if (await confirm('Excluir este aporte?')) await investments.remove(id);
  }

  return (
    <div>
      <div className="page-title">Investir</div>
      <div className="page-sub">Quanto da sua renda deveria estar investido, e quanto você já separou.</div>
      <MonthNav />

      <div className="panel">
        <div className="panel-title">Meta de investimento — {ymFull(viewMonth)}</div>
        <div className="form-row" style={{ alignItems: 'flex-end', marginBottom: 14 }}>
          <div className="field" style={{ maxWidth: 140 }}>
            <label>% da renda a investir</label>
            <input type="number" min="0" max="100" step="1" value={pctInput} onChange={e => setPctInput(e.target.value)} />
          </div>
          <button className="btn secondary btn-sm" onClick={savePct}>Salvar %</button>
          <div className="hint" style={{ margin: '0 0 8px 8px' }}>Sem uma regra em mente? Um ponto de partida comum é entre 10% e 20% da renda.</div>
        </div>
        {income <= 0 ? (
          <div className="empty">Lance suas entradas do mês pra calcular a meta.</div>
        ) : (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 10 }}>
              <div style={{ fontSize: 28, fontWeight: 700, fontFamily: "'JetBrains Mono',monospace", color: semColor }}>
                {semEmoji} {pctOfGoal}%
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-dim)' }}>
                Meta: <b>{brl(goal)}</b> ({goalPct}% de {brl(income)}) · Investido: <b style={{ color: 'var(--green)' }}>{brl(invested)}</b>
                <br />
                <span style={{ color: 'var(--text-faint)', fontSize: 12 }}>
                  {falta > 0 ? <>Falta <b style={{ color: 'var(--amber)' }}>{brl(falta)}</b> pra bater a meta</> : 'Meta batida esse mês 🎉'}
                </span>
              </div>
            </div>
            <div style={{ background: 'var(--bg-elevated)', borderRadius: 6, height: 10, overflow: 'hidden' }}>
              <div style={{ height: '100%', width: `${barW}%`, background: semColor, borderRadius: 6, transition: '.5s' }} />
            </div>
          </>
        )}
      </div>

      <div className="panel">
        <div className="panel-title">{editId ? 'Editar aporte' : 'Registrar valor investido'}</div>
        <form onSubmit={handleSubmit}>
          <div className="form-row">
            <div className="field" style={{ flex: 2 }}>
              <label>Descrição</label>
              <input required placeholder="Ex: Aporte CDB" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
            </div>
            <div className="field">
              <label>Categoria</label>
              <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}>
                {CAT_INVEST.map(c => <option key={c}>{c}</option>)}
              </select>
            </div>
            <div className="field">
              <label>Valor (R$)</label>
              <input type="number" step="0.01" min="0" required value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} />
            </div>
            <div className="field">
              <label>Data</label>
              <input type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))} />
            </div>
          </div>
          <div className="form-row">
            <div className="field" style={{ flex: 2 }}>
              <label>Observação</label>
              <input placeholder="Opcional" value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
            </div>
            <button className="btn" type="submit">{editId ? 'Salvar' : 'Adicionar'}</button>
            {editId && <button type="button" className="btn secondary" onClick={cancelEdit}>Cancelar</button>}
          </div>
        </form>
        <div className="hint">Registre aqui só o valor que você separou/investiu — sem controle de rendimento por enquanto.</div>
      </div>

      <div className="panel">
        <div className="panel-title">Aportes de {ymLabel(viewMonth)} ({list.length})</div>
        {list.length ? (
          <table>
            <thead><tr><th>Descrição</th><th>Cat.</th><th>Data</th><th>Valor</th><th></th></tr></thead>
            <tbody>
              {list.map(i => (
                <tr key={i.id}>
                  <td>{i.description}{i.notes && <div className="hint" style={{ margin: 0 }}>{i.notes}</div>}</td>
                  <td data-label="Categoria">
                    <span className="tag green">{i.category}</span>{' '}
                    {i.who && <span className="tag" style={{ background: 'var(--purple-dim)', color: 'var(--purple)' }}>{i.who}</span>}
                  </td>
                  <td data-label="Data">{i.date || '—'}</td>
                  <td className="num" data-label="Valor">{brl(i.amount)}</td>
                  <td>
                    <button className="btn-icon" onClick={() => startEdit(i)}>✎</button>
                    <button className="btn-icon" onClick={() => handleDelete(i.id)}>✕</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <div className="empty">Nenhum aporte lançado neste mês.</div>}
      </div>
    </div>
  );
}

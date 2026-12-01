import { useState } from 'react';
import { useApp } from '../context/AppContext';
import { useConfirm } from '../components/ConfirmDialog';
import MonthNav from '../components/MonthNav';
import PieChart from '../components/PieChart';
import { CAT_GASTO, brl, forMonth, totalForMonth, ymAdd, ymLabel } from '../lib/finance';

const emptyForm = { description: '', category: CAT_GASTO[0], amount: '', date: '', notes: '' };

export default function Gastos() {
  const { expenses, viewMonth, who } = useApp();
  const confirm = useConfirm();
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [search, setSearch] = useState('');

  const prevList = forMonth(expenses.data, ymAdd(viewMonth, -1));
  let list = forMonth(expenses.data, viewMonth).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  if (search.trim()) {
    const q = search.toLowerCase();
    list = list.filter(e => e.description.toLowerCase().includes(q) || (e.notes || '').toLowerCase().includes(q));
  }
  const total = totalForMonth(expenses.data, viewMonth);
  const paidTotal = list.filter(e => e.paid).reduce((s, e) => s + Number(e.amount), 0);
  const pendingTotal = total - paidTotal;
  const byCat = {};
  forMonth(expenses.data, viewMonth).forEach(e => { byCat[e.category] = (byCat[e.category] || 0) + Number(e.amount); });

  function startEdit(item) {
    setEditId(item.id);
    setForm({ description: item.description, category: item.category, amount: item.amount, date: item.date || '', notes: item.notes || '' });
  }
  function cancelEdit() { setEditId(null); setForm(emptyForm); }

  async function handleSubmit(e) {
    e.preventDefault();
    if (editId) {
      await expenses.update(editId, {
        description: form.description, category: form.category, amount: parseFloat(form.amount),
        date: form.date || null, notes: form.notes,
      });
      cancelEdit();
    } else {
      await expenses.add({
        month: viewMonth, description: form.description, category: form.category,
        amount: parseFloat(form.amount), date: form.date || null, paid: false, notes: form.notes, who,
      });
      setForm(emptyForm);
    }
  }
  async function handleDelete(id) {
    if (await confirm('Excluir este gasto?')) await expenses.remove(id);
  }
  async function togglePaid(item, checked) {
    await expenses.update(item.id, { paid: checked });
  }
  async function repeatPrevMonth() {
    if (!(await confirm(`Repetir os ${prevList.length} gastos de ${ymLabel(ymAdd(viewMonth, -1))} pra ${ymLabel(viewMonth)}?`))) return;
    for (const e of prevList) {
      await expenses.add({
        month: viewMonth, description: e.description, category: e.category,
        amount: e.amount, date: null, paid: false, notes: e.notes || '', who,
      });
    }
  }

  return (
    <div>
      <div className="page-title">Gastos do Mês</div>
      <div className="page-sub">Gastos avulsos, fora das contas fixas e das faturas de cartão.</div>
      <MonthNav />

      {prevList.length > 0 && (
        <div style={{ marginBottom: 12 }}>
          <button className="btn secondary btn-sm" onClick={repeatPrevMonth}>
            ↩ Repetir gastos de {ymLabel(ymAdd(viewMonth, -1))} ({prevList.length})
          </button>
        </div>
      )}

      <div className="panel">
        <div className="panel-title">{editId ? 'Editar gasto' : 'Novo gasto'}</div>
        <form onSubmit={handleSubmit}>
          <div className="form-row">
            <div className="field" style={{ flex: 2 }}>
              <label>Descrição</label>
              <input required value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
            </div>
            <div className="field">
              <label>Categoria</label>
              <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}>
                {CAT_GASTO.map(c => <option key={c}>{c}</option>)}
              </select>
            </div>
            <div className="field">
              <label>Valor</label>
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
      </div>

      <div className="search-bar">
        <input placeholder="🔍 Buscar gasto…" value={search} onChange={e => setSearch(e.target.value)} />
      </div>

      <div className="split-2col">
        <div className="panel">
          <div className="panel-title">Lançamentos de {ymLabel(viewMonth)} ({list.length})</div>
          {list.length ? (
            <table>
              <thead><tr><th>Descrição</th><th>Categoria</th><th>Data</th><th>Valor</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {list.map(e => (
                  <tr key={e.id}>
                    <td>{e.description}{e.notes && <div className="hint" style={{ margin: 0 }}>{e.notes}</div>}</td>
                    <td data-label="Categoria">
                      <span className="tag red">{e.category}</span>{' '}
                      {e.who && <span className="tag" style={{ background: 'var(--purple-dim)', color: 'var(--purple)' }}>{e.who}</span>}
                    </td>
                    <td data-label="Data">{e.date || '—'}</td>
                    <td className="num" data-label="Valor">{brl(e.amount)}</td>
                    <td data-label="Status">
                      <label className="checkbox-row">
                        <input type="checkbox" checked={!!e.paid} onChange={ev => togglePaid(e, ev.target.checked)} />
                        <span className={`tag ${e.paid ? 'green' : 'amber'}`}>{e.paid ? 'Pago' : 'Pendente'}</span>
                      </label>
                    </td>
                    <td>
                      <button className="btn-icon" onClick={() => startEdit(e)}>✎</button>
                      <button className="btn-icon" onClick={() => handleDelete(e.id)}>✕</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <div className="empty">Nenhum gasto lançado neste mês.</div>}
        </div>
        <div className="panel">
          <div className="panel-title">Total do mês: <span className="mono" style={{ color: 'var(--red)' }}>{brl(total)}</span></div>
          <div className="hint" style={{ marginTop: 0, marginBottom: 14 }}>
            Pago: <b className="mono" style={{ color: 'var(--green)' }}>{brl(paidTotal)}</b> · Pendente: <b className="mono" style={{ color: 'var(--amber)' }}>{brl(pendingTotal)}</b>
          </div>
          {Object.keys(byCat).length ? <PieChart data={byCat} /> : <div className="empty">—</div>}
        </div>
      </div>
    </div>
  );
}

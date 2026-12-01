import { useState } from 'react';
import { useApp } from '../context/AppContext';
import { useConfirm } from '../components/ConfirmDialog';
import MonthNav from '../components/MonthNav';
import { CAT_ENTRADA, brl, forMonth, totalForMonth, ymAdd, ymLabel } from '../lib/finance';

const emptyForm = { description: '', category: CAT_ENTRADA[0], amount: '', date: '', notes: '', repeatUntil: '' };

export default function Entradas() {
  const { incomes, viewMonth, who } = useApp();
  const confirm = useConfirm();
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(emptyForm);

  const list = forMonth(incomes.data, viewMonth).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const total = totalForMonth(incomes.data, viewMonth);
  const byCat = {};
  list.forEach(i => { byCat[i.category] = (byCat[i.category] || 0) + Number(i.amount); });

  function startEdit(item) {
    setEditId(item.id);
    setForm({
      description: item.description, category: item.category, amount: item.amount,
      date: item.date || '', notes: item.notes || '', repeatUntil: '',
    });
  }
  function cancelEdit() {
    setEditId(null);
    setForm(emptyForm);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (editId) {
      await incomes.update(editId, {
        description: form.description, category: form.category,
        amount: parseFloat(form.amount), date: form.date || null, notes: form.notes,
      });
      cancelEdit();
    } else {
      const base = {
        description: form.description, category: form.category,
        amount: parseFloat(form.amount), notes: form.notes, who,
      };
      if (form.repeatUntil && form.repeatUntil >= viewMonth) {
        let m = viewMonth, first = true, guard = 0;
        while (m <= form.repeatUntil && guard < 60) {
          await incomes.add({ ...base, month: m, date: first ? (form.date || null) : null });
          first = false; m = ymAdd(m, 1); guard++;
        }
      } else {
        await incomes.add({ ...base, month: viewMonth, date: form.date || null });
      }
      setForm(emptyForm);
    }
  }

  async function handleDelete(id) {
    if (await confirm('Excluir esta entrada?')) await incomes.remove(id);
  }

  return (
    <div>
      <div className="page-title">Entradas</div>
      <div className="page-sub">Receitas do mês.</div>
      <MonthNav />

      <div className="panel">
        <div className="panel-title">{editId ? 'Editar entrada' : 'Nova entrada'}</div>
        <form onSubmit={handleSubmit}>
          <div className="form-row">
            <div className="field" style={{ flex: 2 }}>
              <label>Descrição</label>
              <input required value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
            </div>
            <div className="field">
              <label>Categoria</label>
              <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}>
                {CAT_ENTRADA.map(c => <option key={c}>{c}</option>)}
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
            {!editId && (
              <div className="field">
                <label>Repetir até</label>
                <input type="month" min={viewMonth} value={form.repeatUntil} onChange={e => setForm(f => ({ ...f, repeatUntil: e.target.value }))} />
              </div>
            )}
            <button className="btn" type="submit">{editId ? 'Salvar' : 'Adicionar'}</button>
            {editId && <button type="button" className="btn secondary" onClick={cancelEdit}>Cancelar</button>}
          </div>
          {!editId && (
            <div className="hint">Deixe "Repetir até" em branco pra lançar só em {ymLabel(viewMonth)}.</div>
          )}
        </form>
      </div>

      <div className="split-2col">
        <div className="panel">
          <div className="panel-title">Lançamentos de {ymLabel(viewMonth)} ({list.length})</div>
          {list.length ? (
            <table>
              <thead><tr><th>Descrição</th><th>Categoria</th><th>Data</th><th>Valor</th><th></th></tr></thead>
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
          ) : <div className="empty">Nenhuma entrada lançada neste mês.</div>}
        </div>
        <div className="panel">
          <div className="panel-title">Total do mês: <span className="mono" style={{ color: 'var(--green)' }}>{brl(total)}</span></div>
          {Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([c, v]) => (
            <div key={c} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', fontSize: 13, borderBottom: '1px solid var(--border)' }}>
              <span>{c}</span><span className="mono">{brl(v)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

import { useState } from 'react';
import { useApp } from '../context/AppContext';
import { useConfirm } from '../components/ConfirmDialog';
import MonthNav from '../components/MonthNav';
import {
  CAT_FIXA, brl, fixedAmountForMonth, fixedDebtsForMonth, fixedPaidForMonth, ymFull, ymLabel, ymNow,
} from '../lib/finance';

const emptyForm = { name: '', category: CAT_FIXA[0], amount: '', dueDay: 10, startMonth: ymNow(), endMonth: '' };

export default function Fixas() {
  const { recurringDebts, viewMonth } = useApp();
  const confirm = useConfirm();
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [adjustId, setAdjustId] = useState(null);
  const [adjustAmount, setAdjustAmount] = useState('');

  const activeIds = new Set(fixedDebtsForMonth(recurringDebts.data, viewMonth).map(d => d.id));
  const sorted = [...recurringDebts.data].sort((a, b) => a.name.localeCompare(b.name));

  function startEdit(d) {
    setEditId(d.id);
    setForm({
      name: d.name, category: d.category, amount: d.amount, dueDay: d.dueDay,
      startMonth: d.startMonth, endMonth: d.endMonth || '',
    });
  }
  function cancelEdit() { setEditId(null); setForm(emptyForm); }

  async function handleSubmit(e) {
    e.preventDefault();
    const payload = {
      name: form.name, category: form.category, amount: parseFloat(form.amount),
      dueDay: parseInt(form.dueDay), startMonth: form.startMonth, endMonth: form.endMonth || null,
    };
    if (editId) { await recurringDebts.update(editId, payload); cancelEdit(); }
    else { await recurringDebts.add(payload); setForm(emptyForm); }
  }

  async function handleDelete(id) {
    if (await confirm('Excluir esta conta fixa?')) await recurringDebts.remove(id);
  }

  function startAdjust(d) {
    setAdjustId(d.id);
    setAdjustAmount(String(fixedAmountForMonth(d, viewMonth)));
  }
  async function saveAdjust() {
    const d = recurringDebts.data.find(x => x.id === adjustId);
    if (!d) return;
    const overrides = { ...(d.overrides || {}) };
    overrides[viewMonth] = { ...(overrides[viewMonth] || {}), amount: parseFloat(adjustAmount) };
    await recurringDebts.update(adjustId, { overrides });
    setAdjustId(null);
  }
  async function resetAdjust(d) {
    const overrides = { ...(d.overrides || {}) };
    if (overrides[viewMonth]) delete overrides[viewMonth].amount;
    await recurringDebts.update(d.id, { overrides });
    setAdjustId(null);
  }
  async function togglePaid(d, checked) {
    const overrides = { ...(d.overrides || {}) };
    overrides[viewMonth] = { ...(overrides[viewMonth] || {}), paid: checked };
    await recurringDebts.update(d.id, { overrides });
  }

  const editing = editId ? recurringDebts.data.find(d => d.id === editId) : null;
  const adjustingDebt = adjustId ? recurringDebts.data.find(d => d.id === adjustId) : null;

  return (
    <div>
      <div className="page-title">Contas Fixas</div>
      <div className="page-sub">Despesas recorrentes — usadas na projeção com o valor médio, ajustável mês a mês quando a conta chegar.</div>
      <MonthNav />

      <div className="panel">
        <div className="panel-title">{editing ? 'Editar conta' : 'Adicionar conta fixa'}</div>
        <form onSubmit={handleSubmit}>
          <div className="form-row">
            <div className="field" style={{ flex: 2 }}>
              <label>Nome</label>
              <input required value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
            </div>
            <div className="field">
              <label>Categoria</label>
              <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}>
                {CAT_FIXA.map(c => <option key={c}>{c}</option>)}
              </select>
            </div>
            <div className="field">
              <label>Valor médio (R$)</label>
              <input type="number" step="0.01" min="0" required value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} />
            </div>
            <div className="field">
              <label>Dia vencimento</label>
              <input type="number" min="1" max="31" required value={form.dueDay} onChange={e => setForm(f => ({ ...f, dueDay: e.target.value }))} />
            </div>
          </div>
          <div className="form-row">
            <div className="field">
              <label>Início</label>
              <input type="month" required value={form.startMonth} onChange={e => setForm(f => ({ ...f, startMonth: e.target.value }))} />
            </div>
            <div className="field">
              <label>Fim (opcional)</label>
              <input type="month" value={form.endMonth} onChange={e => setForm(f => ({ ...f, endMonth: e.target.value }))} />
            </div>
            <button className="btn" type="submit">{editing ? 'Salvar' : 'Adicionar'}</button>
            {editing && <button type="button" className="btn secondary" onClick={cancelEdit}>Cancelar</button>}
          </div>
          <div className="hint">Contas de valor variável (ex: luz): cadastre a média aqui, e ajuste o valor real mês a mês na tabela abaixo.</div>
        </form>
      </div>

      {adjustingDebt && (
        <div className="panel">
          <div className="panel-title">Ajustar valor de "{adjustingDebt.name}" em {ymFull(viewMonth)}</div>
          <div className="form-row">
            <div className="field">
              <label>Valor real deste mês (R$)</label>
              <input type="number" step="0.01" min="0" value={adjustAmount} onChange={e => setAdjustAmount(e.target.value)} />
            </div>
            <button className="btn" onClick={saveAdjust}>Salvar</button>
            <button className="btn secondary" onClick={() => setAdjustId(null)}>Cancelar</button>
            {adjustingDebt.overrides?.[viewMonth]?.amount != null && (
              <button className="btn danger" onClick={() => resetAdjust(adjustingDebt)}>Voltar pra média</button>
            )}
          </div>
        </div>
      )}

      <div className="panel">
        <div className="panel-title">Contas cadastradas ({recurringDebts.data.length})</div>
        {recurringDebts.data.length ? (
          <table>
            <thead>
              <tr><th>Nome</th><th>Categoria</th><th>Valor médio</th><th>Valor em {ymLabel(viewMonth)}</th><th>Vence</th><th>Status</th><th></th></tr>
            </thead>
            <tbody>
              {sorted.map(d => {
                const active = activeIds.has(d.id);
                const amt = fixedAmountForMonth(d, viewMonth);
                const paid = fixedPaidForMonth(d, viewMonth);
                const overridden = d.overrides?.[viewMonth]?.amount != null;
                return (
                  <tr key={d.id}>
                    <td>{d.name}</td>
                    <td data-label="Categoria"><span className="tag blue">{d.category}</span></td>
                    <td className="num" data-label="Valor médio">{brl(d.amount)}</td>
                    <td className="num" data-label={`Valor em ${ymLabel(viewMonth)}`}>
                      {active ? brl(amt) : <span style={{ color: 'var(--text-faint)' }}>—</span>}
                      {overridden && <span className="tag amber" style={{ marginLeft: 4 }}>ajustado</span>}
                    </td>
                    <td data-label="Vence">dia {d.dueDay}</td>
                    <td data-label="Status">
                      {active ? (
                        <label className="checkbox-row">
                          <input type="checkbox" checked={paid} onChange={e => togglePaid(d, e.target.checked)} />
                          {paid ? 'Pago' : 'Pendente'}
                        </label>
                      ) : <span style={{ color: 'var(--text-faint)' }}>—</span>}
                    </td>
                    <td>
                      {active && <button className="btn-icon" title="Ajustar valor deste mês" onClick={() => startAdjust(d)}>R$</button>}
                      <button className="btn-icon" onClick={() => startEdit(d)}>✎</button>
                      <button className="btn-icon" onClick={() => handleDelete(d.id)}>✕</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : <div className="empty">Nenhuma conta fixa cadastrada ainda.</div>}
      </div>
    </div>
  );
}

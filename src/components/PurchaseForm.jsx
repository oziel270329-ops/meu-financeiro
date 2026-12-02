import { useState } from 'react';
import { CAT_GASTO, ymNow } from '../lib/finance';

export default function PurchaseForm({ purchase, onSubmit, onCancel, inline, who }) {
  const ed = purchase || null;
  const [kind, setKind] = useState(ed?.recurring ? 'recorrente' : 'parcelado');
  const [description, setDescription] = useState(ed?.description || '');
  const [category, setCategory] = useState(ed?.category || CAT_GASTO[0]);
  const [installments, setInstallments] = useState(ed && !ed.recurring ? ed.installments : 1);
  // "amount" representa: valor da parcela (parcelado) OU valor mensal (recorrente) — nunca o total
  const [amount, setAmount] = useState(() => {
    if (!ed) return '';
    if (ed.recurring) return ed.totalAmount;
    return Math.round((ed.totalAmount / ed.installments) * 100) / 100;
  });
  const [endMonth, setEndMonth] = useState(ed?.endMonth || '');
  const [firstMonth, setFirstMonth] = useState(ed?.firstMonth || ymNow());
  const [notes, setNotes] = useState(ed?.notes || '');

  const isRec = kind === 'recorrente';
  const nParcelas = parseInt(installments) || 1;
  const parcelaVal = parseFloat(amount) || 0;
  const totalCalculado = Math.round(parcelaVal * nParcelas * 100) / 100;

  function handleSubmit(e) {
    e.preventDefault();
    const recurring = isRec;
    onSubmit({
      description, category, recurring,
      totalAmount: recurring ? parcelaVal : totalCalculado,
      installments: recurring ? 1 : nParcelas,
      endMonth: recurring ? (endMonth || null) : null,
      firstMonth, notes,
      who: ed?.who || who,
    });
  }

  return (
    <div style={inline ? {} : { marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
      <form onSubmit={handleSubmit}>
        <div className="form-row">
          <div className="field" style={{ flex: 2 }}>
            <label>Descrição</label>
            <input required value={description} onChange={e => setDescription(e.target.value)} />
          </div>
          <div className="field">
            <label>Categoria</label>
            <select value={category} onChange={e => setCategory(e.target.value)}>
              {CAT_GASTO.map(c => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div className="field">
            <label>Tipo</label>
            <select value={kind} onChange={e => setKind(e.target.value)}>
              <option value="parcelado">Parcelado / à vista</option>
              <option value="recorrente">Recorrente (assinatura/mensalidade)</option>
            </select>
          </div>
        </div>
        <div className="form-row">
          <div className="field">
            <label>Valor da parcela (R$)</label>
            <input type="number" step="0.01" min="0" required value={amount} onChange={e => setAmount(e.target.value)} />
          </div>
          {!isRec && (
            <div className="field">
              <label>Quantidade de vezes</label>
              <input type="number" min="1" max="60" value={installments} onChange={e => setInstallments(e.target.value)} />
            </div>
          )}
          {isRec && (
            <div className="field">
              <label>Até quando (opcional)</label>
              <input type="month" value={endMonth} onChange={e => setEndMonth(e.target.value)} />
            </div>
          )}
          <div className="field">
            <label>Mês inicial</label>
            <input type="month" required value={firstMonth} onChange={e => setFirstMonth(e.target.value)} />
          </div>
        </div>
        {!isRec && parcelaVal > 0 && (
          <div className="hint" style={{ marginTop: 0, marginBottom: 10 }}>
            Total: <b style={{ color: 'var(--text)' }}>{totalCalculado.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</b> em {nParcelas}x de {parcelaVal.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
          </div>
        )}
        <div className="form-row">
          <div className="field" style={{ flex: 2 }}>
            <label>Observação</label>
            <input placeholder="Opcional" value={notes} onChange={e => setNotes(e.target.value)} />
          </div>
          <button className="btn" type="submit">{ed ? 'Salvar' : 'Lançar'}</button>
          <button type="button" className="btn secondary" onClick={onCancel}>Cancelar</button>
        </div>
        <div className="hint">Recorrente: cobra o mesmo valor todo mês, sem número fixo de parcelas — ideal para assinaturas. Deixe "Até quando" em branco se não tiver data de término definida.</div>
      </form>
    </div>
  );
}

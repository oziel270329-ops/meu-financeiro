import { Fragment, useState } from 'react';
import { useApp } from '../context/AppContext';
import { useConfirm } from '../components/ConfirmDialog';
import MonthNav from '../components/MonthNav';
import PurchaseForm from '../components/PurchaseForm';
import ImportarFaturaPDF from '../components/ImportarFaturaPDF';
import {
  brl, cardInvoiceForMonth, installmentValue, isInvoicePaid, remainingBalancePurchase,
  ymDiff, ymLabel,
} from '../lib/finance';

export default function Cartoes() {
  const { cards, purchases, viewMonth, who, setTab } = useApp();
  const confirm = useConfirm();
  const [addPurchaseFor, setAddPurchaseFor] = useState(null);
  const [editPurchaseId, setEditPurchaseId] = useState(null);
  const [expanded, setExpanded] = useState({});
  const [saldoInicialFor, setSaldoInicialFor] = useState(null);
  const [saldoForm, setSaldoForm] = useState({ parcela: '', vezes: '' });
  const [importFor, setImportFor] = useState(null);
  const [sortBy, setSortBy] = useState({});

  function toggleExpanded(cardId) {
    setExpanded(e => ({ ...e, [cardId]: !e[cardId] }));
  }

  function toggleSort(cardId, field) {
    setSortBy(s => {
      const cur = s[cardId];
      const dir = cur && cur.field === field && cur.dir === 'asc' ? 'desc' : 'asc';
      return { ...s, [cardId]: { field, dir } };
    });
  }

  function parcelaValue(p) {
    return p.recurring
      ? p.totalAmount
      : installmentValue(p, Math.max(0, Math.min(ymDiff(viewMonth, p.firstMonth), (p.installments || 1) - 1)));
  }

  function sortArrow(cardId, field) {
    const conf = sortBy[cardId];
    if (!conf || conf.field !== field) return null;
    return <span className="sort-arrow">{conf.dir === 'asc' ? '▲' : '▼'}</span>;
  }

  async function submitPurchase(cardId, data) {
    if (!editPurchaseId) {
      // Checagem de possível duplicidade: mesmo cartão, e pelo menos 2 de 3
      // características batendo (descrição, valor total, quantidade de parcelas).
      const doMesmoCartao = purchases.data.filter(p => p.cardId === cardId);
      const parecida = doMesmoCartao.find(p => {
        let score = 0;
        if (p.description.trim().toLowerCase() === data.description.trim().toLowerCase()) score++;
        if (Math.abs(Number(p.totalAmount) - Number(data.totalAmount)) < 0.01) score++;
        if (Number(p.installments) === Number(data.installments)) score++;
        return score >= 2;
      });
      if (parecida) {
        const parcelaParecida = Math.round((parecida.totalAmount / parecida.installments) * 100) / 100;
        const ok = await confirm(
          `Já existe uma compra parecida nesse cartão: "${parecida.description}" — ${parecida.installments}x de ${brl(parcelaParecida)} (total ${brl(parecida.totalAmount)}), lançada com 1ª parcela em ${ymLabel(parecida.firstMonth)}. Pode ser a mesma compra lançada duas vezes. Quer lançar mesmo assim?`
        );
        if (!ok) return;
      }
    }

    if (editPurchaseId) {
      await purchases.update(editPurchaseId, data);
      setEditPurchaseId(null);
    } else {
      await purchases.add({ ...data, cardId, createdAt: Date.now() });
      setAddPurchaseFor(null);
    }
  }
  async function deletePurchase(id) {
    if (await confirm('Excluir esta compra?')) await purchases.remove(id);
  }
  async function toggleInvoicePaid(card, checked) {
    const paidMonths = { ...(card.paidMonths || {}), [viewMonth]: checked };
    await cards.update(card.id, { paidMonths });
  }

  async function submitSaldoInicial(cardId) {
    const parcela = parseFloat(saldoForm.parcela) || 0;
    const vezes = parseInt(saldoForm.vezes) || 0;
    if (!parcela || !vezes) return;
    await purchases.add({
      cardId,
      description: 'Saldo da fatura fechada (lançamento inicial)',
      category: 'Outros',
      totalAmount: Math.round(parcela * vezes * 100) / 100,
      installments: vezes,
      firstMonth: viewMonth,
      recurring: false,
      endMonth: null,
      notes: 'Lançado de uma vez no reset do sistema, sem detalhar as compras originais',
      who,
      createdAt: Date.now(),
    });
    setSaldoInicialFor(null);
    setSaldoForm({ parcela: '', vezes: '' });
  }

  return (
    <div>
      <div className="page-title">Cartões de Crédito</div>
      <MonthNav />
      <div className="hint" style={{ marginBottom: 16 }}>
        Cartões são cadastrados e editados (nome, limite, fechamento, vencimento) em{' '}
        <b style={{ color: 'var(--amber)', cursor: 'pointer' }} onClick={() => setTab('config')}>⚙ Configurações</b>.
      </div>

      {!cards.data.length && (
        <div className="panel"><div className="empty">Nenhum cartão cadastrado ainda — vá em Configurações para adicionar.</div></div>
      )}

      {cards.data.map(c => {
        const fatura = cardInvoiceForMonth(purchases.data, c.id, viewMonth);
        const paid = isInvoicePaid(c, viewMonth);
        const usedLimit = purchases.data.filter(p => p.cardId === c.id).reduce((s, p) => s + (remainingBalancePurchase(p, c) || 0), 0);
        const sortConf = sortBy[c.id];
        const list = purchases.data.filter(p => p.cardId === c.id).sort((a, b) => {
          if (!sortConf) return (b.createdAt || 0) - (a.createdAt || 0);
          const mul = sortConf.dir === 'asc' ? 1 : -1;
          switch (sortConf.field) {
            case 'description':
              return mul * (a.description || '').localeCompare(b.description || '', 'pt-BR');
            case 'category':
              return mul * (a.category || 'Outros').localeCompare(b.category || 'Outros', 'pt-BR');
            case 'parcela':
              return mul * (parcelaValue(a) - parcelaValue(b));
            case 'firstMonth':
              return mul * (a.firstMonth || '').localeCompare(b.firstMonth || '');
            default:
              return 0;
          }
        });
        const isOpen = !!expanded[c.id];

        return (
          <div className="panel" key={c.id}>
            <div
              className="section-flex"
              style={{ cursor: 'pointer', marginBottom: isOpen ? 14 : 0 }}
              onClick={() => toggleExpanded(c.id)}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ color: 'var(--text-faint)', fontSize: 12, transition: '.15s', display: 'inline-block', transform: isOpen ? 'rotate(90deg)' : 'none' }}>▶</span>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>{c.name}</div>
                  {isOpen && <div className="hint">Fecha dia {c.closingDay} · Vence dia {c.dueDay} · Limite {brl(c.limit)}</div>}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div className="stat-label">Fatura {ymLabel(viewMonth)}</div>
                <div className="stat-value amber mono">{brl(fatura)}</div>
              </div>
            </div>

            {isOpen && (
              <>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 10 }}>
              <div className="hint" style={{ margin: 0 }}>
                Saldo devedor: <b className="mono" style={{ color: 'var(--red)' }}>{brl(usedLimit)}</b> de {brl(c.limit)}
                {paid && <span className="tag green" style={{ marginLeft: 8 }}>já não conta fatura de {ymLabel(viewMonth)}</span>}
              </div>
              <label className="checkbox-row" onClick={e => e.stopPropagation()}>
                <input type="checkbox" checked={paid} onChange={e => toggleInvoicePaid(c, e.target.checked)} />
                <span className={`tag ${paid ? 'green' : 'amber'}`}>Fatura de {ymLabel(viewMonth)}: {paid ? 'Paga' : 'Pendente'}</span>
              </label>
            </div>

            {!list.length ? (
              <div className="empty">Nenhuma compra.</div>
            ) : (
              <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th className="sortable" onClick={() => toggleSort(c.id, 'description')}>Descrição{sortArrow(c.id, 'description')}</th>
                    <th className="sortable" onClick={() => toggleSort(c.id, 'category')}>Categoria{sortArrow(c.id, 'category')}</th>
                    <th>Tipo</th>
                    <th className="sortable" style={{ textAlign: 'right' }} onClick={() => toggleSort(c.id, 'parcela')}>Parcela{sortArrow(c.id, 'parcela')}</th>
                    <th className="sortable" onClick={() => toggleSort(c.id, 'firstMonth')}>1ª Parcela{sortArrow(c.id, 'firstMonth')}</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map(p => {
                    let statusTxt, statusTag, tipoCell;
                    if (p.recurring) {
                      const ended = p.endMonth && viewMonth > p.endMonth;
                      const future = viewMonth < p.firstMonth;
                      statusTxt = future ? 'futura' : ended ? 'encerrada' : 'recorrente';
                      statusTag = future ? 'blue' : ended ? 'green' : 'purple';
                      tipoCell = (
                        <>
                          <span className="tag purple">Recorrente</span>
                          <div className="hint" style={{ margin: 0 }}>{p.endMonth ? 'até ' + ymLabel(p.endMonth) : 'sem data fim'}</div>
                        </>
                      );
                    } else {
                      const idx = ymDiff(viewMonth, p.firstMonth);
                      statusTxt = idx < 0 ? 'futura' : idx >= p.installments ? 'quitada' : `${idx + 1}/${p.installments}`;
                      statusTag = idx < 0 ? 'blue' : idx >= p.installments ? 'green' : 'amber';
                      tipoCell = <span className={`tag ${p.installments > 1 ? 'amber' : 'blue'}`}>{p.installments > 1 ? p.installments + 'x' : 'à vista'}</span>;
                    }
                    const parcela = parcelaValue(p);

                    return (
                      <Fragment key={p.id}>
                        <tr>
                          <td>
                            {p.description}
                            {p.notes && <div className="hint" style={{ margin: 0 }}>{p.notes}</div>}
                            {p.who && <div className="hint" style={{ margin: 0 }}><span className="tag" style={{ background: 'var(--purple-dim)', color: 'var(--purple)' }}>{p.who}</span></div>}
                          </td>
                          <td data-label="Categoria"><span className="tag purple">{p.category || 'Outros'}</span></td>
                          <td data-label="Tipo">{tipoCell}</td>
                          <td className="num" data-label="Parcela" style={{ color: 'var(--amber)', fontWeight: 700 }}>
                            {brl(parcela)}{p.recurring && <div className="hint" style={{ margin: 0 }}>/mês</div>}
                          </td>
                          <td data-label="1ª Parcela" style={{ whiteSpace: 'nowrap' }}>{ymLabel(p.firstMonth)}</td>
                          <td data-label="Status"><span className={`tag ${statusTag}`}>{statusTxt}</span></td>
                          <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                            <button className="btn-icon" title="Editar" onClick={() => { setEditPurchaseId(editPurchaseId === p.id ? null : p.id); setAddPurchaseFor(null); }}>✎</button>
                            <button className="btn-icon" title="Excluir" onClick={() => deletePurchase(p.id)}>✕</button>
                          </td>
                        </tr>
                        {editPurchaseId === p.id && (
                          <tr className="tr-form-row">
                            <td className="form-cell" colSpan={7} style={{ background: 'var(--bg-elevated)', padding: 14, borderRadius: 8, whiteSpace: 'normal' }}>
                              <PurchaseForm
                                purchase={p}
                                inline
                                who={who}
                                onSubmit={data => submitPurchase(c.id, data)}
                                onCancel={() => setEditPurchaseId(null)}
                              />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
              </div>
            )}

            <div style={{ marginTop: 12, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn secondary btn-sm" onClick={() => { setAddPurchaseFor(addPurchaseFor === c.id ? null : c.id); setEditPurchaseId(null); setSaldoInicialFor(null); }}>
                + Nova compra
              </button>
              <button className="btn secondary btn-sm" onClick={() => { setSaldoInicialFor(saldoInicialFor === c.id ? null : c.id); setAddPurchaseFor(null); setEditPurchaseId(null); setImportFor(null); }}>
                ⚡ Saldo inicial (sem detalhar compras)
              </button>
              <button className="btn secondary btn-sm" onClick={() => { setImportFor(importFor === c.id ? null : c.id); setAddPurchaseFor(null); setEditPurchaseId(null); setSaldoInicialFor(null); }}>
                📄 Importar fatura (PDF)
              </button>
            </div>
            {importFor === c.id && (
              <ImportarFaturaPDF
                cardId={c.id}
                viewMonth={viewMonth}
                existingPurchases={purchases.data.filter(p => p.cardId === c.id)}
                who={who}
                onImport={data => purchases.add({ ...data, cardId: c.id })}
                onRemove={id => purchases.remove(id)}
                onCancel={() => setImportFor(null)}
              />
            )}
            {addPurchaseFor === c.id && (
              <PurchaseForm who={who} onSubmit={data => submitPurchase(c.id, data)} onCancel={() => setAddPurchaseFor(null)} />
            )}
            {saldoInicialFor === c.id && (
              <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
                <div className="hint" style={{ marginTop: 0 }}>
                  Para migrar a fatura que já fechou sem digitar cada compra: informe só o valor da parcela que você paga por mês
                  nesse cartão hoje e quantos meses ainda faltam. Isso cria um único lançamento equivalente, já valendo a partir de {ymLabel(viewMonth)}.
                </div>
                <div className="form-row">
                  <div className="field">
                    <label>Valor da parcela (R$)</label>
                    <input type="number" step="0.01" min="0" value={saldoForm.parcela} onChange={e => setSaldoForm(f => ({ ...f, parcela: e.target.value }))} />
                  </div>
                  <div className="field">
                    <label>Quantos meses faltam</label>
                    <input type="number" min="1" max="60" value={saldoForm.vezes} onChange={e => setSaldoForm(f => ({ ...f, vezes: e.target.value }))} />
                  </div>
                  <button className="btn" onClick={() => submitSaldoInicial(c.id)}>Lançar saldo</button>
                  <button type="button" className="btn secondary" onClick={() => setSaldoInicialFor(null)}>Cancelar</button>
                </div>
                {parseFloat(saldoForm.parcela) > 0 && parseInt(saldoForm.vezes) > 0 && (
                  <div className="hint">
                    Total: <b style={{ color: 'var(--text)' }}>{brl(Math.round(parseFloat(saldoForm.parcela) * parseInt(saldoForm.vezes) * 100) / 100)}</b> em {parseInt(saldoForm.vezes)}x de {brl(parseFloat(saldoForm.parcela))}, a partir de {ymLabel(viewMonth)}.
                  </div>
                )}
              </div>
            )}
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}

import { useRef, useState } from 'react';
import { CAT_GASTO, brl, ymAdd, ymLabel } from '../lib/finance';

/**
 * Importa os lançamentos de uma fatura em PDF para um cartão.
 * Fluxo: escolher PDF -> extrair texto -> detectar linhas de compra ->
 * revisar/editar numa tabela -> importar só o que estiver marcado.
 */
export default function ImportarFaturaPDF({ cardId, viewMonth, existingPurchases, who, onImport, onCancel }) {
  const fileRef = useRef(null);
  const [status, setStatus] = useState('idle'); // idle | lendo | revisao | importando | erro
  const [erro, setErro] = useState('');
  const [itens, setItens] = useState([]);

  function possivelDuplicata(desc, valor) {
    const d = desc.trim().toLowerCase();
    return existingPurchases.some(p => {
      let score = 0;
      if (p.description.trim().toLowerCase() === d) score++;
      const parcelaExistente = p.recurring ? p.totalAmount : Math.round((p.totalAmount / p.installments) * 100) / 100;
      if (Math.abs(parcelaExistente - valor) < 0.01) score++;
      return score >= 2;
    });
  }

  async function handleFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatus('lendo');
    setErro('');
    try {
      const { extractLinesFromPdf, parseInvoiceLines } = await import('../lib/pdfInvoiceParser');
      const lines = await extractLinesFromPdf(file);
      const parsed = parseInvoiceLines(lines);
      if (!parsed.length) {
        setErro('Não encontrei nenhuma linha de compra reconhecível nesse PDF. Pode ser um formato diferente do esperado — confira se o PDF tem texto selecionável (não escaneado/foto) e tente de novo, ou lance manualmente.');
        setStatus('erro');
        return;
      }
      setItens(parsed.map(c => ({
        ...c,
        category: CAT_GASTO[CAT_GASTO.length - 1],
        parcelado: c.parcelaTotal != null,
        include: !possivelDuplicata(c.description, c.value),
        duplicata: possivelDuplicata(c.description, c.value),
      })));
      setStatus('revisao');
    } catch (err) {
      console.error(err);
      setErro('Não consegui ler esse PDF. Confira se o arquivo não está protegido por senha e tente de novo.');
      setStatus('erro');
    }
  }

  function updateItem(key, patch) {
    setItens(list => list.map(it => (it.key === key ? { ...it, ...patch } : it)));
  }

  function toggleAll(value) {
    setItens(list => list.map(it => ({ ...it, include: value })));
  }

  async function handleImportar() {
    const selecionados = itens.filter(it => it.include);
    if (!selecionados.length) return;
    setStatus('importando');
    for (const it of selecionados) {
      const parcelado = it.parcelado && it.parcelaTotal >= 1;
      const installments = parcelado ? it.parcelaTotal : 1;
      const parcelaAtualIdx = parcelado ? (it.parcelaAtual || 1) : 1;
      const firstMonth = parcelado ? ymAdd(viewMonth, -(parcelaAtualIdx - 1)) : viewMonth;
      const totalAmount = parcelado ? Math.round(it.value * installments * 100) / 100 : it.value;
      await onImport({
        description: it.description,
        category: it.category,
        totalAmount,
        installments,
        firstMonth,
        recurring: false,
        endMonth: null,
        notes: 'Importado da fatura em PDF',
        who,
        createdAt: Date.now(),
      });
    }
    onCancel();
  }

  const selecionadosCount = itens.filter(it => it.include).length;

  return (
    <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
      {status === 'idle' && (
        <>
          <div className="hint" style={{ marginTop: 0 }}>
            Escolha o PDF da fatura que fechou. Funciona melhor com PDF exportado direto do banco/app
            (com texto selecionável) — foto ou PDF escaneado não dá pra ler.
          </div>
          <div className="form-row">
            <input ref={fileRef} type="file" accept="application/pdf" onChange={handleFile} />
            <button type="button" className="btn secondary" onClick={onCancel}>Cancelar</button>
          </div>
        </>
      )}

      {status === 'lendo' && <div className="hint" style={{ marginTop: 0 }}>Lendo o PDF...</div>}

      {status === 'erro' && (
        <>
          <div className="hint" style={{ marginTop: 0, color: 'var(--red)' }}>{erro}</div>
          <div className="form-row">
            <input type="file" accept="application/pdf" onChange={handleFile} />
            <button type="button" className="btn secondary" onClick={onCancel}>Cancelar</button>
          </div>
        </>
      )}

      {status === 'revisao' && (
        <>
          <div className="hint" style={{ marginTop: 0 }}>
            Encontrei {itens.length} linha(s). Confira, ajuste o que precisar e desmarque o que não for compra
            (ou duplicata). Parcelas detectadas assumem que a 1ª parcela caiu {' '}
            {itens.some(it => it.parcelado) ? 'em meses anteriores a' : 'em'} {ymLabel(viewMonth)}.
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table>
              <thead>
                <tr>
                  <th><input type="checkbox" checked={selecionadosCount === itens.length} onChange={e => toggleAll(e.target.checked)} style={{ width: 'auto', padding: 0 }} /></th>
                  <th>Data</th>
                  <th>Descrição</th>
                  <th>Categoria</th>
                  <th style={{ textAlign: 'right' }}>Valor</th>
                  <th>Parcelado</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {itens.map(it => (
                  <tr key={it.key} style={it.duplicata ? { background: 'var(--red-dim)' } : undefined}>
                    <td><input type="checkbox" checked={it.include} onChange={e => updateItem(it.key, { include: e.target.checked })} style={{ width: 'auto', padding: 0 }} /></td>
                    <td data-label="Data" style={{ whiteSpace: 'nowrap' }}>{it.dateStr}</td>
                    <td data-label="Descrição">
                      <input value={it.description} onChange={e => updateItem(it.key, { description: e.target.value })} style={{ width: '100%' }} />
                      {it.duplicata && <div className="hint" style={{ margin: 0, color: 'var(--red)' }}>parece já lançado</div>}
                    </td>
                    <td data-label="Categoria">
                      <select value={it.category} onChange={e => updateItem(it.key, { category: e.target.value })}>
                        {CAT_GASTO.map(c => <option key={c}>{c}</option>)}
                      </select>
                    </td>
                    <td className="num" data-label="Valor">
                      <input type="number" step="0.01" min="0" value={it.value} onChange={e => updateItem(it.key, { value: parseFloat(e.target.value) || 0 })} style={{ width: 90, textAlign: 'right' }} />
                    </td>
                    <td data-label="Parcelado">
                      <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <input type="checkbox" checked={it.parcelado} onChange={e => updateItem(it.key, { parcelado: e.target.checked, parcelaAtual: it.parcelaAtual || 1, parcelaTotal: it.parcelaTotal || 2 })} style={{ width: 'auto', padding: 0 }} />
                        {it.parcelado && (
                          <>
                            <input type="number" min="1" value={it.parcelaAtual || 1} onChange={e => updateItem(it.key, { parcelaAtual: parseInt(e.target.value) || 1 })} style={{ width: 48, padding: '4px 2px', textAlign: 'center' }} />
                            /
                            <input type="number" min="1" value={it.parcelaTotal || 2} onChange={e => updateItem(it.key, { parcelaTotal: parseInt(e.target.value) || 1 })} style={{ width: 48, padding: '4px 2px', textAlign: 'center' }} />
                          </>
                        )}
                      </label>
                    </td>
                    <td></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="form-row" style={{ marginTop: 10 }}>
            <button className="btn" onClick={handleImportar} disabled={!selecionadosCount}>
              Importar {selecionadosCount} lançamento{selecionadosCount === 1 ? '' : 's'}
            </button>
            <button type="button" className="btn secondary" onClick={onCancel}>Cancelar</button>
          </div>
        </>
      )}

      {status === 'importando' && <div className="hint" style={{ marginTop: 0 }}>Importando...</div>}
    </div>
  );
}

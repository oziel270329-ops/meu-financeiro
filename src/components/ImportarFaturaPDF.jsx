import { useRef, useState } from 'react';
import { useConfirm } from './ConfirmDialog';
import { CAT_GASTO, brl, purchaseAmountForMonth, ymAdd, ymLabel } from '../lib/finance';
import { anuidadeCheck, crossCheck, pareceAssinatura, pcvCheck, repetidaDeMesAnterior, sugerirCategoria } from '../lib/faturaMatch';

/**
 * Importa os lançamentos de uma fatura em PDF para um cartão.
 * Fluxo: escolher PDF -> extrair texto -> detectar linhas de compra ->
 * CRUZAR com o que já está lançado no cartão no mês da fatura ->
 * revisar e importar só o que ainda está de fora (as já lançadas vêm desmarcadas).
 */
export default function ImportarFaturaPDF({ cardId, viewMonth, existingPurchases, who, onImport, onRemove, onCancel }) {
  const fileRef = useRef(null);
  const [status, setStatus] = useState('idle'); // idle | lendo | revisao | importando | erro
  const [erro, setErro] = useState('');
  const [itens, setItens] = useState([]);
  const [faltando, setFaltando] = useState([]);
  const [invMonth, setInvMonth] = useState(viewMonth);
  const [reversos, setReversos] = useState([]);
  const [creditos, setCreditos] = useState([]);
  const [anuExcluir, setAnuExcluir] = useState([]);
  const [descontos, setDescontos] = useState(0);
  const [mesDetectado, setMesDetectado] = useState(false);
  const [mesInferido, setMesInferido] = useState(false);
  const [lidoOcr, setLidoOcr] = useState(false);
  const [totalPdf, setTotalPdf] = useState(null);
  const [msgLendo, setMsgLendo] = useState('Lendo o PDF...');
  const [pcvExcluir, setPcvExcluir] = useState([]);
  const [mostrarJa, setMostrarJa] = useState(false);
  const confirm = useConfirm();

  function cruzar(lista, mes, rev = reversos, cred = creditos) {
    const origs = lista.map(it => it.orig);
    const { results, faltandoNaFatura } = crossCheck(origs, existingPurchases, mes);
    const { convertidas, paraExcluir } = pcvCheck(origs, results, existingPurchases, rev);
    const anu = anuidadeCheck(origs, cred, existingPurchases, mes);
    setFaltando(faltandoNaFatura);
    setPcvExcluir(paraExcluir);
    setAnuExcluir(anu.paraExcluir);
    setDescontos(anu.creditosUsados);
    return lista.map((it, i) => {
      const conv = convertidas[i];
      const isenta = anu.isentas[i];
      return {
        ...it,
        status: isenta ? 'isenta' : conv ? 'convertida' : results[i].status,
        matchDesc: results[i].match ? results[i].match.description : null,
        note: isenta || conv || results[i].note || null,
        include: !isenta && !conv && results[i].status === 'nova',
        repetiu: repetidaDeMesAnterior(it.orig, existingPurchases, mes),
      };
    });
  }

  async function excluirOriginal(p) {
    if (await confirm(`Excluir "${p.description}" (${brl(p.totalAmount)})? Ela foi parcelada depois (PCV) e a versão parcelada é a que vale.`)) {
      await onRemove(p.id);
    }
  }

  async function excluirAnuidade(p) {
    if (await confirm(`Excluir "${p.description}" (${brl(p.totalAmount)})? O banco zera a anuidade com um desconto automático do mesmo valor, então ela não pesa na fatura.`)) {
      await onRemove(p.id);
    }
  }

  async function handleFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatus('lendo');
    setErro('');
    try {
      const { extractLinesFromPdf, parseInvoiceLines, parseInvoiceReversals, parseInvoiceCreditos, parseTotalDeclarado, detectarMesVencimento } = await import('../lib/pdfInvoiceParser');
      setMsgLendo('Lendo o PDF...');
      const lines = await extractLinesFromPdf(file, setMsgLendo);
      setLidoOcr(!!lines.ocr);
      setTotalPdf(parseTotalDeclarado(lines));
      if (!lines.length) {
        setErro('Não consegui ler nenhum texto nesse PDF, nem por reconhecimento de imagem (OCR). Use o PDF da fatura baixado no app ou Internet Banking do banco (aquele em que dá pra selecionar o texto) ou lance manualmente.');
        setStatus('erro');
        return;
      }
      const parsed = parseInvoiceLines(lines);
      const rev = parseInvoiceReversals(lines);
      const cred = parseInvoiceCreditos(lines);
      const detectado = detectarMesVencimento(lines);
      let mes = detectado || invMonth;
      let inferido = false;
      setReversos(rev);
      setCreditos(cred);
      if (!parsed.length) {
        setErro('Não encontrei nenhuma linha de compra reconhecível nesse PDF. Pode ser um formato diferente do esperado — confira se o PDF tem texto selecionável (não escaneado/foto) e tente de novo, ou lance manualmente.');
        setStatus('erro');
        return;
      }
      const base = parsed.map(c => ({
        ...c,
        orig: { description: c.description, value: c.value, parcelaAtual: c.parcelaAtual, parcelaTotal: c.parcelaTotal },
        category: sugerirCategoria(c.description, existingPurchases, CAT_GASTO, c.secao) || CAT_GASTO[CAT_GASTO.length - 1],
        parcelado: c.parcelaTotal != null,
        recorrente: c.parcelaTotal == null && pareceAssinatura(c.description),
      }));
      // Sem vencimento no PDF (ex.: "Próxima Fatura" da Caixa): escolhe o mês em que mais parcelas
      // já lançadas encaixam (parcela certa, sem divergência). Em empate, fica o mês atual da tela.
      if (!detectado) {
        const origs = base.map(b => b.orig);
        const pontos = m => {
          const r = crossCheck(origs, existingPurchases, m);
          // acertos limpos contam a favor; lançamento do sistema que não aparece no PDF conta contra
          return r.results.filter(x => x.status === 'ja' && !x.note).length - 2 * r.faltandoNaFatura.length;
        };
        let melhor = mes, melhorPts = pontos(mes);
        for (let k = -2; k <= 3; k++) {
          const m = ymAdd(viewMonth, k);
          const pts = pontos(m);
          if (pts > melhorPts) { melhor = m; melhorPts = pts; }
        }
        if (melhor !== mes) { mes = melhor; inferido = true; }
      }
      setMesDetectado(!!detectado);
      setMesInferido(inferido);
      setInvMonth(mes);
      setItens(cruzar(base, mes, rev, cred));
      setStatus('revisao');
    } catch (err) {
      console.error(err);
      setErro(lidoOcr ? 'Não consegui ler a imagem desse PDF. Tente o PDF da fatura baixado no app/Internet Banking ou lance manualmente.' : 'Não consegui ler esse PDF. Confira se o arquivo não está protegido por senha e tente de novo.');
      setStatus('erro');
    }
  }

  function mudarMes(novoMes) {
    if (!novoMes) return;
    setInvMonth(novoMes);
    setMesDetectado(false);
    setMesInferido(false);
    setItens(lista => cruzar(lista, novoMes));
  }

  function updateItem(key, patch) {
    setItens(list => list.map(it => (it.key === key ? { ...it, ...patch } : it)));
  }

  function toggleAll(value) {
    setItens(list => list.map(it => (mostrarJa || it.status !== 'ja' ? { ...it, include: value } : it)));
  }

  function soNovas() {
    setItens(list => list.map(it => ({ ...it, include: it.status === 'nova' })));
  }

  async function handleImportar() {
    const selecionados = itens.filter(it => it.include);
    if (!selecionados.length) return;
    setStatus('importando');
    for (const it of selecionados) {
      const parcelado = it.parcelado && it.parcelaTotal >= 1;
      const recorrente = !parcelado && it.recorrente;
      const installments = parcelado ? it.parcelaTotal : 1;
      const parcelaAtualIdx = parcelado ? (it.parcelaAtual || 1) : 1;
      const firstMonth = parcelado ? ymAdd(invMonth, -(parcelaAtualIdx - 1)) : invMonth;
      const totalAmount = parcelado ? Math.round(it.value * installments * 100) / 100 : it.value;
      await onImport({
        description: it.description,
        category: it.category,
        totalAmount,
        installments,
        firstMonth,
        recurring: recorrente,
        endMonth: null,
        notes: 'Importado da fatura em PDF',
        who,
        createdAt: Date.now(),
      });
    }
    onCancel();
  }

  const selecionadosCount = itens.filter(it => it.include).length;
  const visiveis = itens.filter(it => mostrarJa || it.status !== 'ja');
  const novas = itens.filter(it => it.status === 'nova').length;
  const jaLancadas = itens.filter(it => it.status === 'ja').length;
  const divergentes = itens.filter(it => it.status === 'divergente').length;
  const convertidas = itens.filter(it => it.status === 'convertida').length;
  const excluirVisiveis = pcvExcluir.filter(p => existingPurchases.some(e => e.id === p.id));
  const anuVisiveis = anuExcluir.filter(p => existingPurchases.some(e => e.id === p.id));
  const isentas = itens.filter(it => it.status === 'isenta').length;
  const totalPcvOrig = itens.filter(it => it.status === 'convertida').reduce((s, it) => s + (Number(it.orig.value) || 0), 0);
  const totalFatura = itens.reduce((s, it) => s + (Number(it.orig.value) || 0), 0);
  const totalCreditos = creditos.reduce((s, c) => s + c.amount, 0);
  const liquidoFatura = Math.round((totalFatura - totalPcvOrig - totalCreditos) * 100) / 100;
  const totalSistema = existingPurchases.reduce((s, p) => s + purchaseAmountForMonth(p, invMonth), 0);

  return (
    <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
      {status === 'idle' && (
        <>
          <div className="hint" style={{ marginTop: 0 }}>
            Escolha o PDF da fatura (o mês é detectado pelo vencimento). O sistema cruza com o que já está lançado nesse cartão e deixa marcado
            só o que ainda está de fora. Funciona melhor com PDF exportado direto do banco/app
            (com texto selecionável) — foto ou PDF escaneado não dá pra ler.
          </div>
          <div className="form-row">
            <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              Mês da fatura
              <input type="month" value={invMonth} onChange={e => setInvMonth(e.target.value || viewMonth)} style={{ width: 'auto' }} />
            </label>
            <input ref={fileRef} type="file" accept="application/pdf" onChange={handleFile} />
            <button type="button" className="btn secondary" onClick={onCancel}>Cancelar</button>
          </div>
        </>
      )}

      {status === 'lendo' && <div className="hint" style={{ marginTop: 0 }}>{msgLendo}</div>}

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
          <div className="form-row" style={{ alignItems: 'center' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              Mês da fatura
              <input type="month" value={invMonth} onChange={e => mudarMes(e.target.value)} style={{ width: 'auto' }} />
            </label>
            {mesDetectado && <span className="hint" style={{ margin: 0 }}>detectado pelo vencimento no PDF — se estiver errado, troque aqui</span>}
            {mesInferido && <span className="hint" style={{ margin: 0, color: 'var(--amber)' }}>o PDF não traz o vencimento; escolhi o mês em que as parcelas já lançadas batem — confira e troque se estiver errado</span>}
            {!mesDetectado && !mesInferido && <span className="hint" style={{ margin: 0, color: 'var(--amber)' }}>o PDF não traz o vencimento — confira o mês da fatura</span>}
            <span className="hint" style={{ margin: 0 }}>
              {ymLabel(invMonth)}: fatura lida <b>{brl(totalFatura)}</b> ({itens.length} linhas) · já lançado no sistema <b>{brl(totalSistema)}</b>
            </span>
          </div>
          <div className="hint" style={{ marginTop: 6 }}>
            <b>{novas}</b> nova(s) de fora do sistema · <b>{jaLancadas}</b> já lançada(s)
            {isentas > 0 && <> · <b>{isentas}</b> anuidade zerada por desconto automático (não lança)</>}
            {convertidas > 0 && <> · <b>{convertidas}</b> compra(s) original(is) parcelada(s) depois (PCV), fora da importação</>}
            {divergentes > 0 && <> · <b style={{ color: 'var(--amber)' }}>{divergentes}</b> parecida(s) com 1ª parcela divergente (conferir)</>}.
            As já lançadas vêm desmarcadas. Parcelas detectadas assumem que a 1ª parcela caiu em meses
            anteriores a {ymLabel(invMonth)}.
          </div>
          {lidoOcr && (
            <div className="hint" style={{ marginTop: 6, color: 'var(--amber)' }}>
              Esse PDF é uma imagem, então li por reconhecimento de texto (OCR) — confira os valores e descrições antes de importar.
              {totalPdf != null && (Math.abs(liquidoFatura - totalPdf) < 0.015
                ? <> Total do PDF {brl(totalPdf)} ✓ confere com a soma lida.</>
                : <> Total do PDF {brl(totalPdf)}, mas a soma lida é {brl(liquidoFatura)} — alguma linha pode ter sido lida errada ou ficou de fora.</>)}
            </div>
          )}
          {(convertidas > 0 || totalCreditos > 0) && (
            <div className="hint" style={{ marginTop: 6 }}>
              Líquido da fatura = compras {brl(totalFatura)}{totalPcvOrig > 0 && <> − originais PCV {brl(totalPcvOrig)}</>}{totalCreditos > 0 && <> − créditos/descontos {brl(totalCreditos)}</>} = <b>{brl(liquidoFatura)}</b>
              {' '}(compare com o “Total da fatura” do banco; no sistema está {brl(totalSistema)}).
            </div>
          )}
          <label className="hint" style={{ display: 'flex', alignItems: 'center', gap: 6, margin: '6px 0' }}>
            <input type="checkbox" checked={mostrarJa} onChange={e => setMostrarJa(e.target.checked)} style={{ width: 'auto', padding: 0 }} />
            mostrar também as {jaLancadas} já lançadas
          </label>
          <div className="table-scroll" style={{ maxHeight: '65vh' }}>
            <table>
              <thead>
                <tr>
                  <th><input type="checkbox" checked={visiveis.length > 0 && visiveis.every(it => it.include)} onChange={e => toggleAll(e.target.checked)} style={{ width: 'auto', padding: 0 }} /></th>
                  <th>Data</th>
                  <th>Descrição</th>
                  <th>Categoria</th>
                  <th style={{ textAlign: 'right' }}>Valor</th>
                  <th>Parcelado</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {visiveis.map(it => (
                  <tr
                    key={it.key}
                    style={
                      it.status === 'ja' || it.status === 'convertida' || it.status === 'isenta' ? { opacity: 0.6 }
                        : it.status === 'divergente' ? { background: 'rgba(245,166,35,.12)' }
                          : undefined
                    }
                  >
                    <td><input type="checkbox" checked={it.include} onChange={e => updateItem(it.key, { include: e.target.checked })} style={{ width: 'auto', padding: 0 }} /></td>
                    <td data-label="Data" style={{ whiteSpace: 'nowrap' }}>{it.dateStr}</td>
                    <td data-label="Descrição">
                      <input value={it.description} onChange={e => updateItem(it.key, { description: e.target.value })} style={{ width: '100%' }} />
                      {it.status === 'ja' && (
                        <div className="hint" style={{ margin: 0, color: 'var(--green)' }}>
                          ✓ já lançado{it.matchDesc && it.matchDesc !== it.description ? ` como "${it.matchDesc}"` : ''}{it.note ? ` — ${it.note}` : ''}
                        </div>
                      )}
                      {it.status === 'isenta' && (
                        <div className="hint" style={{ margin: 0, color: 'var(--amber)' }}>
                          {it.note}
                        </div>
                      )}
                      {it.status === 'convertida' && (
                        <div className="hint" style={{ margin: 0, color: 'var(--amber)' }}>
                          {it.note}
                        </div>
                      )}
                      {it.status === 'divergente' && (
                        <div className="hint" style={{ margin: 0, color: 'var(--amber)' }}>
                          pode ser duplicata: {it.note}
                        </div>
                      )}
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
                        <input type="checkbox" checked={it.parcelado} onChange={e => updateItem(it.key, { parcelado: e.target.checked, recorrente: e.target.checked ? false : it.recorrente, parcelaAtual: it.parcelaAtual || 1, parcelaTotal: it.parcelaTotal || 2 })} style={{ width: 'auto', padding: 0 }} />
                        {it.parcelado && (
                          <>
                            <input type="number" min="1" value={it.parcelaAtual || 1} onChange={e => updateItem(it.key, { parcelaAtual: parseInt(e.target.value) || 1 })} style={{ width: 48, padding: '4px 2px', textAlign: 'center' }} />
                            /
                            <input type="number" min="1" value={it.parcelaTotal || 2} onChange={e => updateItem(it.key, { parcelaTotal: parseInt(e.target.value) || 1 })} style={{ width: 48, padding: '4px 2px', textAlign: 'center' }} />
                          </>
                        )}
                      </label>
                      {!it.parcelado && (
                        <label className="hint" style={{ display: 'flex', alignItems: 'center', gap: 4, margin: '4px 0 0' }}>
                          <input type="checkbox" checked={it.recorrente} onChange={e => updateItem(it.key, { recorrente: e.target.checked })} style={{ width: 'auto', padding: 0 }} />
                          <span style={{ whiteSpace: 'nowrap' }}>recorrente</span>
                        </label>
                      )}
                      {!it.parcelado && !it.recorrente && it.repetiu && (
                        <div className="hint" style={{ margin: '2px 0 0', color: 'var(--amber)' }}>igual em {ymLabel(it.repetiu)} — assinatura?</div>
                      )}
                    </td>
                    <td></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {excluirVisiveis.length > 0 && (
            <div className="hint" style={{ border: '1px solid var(--amber)', borderRadius: 6, padding: 8, marginTop: 10 }}>
              <b>Já lançada(s) e depois parcelada(s) no banco (PCV)</b> — a original está duplicando o gasto:
              {excluirVisiveis.map(p => (
                <div key={p.id} style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 4 }}>
                  <span style={{ flex: 1 }}>{p.description} — {brl(p.totalAmount)}</span>
                  <button type="button" className="btn secondary" onClick={() => excluirOriginal(p)}>Excluir original</button>
                </div>
              ))}
            </div>
          )}

          {anuVisiveis.length > 0 && (
            <div className="hint" style={{ border: '1px solid var(--amber)', borderRadius: 6, padding: 8, marginTop: 10 }}>
              <b>Anuidade já lançada, mas zerada pelo banco</b> — está somando {brl(descontos)} a mais por mês na fatura:
              {anuVisiveis.map(p => (
                <div key={p.id} style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 4 }}>
                  <span style={{ flex: 1 }}>{p.description} — {brl(p.totalAmount)}</span>
                  <button type="button" className="btn secondary" onClick={() => excluirAnuidade(p)}>Excluir anuidade</button>
                </div>
              ))}
            </div>
          )}

          {faltando.length > 0 && (
            <details style={{ marginTop: 10 }}>
              <summary className="hint" style={{ cursor: 'pointer', margin: 0 }}>
                {faltando.length} lançamento(s) no sistema para {ymLabel(invMonth)} que não encontrei nessa fatura
              </summary>
              <div className="hint">
                Podem ter terminado/quitado, ter vindo em outra fatura, ou o PDF não foi lido por completo. Nada é alterado aqui.
              </div>
              <table>
                <tbody>
                  {faltando.map(({ p, parcela }) => (
                    <tr key={p.id}>
                      <td>{p.description}</td>
                      <td className="num" style={{ textAlign: 'right' }}>{brl(parcela)}</td>
                      <td className="hint">{p.recurring ? 'recorrente' : `${p.installments}x · 1ª parcela ${ymLabel(p.firstMonth)}`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          )}

          <div className="form-row" style={{ marginTop: 10 }}>
            <button className="btn" onClick={handleImportar} disabled={!selecionadosCount}>
              Importar {selecionadosCount} lançamento{selecionadosCount === 1 ? '' : 's'}
            </button>
            <button type="button" className="btn secondary" onClick={soNovas}>Marcar só as novas</button>
            <button type="button" className="btn secondary" onClick={onCancel}>Cancelar</button>
          </div>
        </>
      )}

      {status === 'importando' && <div className="hint" style={{ marginTop: 0 }}>Importando...</div>}
    </div>
  );
}

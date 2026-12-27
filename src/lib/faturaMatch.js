import { purchaseAmountForMonth, ymDiff } from './finance';

/**
 * Cruzamento entre as linhas lidas de uma fatura (PDF) e o que já está lançado
 * no sistema para o mesmo cartão. A ideia: importar SÓ o que ainda está de fora.
 *
 * Uma linha da fatura é considerada "já lançada" quando existe uma compra do
 * cartão que está ATIVA no mês da fatura (parcelamento que cobre o mês, ou
 * recorrente), com valor da parcela batendo e descrição parecida. Cada compra
 * do sistema só casa com uma linha da fatura (se a fatura tem duas linhas
 * iguais e o sistema só uma, uma das duas continua como "nova").
 */

export function normDesc(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const squash = s => normDesc(s).replace(/ /g, '');

export function descSimilarity(a, b) {
  const sa = squash(a);
  const sb = squash(b);
  if (!sa || !sb) return 0;
  if (sa === sb) return 1;
  const [curta, longa] = sa.length <= sb.length ? [sa, sb] : [sb, sa];
  if (curta.length >= 5 && longa.includes(curta)) return 0.9;
  const ta = new Set(normDesc(a).split(' ').filter(t => t.length >= 3));
  const tb = new Set(normDesc(b).split(' ').filter(t => t.length >= 3));
  if (!ta.size || !tb.size) return 0;
  let inter = 0;
  ta.forEach(t => { if (tb.has(t)) inter++; });
  return inter / (ta.size + tb.size - inter);
}

const tolValor = v => Math.max(0.05, Math.abs(v) * 0.005);
const parcelaBase = p => Math.floor((p.totalAmount / p.installments) * 100) / 100;

/**
 * @param candidates linhas da fatura: { description, value, parcelaAtual, parcelaTotal }
 * @param existing   compras já lançadas NO MESMO CARTÃO
 * @param invMonth   mês da fatura ('YYYY-MM') — mesmo mês usado em "Fatura Dez/26"
 * @returns {{ results: Array, faltandoNaFatura: Array }}
 *   results[i] = { status: 'ja' | 'divergente' | 'nova', match?, note? }
 */
export function crossCheck(candidates, existing, invMonth) {
  const ativas = existing
    .map(p => ({ p, parcela: purchaseAmountForMonth(p, invMonth) }))
    .filter(x => x.parcela > 0);

  // 1) Pares candidato x compra ativa no mês, com pontuação
  const pares = [];
  candidates.forEach((c, i) => {
    ativas.forEach(({ p, parcela }) => {
      const sim = descSimilarity(c.description, p.description);
      const dif = Math.abs(parcela - c.value);
      const idx = p.recurring ? null : ymDiff(invMonth, p.firstMonth);
      // quantidade de parcelas diferente: só aceita se descrição e valor baterem certinho
      // (ex.: linha lida como "10/26" por engano e lançada à vista pelo usuário)
      const instDiferente = !!c.parcelaTotal && !p.recurring && Number(p.installments) !== c.parcelaTotal;
      if (instDiferente && !(sim >= 0.9 && dif <= 0.02)) return;
      const idxOk = c.parcelaAtual && idx != null ? idx + 1 === c.parcelaAtual : false;
      const descOk = sim >= 0.6;
      // descrição editada pelo usuário: aceita se parcelado e tudo mais bate certinho
      const renomeada = !descOk && c.parcelaTotal && idxOk && dif <= 0.02;
      if (!(descOk && dif <= tolValor(c.value)) && !renomeada) return;
      pares.push({ i, p, parcela, idx, idxOk, instDiferente, score: sim + (idxOk ? 0.2 : 0) + (dif < 0.005 ? 0.1 : 0) });
    });
  });
  pares.sort((a, b) => b.score - a.score);

  const results = candidates.map(() => null);
  const usadas = new Set();
  for (const par of pares) {
    if (results[par.i] || usadas.has(par.p.id)) continue;
    usadas.add(par.p.id);
    const c = candidates[par.i];
    let note = null;
    if (par.instDiferente) {
      note = `fatura indica parcela ${c.parcelaAtual}/${c.parcelaTotal}; no sistema está ${par.p.installments}x`;
    } else if (c.parcelaAtual && par.idx != null && !par.idxOk) {
      note = `fatura: parcela ${c.parcelaAtual}/${c.parcelaTotal}; no sistema: ${par.idx + 1}/${par.p.installments}`;
    }
    results[par.i] = { status: 'ja', match: par.p, note };
  }

  // 2) Parcelado igual já lançado, mas que NÃO cobre o mês (1ª parcela errada?)
  candidates.forEach((c, i) => {
    if (results[i] || !c.parcelaTotal) return;
    const alvo = existing.find(p =>
      !usadas.has(p.id) && !p.recurring &&
      Number(p.installments) === c.parcelaTotal &&
      descSimilarity(c.description, p.description) >= 0.6 &&
      Math.abs(parcelaBase(p) - c.value) <= tolValor(c.value)
    );
    if (alvo) {
      usadas.add(alvo.id);
      results[i] = {
        status: 'divergente',
        match: alvo,
        note: `já existe ${alvo.installments}x parecido com 1ª parcela em ${alvo.firstMonth}, mas ele não cobre ${invMonth}`,
      };
    }
  });

  candidates.forEach((_, i) => { if (!results[i]) results[i] = { status: 'nova' }; });

  const faltandoNaFatura = ativas.filter(({ p }) => !usadas.has(p.id));
  return { results, faltandoNaFatura };
}

// ===== Sugestões para linhas novas =====
const REGRAS_CATEGORIA = [
  [/netflix|spotify|anthropic|claude|openai|chatgpt|youtube|disney|hbo|max\.com|prime video|icloud|apple\.com|google one|canva|deezer|globoplay|paramount/i, 'Assinaturas'],
  [/uber|99 ?pop|99app|cabify|sem parar|conectcar|veloe|estaciona/i, 'Transporte'],
  [/posto|ipiranga|shell|petrobras|combust/i, 'Combustível'],
  [/ifood|restaur|lanche|padaria|pizza|burger|mcdonald|bk |subway|churrasc|sorvet|cafe|confeit/i, 'Alimentação'],
  [/supermerc|mercado |atacad|assai|angeloni|giassi|bistek|carrefour|fort /i, 'Mercado'],
  [/farma|drog|raia|pacheco|panvel/i, 'Farmácia'],
  [/mercadolivre|mercado livre|shopee|amazon|aliexpress|magalu|magazine|americanas|shein|temu|jim\.com|kabum/i, 'Compras'],
];
const REGEX_RECORRENTE = /netflix|spotify|anthropic|claude|openai|chatgpt|youtube ?premium|disney|hbo|prime video|icloud|apple\.com|google ?\*? ?one|lightroom|melimais|meli ?\+|deezer|globoplay|paramount|canva/i;

const SECAO_CAT = [
  [/restaurante/i, 'Alimentação'], [/supermercado/i, 'Mercado'], [/sa[uú]de/i, 'Saúde'], [/transporte/i, 'Transporte'],
  [/vestu[aá]rio/i, 'Vestuário'], [/lazer/i, 'Lazer'], [/educa/i, 'Educação'], [/viage/i, 'Viagem'],
  [/combust/i, 'Combustível'], [/farm[aá]cia/i, 'Farmácia'],
];

/** Mesma descrição e mesmo valor, lançado à vista nos 3 meses anteriores: provável assinatura. */
export function repetidaDeMesAnterior(c, existing, invMonth) {
  if (c.parcelaTotal) return null;
  const achou = existing.find(p => {
    if (p.recurring || Number(p.installments) > 1) return false;
    const d = ymDiff(invMonth, p.firstMonth);
    return d >= 1 && d <= 3 && Math.abs(Number(p.totalAmount) - c.value) <= 0.01 && descSimilarity(c.description, p.description) >= 0.9;
  });
  return achou ? achou.firstMonth : null;
}

export function sugerirCategoria(description, existing, categoriasValidas, secao) {
  const igual = existing
    .map(p => ({ p, sim: descSimilarity(description, p.description) }))
    .filter(x => x.sim >= 0.9 && x.p.category && categoriasValidas.includes(x.p.category))
    .sort((a, b) => b.sim - a.sim)[0];
  if (igual) return igual.p.category;
  for (const [re, cat] of REGRAS_CATEGORIA) if (re.test(description) && categoriasValidas.includes(cat)) return cat;
  if (secao) for (const [re, cat] of SECAO_CAT) if (re.test(secao) && categoriasValidas.includes(cat)) return cat;
  return null;
}

export function pareceAssinatura(description) {
  return REGEX_RECORRENTE.test(description);
}

// ===== PCV (parcelamento de compra à vista) =====
// O banco estorna a compra original ("#PCV PARC.COMP.VIST-<LOJA>", valor negativo) e
// lança o parcelamento como compra nova ("#PCV <LOJA> PARC 01/10"). Se a compra
// original também entrar, o gasto fica em dobro.
const RUIDO_PCV = new Set(['pcv', 'parc', 'comp', 'vist', 'governador', 'governa', 'biguacu', 'jose', 'celso', 'ramos']);
const tokensLoja = d => normDesc(d).split(' ').filter(t => t.length >= 4 && !RUIDO_PCV.has(t));
const compartilhaLoja = (a, b) => {
  const ta = tokensLoja(a);
  const tb = new Set(tokensLoja(b));
  return ta.length === 0 || ta.some(t => tb.has(t));
};
const ehPcv = d => /pcv/i.test(d);

/**
 * @param candidates   linhas da fatura (mesma ordem de results)
 * @param results      saída de crossCheck
 * @param existing     compras já lançadas no cartão
 * @param reversals    estornos PCV lidos da fatura: { description, amount }
 * @returns {{ convertidas: Object<number,string>, paraExcluir: Array }}
 *   convertidas[i] = nota; paraExcluir = compras já lançadas que são a "original" do PCV
 */
export function pcvCheck(candidates, results, existing, reversals) {
  const convertidas = {};
  const paraExcluir = new Map();
  (reversals || []).forEach(r => {
    let idx = -1;
    let melhor = -1;
    candidates.forEach((c, i) => {
      if (convertidas[i] != null || ehPcv(c.description)) return;
      if (Math.abs(c.value - r.amount) > 0.01) return;
      const loja = compartilhaLoja(r.description, c.description) ? 1 : 0;
      if (loja > melhor) { melhor = loja; idx = i; }
    });
    if (idx >= 0 && melhor === 1) {
      convertidas[idx] = `foi parcelada depois (PCV, estorno de ${r.amount.toFixed(2).replace('.', ',')}) — vale a versão parcelada "#PCV…"`;
      const m = results[idx] && results[idx].match;
      if (m) paraExcluir.set(m.id, m);
      return;
    }
    // a original pode ter vindo numa fatura anterior e já estar lançada
    existing.forEach(p => {
      if (p.recurring || Number(p.installments) !== 1 || ehPcv(p.description)) return;
      if (Math.abs(Number(p.totalAmount) - r.amount) > 0.01) return;
      if (!compartilhaLoja(r.description, p.description)) return;
      paraExcluir.set(p.id, p);
    });
  });
  return { convertidas, paraExcluir: [...paraExcluir.values()] };
}


/**
 * Anuidade parcelada que o banco zera com "DESC AUTOMATICO ANUD": a cobrança e o desconto têm o mesmo valor
 * e se anulam (líquido R$ 0). Não deve ser lançada; se já foi, aponta o lançamento existente para excluir.
 * Retorna { isentas: {idx: nota}, paraExcluir: [purchase], creditosUsados: soma dos descontos }.
 */
export function anuidadeCheck(candidates, creditos, existing, invMonth) {
  const isentas = {};
  const usados = new Set();
  let soma = 0;
  const desc = (creditos || []).filter(c => /anuid|anud/i.test(c.description));
  candidates.forEach((c, i) => {
    if (!/anuidade/i.test(c.description)) return;
    const j = desc.findIndex((d, k) => !usados.has(k) && Math.abs(d.amount - c.value) < 0.015);
    if (j < 0) return;
    usados.add(j);
    soma += desc[j].amount;
    isentas[i] = `zerada pelo desconto automático da anuidade (-${c.value.toFixed(2).replace('.', ',')}) — líquido R$ 0,00, não precisa lançar`;
  });
  const paraExcluir = Object.keys(isentas).length
    ? existing.filter(p => /anuidade/i.test(p.description) && purchaseAmountForMonth(p, invMonth) > 0)
    : [];
  return { isentas, paraExcluir, creditosUsados: soma };
}

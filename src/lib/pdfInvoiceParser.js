import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

/**
 * Lê um arquivo PDF de fatura de cartão e devolve as linhas de texto,
 * reconstruídas por posição (y) e ordenadas por x, para não embaralhar
 * colunas que o PDF guarda como pedaços de texto soltos.
 */
export async function extractLinesFromPdf(file, onProgress) {
  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
  const lines = [];

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const items = content.items
      .map(it => ({ text: it.str, x: it.transform[4], y: it.transform[5] }))
      .filter(it => it.text && it.text.trim());

    // Agrupa itens da mesma linha (mesma coordenada Y, com tolerância)
    const groups = [];
    for (const it of items) {
      let group = groups.find(g => Math.abs(g.y - it.y) <= 2.5);
      if (!group) { group = { y: it.y, items: [] }; groups.push(group); }
      group.items.push(it);
    }
    groups.sort((a, b) => b.y - a.y); // topo da página primeiro (Y maior = mais acima)
    for (const g of groups) {
      const text = g.items.sort((a, b) => a.x - b.x).map(it => it.text).join(' ').replace(/\s+/g, ' ').trim();
      if (text) lines.push(text);
    }
  }
  // PDF sem texto (ex.: print da tela do app convertido em PDF): lê a imagem por OCR.
  if (!lines.length) {
    const ocr = await ocrPdf(pdf, onProgress);
    ocr.ocr = true;
    return ocr;
  }
  return lines;
}

async function ocrPdf(pdf, onProgress) {
  const { createWorker } = await import('tesseract.js');
  let paginaAtual = 1;
  const worker = await createWorker('por', 1, {
    logger: m => {
      if (m.status === 'recognizing text' && onProgress) onProgress(`Lendo a imagem (OCR) — página ${paginaAtual}/${pdf.numPages}: ${Math.round((m.progress || 0) * 100)}%`);
    },
  });
  const lines = [];
  try {
    for (let p = 1; p <= pdf.numPages; p++) {
      paginaAtual = p;
      if (onProgress) onProgress(`Lendo a imagem (OCR) — página ${p}/${pdf.numPages}...`);
      const page = await pdf.getPage(p);
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(2, 1700 / base.width);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
      const { data } = await worker.recognize(canvas);
      for (const l of (data.text || '').split('\n')) {
        const t = l.replace(/\s+/g, ' ').trim();
        if (t) lines.push(t);
      }
      canvas.width = canvas.height = 0;
    }
  } finally {
    await worker.terminate();
  }
  return lines;
}

const MESES = '(?:jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)';
const DATE_RE = `\\d{2}\\/(?:\\d{2}(?:\\/\\d{2,4})?|${MESES})`;

// Sem âncora de fim de linha: pega o PRIMEIRO valor monetário válido depois da
// descrição e ignora o que vier depois. Isso resolve faturas de 2 colunas
// (ex: Bradesco) onde o texto de uma caixa lateral não relacionada (cotação,
// limites) cola na mesma linha da transação por ficar na mesma altura (Y) no PDF.
const LINE_RE = new RegExp(
  `^(${DATE_RE})(?:\\s+\\d{1,2}:\\d{2})?\\s+(.+?)\\s+R?\\$?\\s*(-?\\d{1,3}(?:\\.\\d{3})*,\\d{2})([DC](?![a-zA-Z]))?\\s*(-)?`,
  'i'
);
const RUIDO_RE = /pagamento\s+(d[ae]\s+fatura|efetuado|recebido)|obrigado\s+pelo\s+pagamento|pag\s+boleto|total\s+da\s+fatura\s+anterior|^saldo\s+anterior|^(total|subtotal|saldo|limite|encargos|juros|iof|anuidade|multa)/i;

const VAL = '-?\\d{1,3}(?:\\.\\d{3})*,\\d{2}';
const DATA_VALOR_RE = new RegExp(`^(${DATE_RE})(?:\\s+\\d{1,2}:\\d{2})?\\s+(?:R\\$\\s*)?(${VAL})$`, 'i');
const COMECA_DATA_RE = new RegExp(`^${DATE_RE}(?![\\d])`, 'i');
const CABECALHO_RE = /^(movimenta|vitoria|saldos?\b|demonstrativo|fatura|total|cota[cç][aã]o|\*)/i;

/**
 * Junta linhas que alguns bancos quebram em duas/três:
 *  - Caixa (app "Próxima Fatura"): "28/09 58,09" e, na linha de baixo, "MERCADOLIVRE ME 03 10"
 *    (parcela "03 10" = 3/10; "AJUSTE CRED..." é crédito);
 *  - Sicredi: descrição partida no meio ("Iof Complementar S/ Saldo Ro-" / "15/dez 21:53 R$ 2,48" / "tativo");
 *  - "-R$ 653,28" (sinal antes do R$) vira "R$ -653,28".
 * Linhas no formato normal "data descrição valor" passam sem mudança.
 */
export function normalizarLinhas(lines) {
  const L = lines.map(x => x.trim()).map(x => x.replace(/-\s*R\$\s*(?=\d)/g, 'R$ -'));
  const out = [];
  for (let i = 0; i < L.length; i++) {
    const cur = L[i], next = L[i + 1], next2 = L[i + 2];
    if (next && next2 && !COMECA_DATA_RE.test(cur) && /[A-Za-zÀ-ÿ]-$/.test(cur) && DATA_VALOR_RE.test(next) && /^[a-zà-ÿ]{1,15}$/.test(next2)) {
      const m = next.match(DATA_VALOR_RE);
      out.push(`${m[1]} ${cur.slice(0, -1)}${next2} R$ ${m[2]}`);
      i += 2;
      continue;
    }
    // Bradesco "Extrato em aberto" (lido por OCR): "14/12 POSTO ATENAS USD 0,00 R$ 0,00 R$ 35,00"
    const b = cur.match(BRADESCO_EXTRATO_RE);
    if (b) {
      const desc = b[2].replace(/[|]/g, ' ').replace(/\s+/g, ' ').trim();
      if (!/^saldo\s+anterior/i.test(desc)) {
        const val = b[3].replace(/\s/g, '').replace(/^(-?)\./, '$1');
        out.push(`${dataOcr(b[1])} ${desc} R$ ${val}`);
      }
      continue;
    }
    const m = cur.match(DATA_VALOR_RE);
    if (m && next && !COMECA_DATA_RE.test(next) && !DATA_VALOR_RE.test(next) && /[A-Za-zÀ-ÿ]{2,}/.test(next) && !CABECALHO_RE.test(next)) {
      let desc = next;
      let val = m[2];
      if (/^(ajuste\s+cr[eé]d|estorno|cr[eé]dito)/i.test(desc) && !val.startsWith('-')) val = `-${val}`;
      desc = desc.replace(/\s(\d{2})\s(\d{2})$/, (mm, a, b) => (+a >= 1 && +b >= 2 && +a <= +b && +b <= 48 ? ` ${a}/${b}` : mm));
      desc = desc.replace(/^(\d{1,2})\s+(parcela\s+anuidade)$/i, 'ANUIDADE (parcela $1)');
      out.push(`${m[1]} ${desc} R$ ${val}`);
      i += 1;
      continue;
    }
    out.push(cur);
  }
  return out;
}

const BRADESCO_EXTRATO_RE = /^(\S{3,7})\s+(.+?)\s+USD\s*[\d.,]+\s+R\$\s*[\d.,]+\s+R\$\s*(-?\s?\.?\d{1,3}(?:\.\d{3})*,\d{2})/i;
// OCR erra dígito/barra na data ("14112", "O7/12"): tenta recuperar dd/mm; se não der, "00/00" (sem data)
function dataOcr(tok) {
  const t = tok.replace(/[Oo]/g, '0').replace(/[Il|]/g, '1');
  const m = t.match(/^(\d{2})\D?(\d{2})$/);
  if (m && +m[1] >= 1 && +m[1] <= 31 && +m[2] >= 1 && +m[2] <= 12) return `${m[1]}/${m[2]}`;
  return '00/00';
}

/** Total declarado no PDF (ex.: "Total para: ... R$ 217,58"), para conferir uma leitura por OCR. */
export function parseTotalDeclarado(lines) {
  for (const l of lines) {
    const m = l.match(/^total\s+(?:para|da\s+fatura|desta\s+fatura|parcial)\b[^\d-]*?R?\$?\s*(\d{1,3}(?:\.\d{3})*,\d{2})/i);
    if (m) return parseFloat(m[1].replace(/\./g, '').replace(',', '.'));
  }
  return null;
}

const ENCARGO_RESUMO_RE = new RegExp(`^(Encargos (?:rotativos|saque|compras parceladas|parcelamento de fatura|parcelamento de rotativo)|IOF)\\s+(\\d{1,3}(?:\\.\\d{3})*,\\d{2})(?![\\d%,])`, 'i');

/**
 * Varre as linhas de texto da fatura e extrai candidatos a lançamento.
 * Cada linha precisa começar com uma data (dd/mm, dd/mm/aaaa ou "dd/mmm" tipo
 * "02/nov") e conter, em algum ponto depois da descrição, um valor em formato
 * brasileiro (1.234,56) — com ou sem "R$", e com ou sem sufixo D/C (débito/
 * crédito, usado por alguns bancos). Dentro da descrição, procura um padrão
 * de parcela "NN/NN" ou "NN de NN" (ex: "02/10" ou "Parcela 2 de 12").
 * Linhas de pagamento/crédito (não são gasto) são descartadas.
 */
const SECAO_RE = /^(restaurantes|sa[uú]de|servi[cç]os|supermercados|transporte|vestu[aá]rio|lazer|viagens?|educa[cç][aã]o|combust[ií]vel|farm[aá]cia|diversos|outros lan[cç]amentos|compras parceladas|pagamentos\/cr[eé]ditos)$/i;

export function parseInvoiceLines(rawLines) {
  const lines = normalizarLinhas(rawLines);
  const candidates = [];
  let secao = null; // cabeçalho de seção do banco (ex.: BB agrupa por "Restaurantes", "Saúde"...)
  for (const raw of lines) {
    const line = raw.trim();
    if (SECAO_RE.test(line)) { secao = line; continue; }
    if (RUIDO_RE.test(line)) continue;
    const m = line.match(LINE_RE);
    if (!m) continue;
    const [, dateStr, descRaw, valueStr, dcSuffix, trailingDash] = m;
    const value = parseFloat(valueStr.replace(/\./g, '').replace(',', '.'));
    if (!value || value <= 0) continue;
    if (dcSuffix && dcSuffix.toUpperCase() === 'C') continue; // crédito/pagamento, não é gasto
    if (trailingDash) continue; // convenção de algumas faturas: valor seguido de "-" solto = crédito

    let description = descRaw.trim();
    // descrição sem nenhuma palavra real (ex: só "R$" sobrando de uma linha de
    // resumo que coincidiu com o formato data+valor) não é uma transação de verdade
    if (!/[A-Za-zÀ-ÿ]{2,}/.test(description)) continue;

    let parcelaAtual = null, parcelaTotal = null;
    // IOF/juros/encargos trazem referência tipo "10/26" (mês/ano), que NÃO é parcela
    const instMatch = /^(iof|juros|encargos|multa)\b/i.test(description) ? null : description.match(/(?:parcela\s*)?(\d{1,2})\s*(?:\/|\bde\b)\s*(\d{1,2})(?!\d)/i);
    if (instMatch) {
      const a = parseInt(instMatch[1], 10), b = parseInt(instMatch[2], 10);
      if (a >= 1 && b >= 2 && a <= b && b <= 48) {
        parcelaAtual = a;
        parcelaTotal = b;
        description = description.replace(instMatch[0], '').replace(/\s{2,}/g, ' ').replace(/[-–—]\s*$/, '').trim();
      }
    }
    if (!description) description = '(sem descrição)';

    candidates.push({
      key: `${dateStr}-${description}-${value}-${candidates.length}`,
      dateStr: dateStr === '00/00' ? '' : dateStr,
      description,
      value,
      parcelaAtual,
      parcelaTotal,
      secao,
    });
  }

  // Sicredi: os encargos (rotativo, IOF, juros de parcelado) só aparecem no "Resumo da fatura",
  // não na tabela de transações, mas entram no total. Sem eles a fatura não fecha.
  if (lines.some(l => /^subtotal encargos/i.test(l)) && lines.some(l => /resumo da fatura/i.test(l))) {
    const vistos = new Set();
    for (const l of lines) {
      const m = l.match(ENCARGO_RESUMO_RE);
      if (!m) continue;
      const nome = m[1].replace(/\s+/g, ' ');
      if (vistos.has(nome.toLowerCase())) continue;
      vistos.add(nome.toLowerCase());
      const value = parseFloat(m[2].replace(/\./g, '').replace(',', '.'));
      if (!(value > 0)) continue;
      if (candidates.some(c => /encarg|juros|iof/i.test(c.description) && Math.abs(c.value - value) < 0.015)) continue;
      const description = nome.charAt(0).toUpperCase() + nome.slice(1).toLowerCase();
      candidates.push({ key: `resumo-${description}-${value}-${candidates.length}`, dateStr: '', description, value, parcelaAtual: null, parcelaTotal: null, secao: 'Encargos' });
    }
  }
  return candidates;
}

/**
 * Estornos de PCV (parcelamento de compra à vista): linhas com valor negativo cuja
 * descrição traz "PCV". Servem para identificar a compra original que foi parcelada.
 */
export function parseInvoiceReversals(lines) {
  const out = [];
  for (const raw of normalizarLinhas(lines)) {
    const m = raw.trim().match(LINE_RE);
    if (!m) continue;
    const [, dateStr, descRaw, valueStr] = m;
    const value = parseFloat(valueStr.replace(/\./g, '').replace(',', '.'));
    if (!(value < 0) || !/pcv/i.test(descRaw)) continue;
    out.push({ dateStr, description: descRaw.trim(), amount: Math.abs(value) });
  }
  return out;
}

/**
 * Créditos/descontos na fatura que NÃO são pagamento nem PCV (ex.: "DESC AUTOMATICO ANUD. TIT-PARC", estornos).
 * Servem para zerar cobranças (anuidade com desconto) e para fechar o total líquido da fatura.
 */
export function parseInvoiceCreditos(lines) {
  const out = [];
  for (const raw of normalizarLinhas(lines)) {
    const m = raw.trim().match(LINE_RE);
    if (!m) continue;
    const [, dateStr, descRaw, valueStr] = m;
    const value = parseFloat(valueStr.replace(/\./g, '').replace(',', '.'));
    if (!(value < 0)) continue;
    if (/pcv|pgto|pagto|pagamento|saldo|\bpag\b/i.test(descRaw)) continue;
    out.push({ dateStr, description: descRaw.trim(), amount: Math.abs(value) });
  }
  return out;
}

/**
 * Mês da fatura = mês do VENCIMENTO (convenção do app: "Fatura Dez/26" = vence em dezembro).
 * Procura "Vencimento" no começo do PDF e pega a primeira data dd/mm/aaaa logo em seguida.
 * Retorna 'YYYY-MM' ou null.
 */
export function detectarMesVencimento(lines) {
  const topo = lines.slice(0, 80);
  for (let i = 0; i < topo.length; i++) {
    if (!/venc/i.test(topo[i]) || /atraso|ap[oó]s/i.test(topo[i])) continue;
    for (let j = i; j <= Math.min(i + 3, topo.length - 1); j++) {
      const m = topo[j].match(/(\d{2})\/(\d{2})\/(\d{4})/);
      if (m && +m[2] >= 1 && +m[2] <= 12) return `${m[3]}-${m[2]}`;
    }
  }
  return null;
}

import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

/**
 * Lê um arquivo PDF de fatura de cartão e devolve as linhas de texto,
 * reconstruídas por posição (y) e ordenadas por x, para não embaralhar
 * colunas que o PDF guarda como pedaços de texto soltos.
 */
export async function extractLinesFromPdf(file) {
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
const RUIDO_RE = /pagamento\s+(da\s+fatura|efetuado|recebido)|obrigado\s+pelo\s+pagamento|pag\s+boleto|total\s+da\s+fatura\s+anterior|^saldo\s+anterior|^(total|subtotal|saldo|limite|encargos|juros|iof|anuidade|multa)/i;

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

export function parseInvoiceLines(lines) {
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
      dateStr,
      description,
      value,
      parcelaAtual,
      parcelaTotal,
      secao,
    });
  }
  return candidates;
}

/**
 * Estornos de PCV (parcelamento de compra à vista): linhas com valor negativo cuja
 * descrição traz "PCV". Servem para identificar a compra original que foi parcelada.
 */
export function parseInvoiceReversals(lines) {
  const out = [];
  for (const raw of lines) {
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
  for (const raw of lines) {
    const m = raw.trim().match(LINE_RE);
    if (!m) continue;
    const [, dateStr, descRaw, valueStr] = m;
    const value = parseFloat(valueStr.replace(/\./g, '').replace(',', '.'));
    if (!(value < 0)) continue;
    if (/pcv|pgto|pagto|pagamento|saldo/i.test(descRaw)) continue;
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

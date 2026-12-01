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

const LINE_RE = /^(\d{2}\/\d{2})(?:\/\d{2,4})?\s+(.+?)\s+R?\$?\s*(-?\d{1,3}(?:\.\d{3})*,\d{2})\s*-?$/;
const RUIDO_RE = /^(total|subtotal|saldo|limite|encargos|juros|iof|anuidade|multa|pagamento\s+efetuado|saldo\s+anterior|valor\s+total|fatura\s+anterior)/i;

/**
 * Varre as linhas de texto da fatura e extrai candidatos a lançamento.
 * Cada linha precisa começar com uma data (dd/mm) e terminar com um valor
 * em formato brasileiro (1.234,56). Dentro da descrição, procura um padrão
 * "NN/NN" (ex: "02/10") que indique parcela atual/total.
 */
export function parseInvoiceLines(lines) {
  const candidates = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (RUIDO_RE.test(line)) continue;
    const m = line.match(LINE_RE);
    if (!m) continue;
    const [, dateStr, descRaw, valueStr] = m;
    const value = parseFloat(valueStr.replace(/\./g, '').replace(',', '.'));
    if (!value || value <= 0) continue;

    let description = descRaw.trim();
    let parcelaAtual = null, parcelaTotal = null;
    const instMatch = description.match(/(\d{1,2})\s*\/\s*(\d{1,2})(?!\d)/);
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
    });
  }
  return candidates;
}

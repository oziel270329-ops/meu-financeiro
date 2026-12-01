// ===== CONSTANTES =====
export const MESES = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
export const CAT_FIXA = ['Moradia','Financiamento','Assinatura','Educação','Saúde','Transporte','Seguro','Utilidades','Telefonia/Internet','Pensão','Doações','Compras Parceladas','Vestuário','Crediário/Loja','Móveis/Eletrodomésticos','Empréstimo','Outros'];
export const CAT_GASTO = ['Alimentação','Mercado','Combustível','Farmácia','Cuidados Pessoais','Vestuário','Transporte','Lazer','Saúde','Casa','Educação','Assinaturas','Pets','Presentes','Viagem','Compras','Outros'];
export const CAT_ENTRADA = ['Salário','Freelance','Investimentos','Reembolso','Outros'];
export const CAT_INVEST = ['Reserva de emergência','Renda fixa','Ações/Fundos','Tesouro Direto','Outros'];
// Categorias de contas fixas que são despesas permanentes (não "dívidas" a eliminar)
export const CAT_FIXA_NAO_QUITAVEL = ['Moradia', 'Utilidades', 'Telefonia/Internet', 'Doações'];

// ===== FORMATAÇÃO =====
export function brl(v) {
  return (v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}
export function brlInt(v) {
  return 'R$ ' + Math.round(v || 0).toLocaleString('pt-BR');
}

// ===== MESES (formato "YYYY-MM") =====
export function ymNow() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}
export function ymLabel(ym) {
  const [y, m] = ym.split('-').map(Number);
  return MESES[m - 1] + '/' + String(y).slice(2);
}
export function ymFull(ym) {
  const [y, m] = ym.split('-').map(Number);
  return MESES[m - 1] + ' de ' + y;
}
export function ymAdd(ym, n) {
  let [y, m] = ym.split('-').map(Number);
  m += n;
  y += Math.floor((m - 1) / 12);
  m = ((m - 1) % 12 + 12) % 12 + 1;
  return y + '-' + String(m).padStart(2, '0');
}
export function ymDiff(a, b) {
  const [ya, ma] = a.split('-').map(Number);
  const [yb, mb] = b.split('-').map(Number);
  return (ya - yb) * 12 + (ma - mb);
}

// ===== CÁLCULOS DE CONTAS FIXAS =====
export function fixedDebtsForMonth(recurringDebts, ym) {
  return recurringDebts.filter(
    d => d.startMonth <= ym && (!d.endMonth || d.endMonth >= ym) && !(d.paidOffMonth && ym >= d.paidOffMonth)
  );
}
export function fixedAmountForMonth(d, ym) {
  const o = d.overrides && d.overrides[ym];
  return o && o.amount != null ? Number(o.amount) : Number(d.amount);
}
export function fixedPaidForMonth(d, ym) {
  return !!(d.overrides && d.overrides[ym] && d.overrides[ym].paid);
}
export function fixedTotalForMonth(recurringDebts, ym) {
  return fixedDebtsForMonth(recurringDebts, ym).reduce((s, d) => s + fixedAmountForMonth(d, ym), 0);
}
export function remainingBalanceFixed(d, refMonth) {
  if (d.paidOffMonth) return 0;
  if (!d.endMonth) return null;
  const now = refMonth || ymNow();
  let bal = 0, ym = d.startMonth > now ? d.startMonth : now;
  while (ym <= d.endMonth) { bal += fixedAmountForMonth(d, ym); ym = ymAdd(ym, 1); }
  return bal;
}
export function monthsRemainingFixed(d, refMonth) {
  if (d.paidOffMonth) return 0;
  if (!d.endMonth) return null;
  const now = refMonth || ymNow();
  const start = d.startMonth > now ? d.startMonth : now;
  return Math.max(0, ymDiff(d.endMonth, start) + 1);
}

// ===== CÁLCULOS DE COMPRAS NO CARTÃO =====
export function installmentValue(p, idx) {
  const base = Math.floor((p.totalAmount / p.installments) * 100) / 100;
  const last = Math.round((p.totalAmount - base * (p.installments - 1)) * 100) / 100;
  return idx === p.installments - 1 ? last : base;
}
export function purchaseAmountForMonth(p, ym) {
  if (p.paidOffMonth && ym >= p.paidOffMonth) return 0;
  if (p.recurring) {
    return ym >= p.firstMonth && (!p.endMonth || ym <= p.endMonth) ? Number(p.totalAmount) : 0;
  }
  const idx = ymDiff(ym, p.firstMonth);
  return idx >= 0 && idx < p.installments ? installmentValue(p, idx) : 0;
}
export function cardInvoiceForMonth(purchases, cardId, ym) {
  return purchases.filter(p => p.cardId === cardId).reduce((s, p) => s + purchaseAmountForMonth(p, ym), 0);
}
export function allCardsTotalForMonth(cards, purchases, ym) {
  return cards.reduce((s, c) => s + cardInvoiceForMonth(purchases, c.id, ym), 0);
}
export function isInvoicePaid(card, ym) {
  return !!(card && card.paidMonths && card.paidMonths[ym]);
}
export function remainingBalancePurchase(p, card, refMonth) {
  if (p.paidOffMonth) return 0;
  const now = refMonth || ymNow();
  const skip = ym => isInvoicePaid(card, ym);
  if (p.recurring) {
    if (!p.endMonth) return null;
    let bal = 0, ym = p.firstMonth > now ? p.firstMonth : now;
    while (ym <= p.endMonth) { if (!skip(ym)) bal += purchaseAmountForMonth(p, ym); ym = ymAdd(ym, 1); }
    return bal;
  }
  let bal = 0;
  for (let i = 0; i < p.installments; i++) {
    const ym = ymAdd(p.firstMonth, i);
    if (ym >= now && !skip(ym)) bal += purchaseAmountForMonth(p, ym);
  }
  return bal;
}
export function monthsRemainingPurchase(p, refMonth) {
  const now = refMonth || ymNow();
  if (p.paidOffMonth) return 0;
  if (p.recurring) {
    if (!p.endMonth) return null;
    const start = p.firstMonth > now ? p.firstMonth : now;
    return Math.max(0, ymDiff(p.endMonth, start) + 1);
  }
  const lastMonth = ymAdd(p.firstMonth, p.installments - 1);
  const start = p.firstMonth > now ? p.firstMonth : now;
  return Math.max(0, ymDiff(lastMonth, start) + 1);
}

// ===== ENTRADAS / GASTOS / INVESTIMENTOS =====
export function forMonth(list, ym) {
  return list.filter(i => i.month === ym);
}
export function totalForMonth(list, ym) {
  return forMonth(list, ym).reduce((s, i) => s + Number(i.amount), 0);
}
export function investGoalForMonth(incomes, investGoalPct, ym) {
  return totalForMonth(incomes, ym) * ((investGoalPct || 0) / 100);
}

// ===== TOTAIS GERAIS =====
export function monthGrandTotal(recurringDebts, cards, purchases, expenses, ym) {
  return (
    fixedTotalForMonth(recurringDebts, ym) +
    allCardsTotalForMonth(cards, purchases, ym) +
    totalForMonth(expenses, ym)
  );
}
export function totalOutstandingDebt(recurringDebts, purchases, cards = []) {
  let total = 0;
  const cardMap = {};
  cards.forEach(c => { cardMap[c.id] = c; });
  purchases.forEach(p => { const b = remainingBalancePurchase(p, cardMap[p.cardId]); if (b) total += b; });
  recurringDebts.forEach(d => { const b = remainingBalanceFixed(d); if (b) total += b; });
  return total;
}

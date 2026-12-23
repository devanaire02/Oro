/* ================= Year by year: past years' money in and out, then the years ahead as layers =================
   The years ahead are the Shares page's three. After June's pay day those start next year, so this year comes first as
   well (Deejay, Dec 23: "show the rest of this year"). This year blends what came in and went out so far with the rest
   of the year projected; nothing already received is projected again. Layers, each with a switch:
   scheduled money in (pay), the yearly bonus, share payments from awards held and hoped for, and spending. The bonus and
   share payments belong to the shares' owner, so the whose-money menu leaves them out when it leaves that person out. */
const YEARLY_LAYERS = ['income', 'bonus', 'held', 'hoped', 'spending'];

/* Money out over the last 12 whole months, under the whose-money menu. */
function spendingBase(now = today()) {
  const mk = now.slice(0, 7);
  return round2(flowSummary(lensed(txInRange(`${addMonths(mk, -12)}-01`, monthEnd(addMonths(mk, -1))))).spending);
}

/* A past calendar year from its transactions. `shares` is what was typed on the Shares page as paid that year: it is
   already inside the money in, so it is shown for reference and never added. */
function yearPast(year, now = today()) {
  const txs = lensed(txInRange(`${year}-01-01`, `${year}-12-31`)), f = flowSummary(txs);
  const first = txs.reduce((m, t) => (t.date < m ? t.date : m), '9999-99-99'), S = state.shares;
  const shares = inLens(S.owner) ? round2(sum(S.payments.filter(p => yearOfISO(p.date) === year).map(p => Number(p.amount) || 0))) : 0;
  return { year, income: round2(f.income), spending: round2(f.spending), net: round2(f.income - f.spending), partial: year >= yearOfISO(now) || first > `${year}-01-31`, shares };
}

/* One of the next three years. Each layer is rounded on its own; a layer that is switched off is 0. */
function yearAhead(year, now = today()) {
  const Y = state.yearly, on = Y.layers, S = state.shares, cur = yearOfISO(now), owner = inLens(S.owner);
  const from = year === cur ? addDays(now, 1) : `${year}-01-01`, to = `${year}-12-31`;
  const income = on.income ? round2(sum(state.recurring.filter(r => Number(r.amount) > 0 && recurringInLens(r) && !Y.skip[r.id]).map(r => Number(r.amount) * occurrences(r, from, to).length))) : 0;
  const rate = shareTaxRate(S, year), bAmt = shareNum(Y.bonus.byYear?.[year]) ?? shareNum(Y.bonus.amount) ?? 0;
  const bDate = `${year}-${pad2(Math.min(12, Math.max(1, Math.round(Number(Y.bonus.month) || 12))))}-15`;
  const bonus = on.bonus && owner && bDate > now ? round2(Math.max(0, bAmt) * (1 - rate)) : 0;
  const sy = owner ? shareYear(year, S, now, rate, { after: now }) : null;
  const held = on.held && sy ? round2(sy.heldNet) : 0, hoped = on.hoped && sy ? round2(sy.hopedNet) : 0;
  const base = shareNum(Y.spending) ?? spendingBase(now) * Math.pow(1 + (shareNum(state.plan?.inflation) ?? 0) / 100, year - cur);
  const part = year === cur ? daysBetween(now, to) / daysBetween(`${year - 1}-12-31`, to) : 1;
  const spending = on.spending ? round2(Math.max(0, base) * part) : 0;
  const a = year === cur ? flowSummary(lensed(txInRange(`${year}-01-01`, now))) : null;
  const actual = a ? { income: round2(a.income), spending: round2(a.spending) } : null;
  const moneyIn = round2((actual?.income || 0) + income + bonus + held + hoped), moneyOut = round2((actual?.spending || 0) + spending);
  return { year, actual, layers: { income, bonus, held, hoped, spending }, moneyIn, moneyOut, left: round2(moneyIn - moneyOut) };
}

function yearByYear(now = today()) {
  const win = shareWindow(state.shares, now), cur = yearOfISO(now), aheadYears = win[0] > cur ? [cur, ...win] : win;
  const years = [...new Set(state.transactions.map(t => yearOfISO(t.date)).filter(y => Number.isFinite(y) && y < aheadYears[0]))].sort((a, b) => a - b);
  const ahead = aheadYears.map(y => yearAhead(y, now)), drops = [];
  for (let i = 1; i < ahead.length; i++) {   // a drop: less money coming in than the year before (not spending growing with inflation)
    const change = round2(ahead[i].left - ahead[i - 1].left);
    if (round2(ahead[i].moneyIn - ahead[i - 1].moneyIn) < 0 && change < 0) drops.push({ year: ahead[i].year, change });
  }
  return { past: years.map(y => yearPast(y, now)), ahead, drops };
}

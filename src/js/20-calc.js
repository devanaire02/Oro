/* ---------- memo (cleared on every commit/render) ---------- */
let MEMO = {};
function invalidate() { MEMO = {}; }
function memo(key, fn) { if (!(key in MEMO)) MEMO[key] = fn(); return MEMO[key]; }

/* ---------- transactions: splits ---------- */
/* A transaction with splits contributes one line per split; otherwise itself. */
function txLines(t) {
  if (t.splits && t.splits.length) return t.splits.map(s => ({ date: t.date, accountId: t.accountId, amount: Number(s.amount) || 0, categoryId: s.categoryId || null, parent: t }));
  return [{ date: t.date, accountId: t.accountId, amount: t.amount, categoryId: t.categoryId || null, parent: t }];
}
const isUncat = t => (t.splits && t.splits.length) ? t.splits.some(s => !s.categoryId) : !t.categoryId;
const isSplit = t => !!(t.splits && t.splits.length);
function txHasCat(t, id) { return isSplit(t) ? t.splits.some(s => s.categoryId === id) : t.categoryId === id; }

/* ---------- account values ---------- */
const holdingsFor = accId => state.holdings.filter(h => h.accountId === accId);
const holdingValue = h => round2((Number(h.shares) || 0) * (Number(h.price) || 0));
const isLiability = a => ACCOUNT_TYPES[a.type]?.side === 'liability';
function txByAccount(id) {
  return memo('txacct', () => groupBy(state.transactions, t => t.accountId))[id] || [];
}
/* Ledger accounts: balance = anchor ± everything after the anchor date (or before, for past dates). */
function ledgerBalance(a, asOf = '9999-12-31') {
  const anchor = Number(a.anchorBalance ?? a.balance) || 0, ad = a.anchorDate || a.balanceDate || '0000-00-00';
  let flow = 0;
  for (const t of txByAccount(a.id)) {
    if (t.date > ad && t.date <= asOf) flow += t.amount;
    else if (t.date > asOf && t.date <= ad) flow -= t.amount;
  }
  return round2(isLiability(a) ? anchor - flow : anchor + flow);
}
function accountValue(a) {
  const hs = holdingsFor(a.id);
  if (hs.length) return round2(sum(hs.map(holdingValue)) + (Number(a.cash) || 0));
  if (a.ledger) return ledgerBalance(a);
  if (isTrackedLoan(a)) return loanTrack(a).balance;   // statement balance less principal paid since (26-loans.js)
  return round2(Number(a.balance) || 0);
}
function accountAsOf(a) {
  const hs = holdingsFor(a.id);
  if (hs.length) return hs.map(h => h.priceDate || '').sort()[0] || a.balanceDate;
  if (isTrackedLoan(a)) return loanTrack(a).last;
  if (a.ledger) { const last = txByAccount(a.id).reduce((m, t) => t.date > m ? t.date : m, ''); const ad = a.anchorDate || a.balanceDate || ''; return last > ad ? last : ad; }
  return a.balanceDate;
}
/* Net worth is your estate's: accounts owned by children, irrevocable trusts, charities or others are counted apart
   (t.outEstate). With useLens, only the owners the whose-money menu shows; picking one child shows their own. */
function nwIncludes(a, useLens) {
  if (!useLens || !lensActive()) return acctInEstate(a);
  if (!inLens(a.owner)) return false;
  return lensSingleOut() || acctInEstate(a);
}
function totals(useLens = false) {
  return memo('totals' + (useLens ? ':' + UI.lens : ''), () => {
    const t = { assets: 0, liabilities: 0, cash: 0, invest: 0, illiquid: 0, debt: 0, outEstate: 0, outAccounts: 0 };
    for (const a of activeAccounts()) {
      if (useLens && !inLens(a.owner)) continue;
      const v = accountValue(a), b = ACCOUNT_TYPES[a.type]?.bucket || 'illiquid';
      if (!nwIncludes(a, useLens)) { t.outEstate += isLiability(a) ? -v : v; t.outAccounts++; continue; }
      t[b] += v;
      if (isLiability(a)) t.liabilities += v; else t.assets += v;
    }
    t.netWorth = round2(t.assets - t.liabilities);
    t.liquid = round2(t.cash + t.invest);
    t.outEstate = round2(t.outEstate);
    return t;
  });
}
function nwSnapshotSum(s, useLens) {
  let tot = 0;
  for (const [id, v] of Object.entries(s)) {
    const a = acctById(id);
    if (a ? nwIncludes(a, useLens) : !(useLens && lensActive())) tot += v;   // an account since deleted counts in the household history
  }
  return round2(tot);
}
function netWorthSeries(useLens = false) { return Object.keys(state.snapshots).sort().map(mk => ({ x: mk, y: nwSnapshotSum(state.snapshots[mk], useLens) })); }
function snapshotNW(mk, useLens = false) { const s = state.snapshots[mk]; return s ? nwSnapshotSum(s, useLens) : null; }

/* ---------- rules ---------- */
/* A rule matches on payee text and, optionally, the amount (exactly, between, more or less than), the direction
   (money in or out) and the account. Conditions it doesn't set don't matter. */
const ruleHasConds = r => !!(r.dir || r.acct || r.amt?.op);
const ruleWeight = r => (r.amt?.op ? 2 : 0) + (r.dir ? 1 : 0) + (r.acct ? 1 : 0);
function ruleMatches(r, payee, t) {
  const text = String(r.text || '').toUpperCase().trim(), conds = ruleHasConds(r);
  if (!text && !conds) return false;
  if (text && !(normPayee(payee).includes(normPayee(text) || text) || String(payee || '').toUpperCase().includes(text) || ruleWordsInOrder(text, payee))) return false;
  if (!conds) return true;
  if (!t) return false;
  const amt = Number(t.amount) || 0, v = Math.abs(amt);
  if (r.dir === 'in' && !(amt > 0)) return false;
  if (r.dir === 'out' && !(amt < 0)) return false;
  if (r.acct && t.accountId !== r.acct) return false;
  if (r.amt?.op) {
    const a = Number(r.amt.a) || 0, b = Number(r.amt.b) || 0;
    if (r.amt.op === 'eq' && Math.abs(v - a) > 0.005) return false;
    if (r.amt.op === 'between' && (v < Math.min(a, b) - 0.005 || v > Math.max(a, b) + 0.005)) return false;
    if (r.amt.op === 'gt' && !(v > a + 0.005)) return false;
    if (r.amt.op === 'lt' && !(v < a - 0.005)) return false;
  }
  return true;
}
/* A rule of several words also matches when they appear in that order with other words between, so "ZELLE PAYMENT LESTER
   WASIL" catches "Zelle payment to Lester Wasil JPM99…" and "COSTCO GAS" catches "COSTCO WHSE GAS #123". */
function ruleWordsInOrder(text, payee) {
  const want = normPayee(text).split(' ').filter(Boolean);
  if (want.length < 2) return false;
  let i = 0;
  for (const w of normPayee(payee).split(' ')) if (i < want.length && (w === want[i] || (want[i].length >= 3 && w.startsWith(want[i])))) i++;
  return i === want.length;
}
/* The most specific matching rule wins (amount beats direction or account beats text only); ties go to the one listed first. */
function matchRule(payee, t) {
  let best = null;
  for (const r of state.rules) if (ruleMatches(r, payee, t) && (!best || ruleWeight(r) > ruleWeight(best))) best = r;
  return best;
}
/* "exactly $500.00 · money in · Chase checking" */
function ruleCondText(r) {
  const m = n => money(Number(n) || 0);
  const a = r.amt?.op === 'eq' ? `exactly ${m(r.amt.a)}` : r.amt?.op === 'between' ? `${m(Math.min(r.amt.a, r.amt.b))} to ${m(Math.max(r.amt.a, r.amt.b))}` : r.amt?.op === 'gt' ? `more than ${m(r.amt.a)}` : r.amt?.op === 'lt' ? `less than ${m(r.amt.a)}` : '';
  return [a, r.dir === 'in' ? 'money in' : r.dir === 'out' ? 'money out' : '', r.acct ? (acctById(r.acct)?.name || 'an account that was removed') : ''].filter(Boolean).join(' · ');
}

/* ---------- flows ---------- */
function txInMonth(mk) { return memo('m:' + mk, () => state.transactions.filter(t => t.date.startsWith(mk))); }
function txInRange(from, to) { return memo(`r:${from}:${to}`, () => state.transactions.filter(t => t.date >= from && t.date <= to)); }
function flowSummary(txs) {
  let income = 0, spending = 0, uncategorized = 0;
  for (const t of txs) {
    if (isUncat(t)) uncategorized++;
    for (const l of txLines(t)) {
      const c = catById(l.categoryId);
      if (!c) { if (l.amount < 0) spending += -l.amount; else income += l.amount; continue; }
      if (c.kind === 'transfer') continue;
      if (c.kind === 'income') income += l.amount; else spending += -l.amount;
    }
  }
  const net = income - spending;
  return { income: round2(income), spending: round2(spending), net: round2(net), rate: income > 0 ? net / income : NaN, uncategorized };
}
/* Category → actual (spending positive for expense categories, income positive for income). Lines with no category
   are kept apart by direction, the way flowSummary counts them: purchases add up under '_none' and money in under
   '_in' (both positive), so a deposit waiting for a category never hides uncategorized spending. */
function categoryActuals(txs) {
  const m = {};
  for (const t of txs) for (const l of txLines(t)) {
    const c = catById(l.categoryId);
    if (c?.kind === 'transfer') continue;
    const id = c ? c.id : l.amount > 0 ? '_in' : '_none';
    m[id] = (m[id] || 0) + (!c ? Math.abs(l.amount) : c.kind === 'income' ? l.amount : -l.amount);
  }
  for (const k in m) m[k] = round2(m[k]);
  return m;
}
const monthActuals = mk => memo('a:' + mk, () => categoryActuals(txInMonth(mk)));
const rangeActuals = (from, to) => memo(`ra:${from}:${to}`, () => categoryActuals(txInRange(from, to)));
function trailingAvg(catId, mk, n = 3) { let s = 0; for (let i = 1; i <= n; i++) s += monthActuals(addMonths(mk, -i))[catId] || 0; return round2(s / n); }
function firstTxMonth() { return memo('first', () => state.transactions.reduce((m, t) => t.date < m ? t.date : m, '9999').slice(0, 7)); }

/* Budget figures for a category in a month. Rollover categories carry unspent (or overspent) amounts forward. */
function budgetView(c, mk) {
  const yr = mk.slice(0, 4), m = +mk.slice(5);
  if (c.period === 'year') {
    const ytd = rangeActuals(`${yr}-01-01`, monthEnd(mk))[c.id] || 0;
    return { budget: c.budget || 0, actual: ytd, label: 'this year', period: 'year', monthShare: (c.budget || 0) / 12 * m, available: (c.budget || 0) - ytd };
  }
  const act = monthActuals(mk)[c.id] || 0;
  let carry = 0;
  if (c.rollover && c.kind === 'expense') {
    const start = c.rolloverStart || firstTxMonth();
    for (let k = start; k < mk; k = addMonths(k, 1)) carry += (c.budget || 0) - (monthActuals(k)[c.id] || 0);
  }
  return { budget: c.budget || 0, actual: act, label: 'this month', period: 'month', carry: round2(carry), available: round2((c.budget || 0) + carry - act) };
}

/* ---------- rental property ---------- */
function rentalPnL(group, from, to) {
  const out = { income: 0, opex: 0, debt: 0 };
  for (const t of txInRange(from, to)) for (const l of txLines(t)) {
    const c = catById(l.categoryId);
    if (!c || c.group !== group || !c.rental) continue;
    if (c.rental === 'income') out.income += l.amount; else out[c.rental] += -l.amount;
  }
  out.noi = round2(out.income - out.opex);
  out.cashFlow = round2(out.noi - out.debt);
  for (const k of ['income', 'opex', 'debt']) out[k] = round2(out[k]);
  return out;
}

/* ---------- allocation ---------- */
function allocation(accts) {
  const m = {};
  const add = (k, v) => { if (v) m[k] = (m[k] || 0) + v; };
  for (const a of accts || activeAccounts().filter(acctInEstate)) {
    if (isLiability(a)) continue;
    const hs = holdingsFor(a.id);
    if (hs.length) { hs.forEach(h => add(h.assetClass || 'Unclassified', holdingValue(h))); add('Cash', Number(a.cash) || 0); }
    else add(ACCOUNT_TYPES[a.type]?.cls || a.assetClass || 'Unclassified', accountValue(a));
  }
  const total = sum(Object.values(m));
  return { total, rows: [...ASSET_CLASSES, 'Unclassified'].filter(k => m[k]).map(k => ({ cls: k, value: round2(m[k]), share: total ? m[k] / total : 0 })) };
}
function investableAllocation(includePrivate = true, accts) {
  const m = {};
  for (const a of accts || activeAccounts().filter(acctInEstate)) {
    const b = ACCOUNT_TYPES[a.type]?.bucket;
    if (b !== 'invest' && !(includePrivate && a.type === 'private')) continue;
    const hs = holdingsFor(a.id);
    if (hs.length) { hs.forEach(h => { const k = h.assetClass || 'Unclassified'; m[k] = (m[k] || 0) + holdingValue(h); }); if (a.cash) m.Cash = (m.Cash || 0) + Number(a.cash); }
    else { const k = ACCOUNT_TYPES[a.type]?.cls || a.assetClass || 'Unclassified'; m[k] = (m[k] || 0) + accountValue(a); }
  }
  return m;
}

/* ---------- recurring + forecast ---------- */
/* The next date for something that repeats. A day a shorter month doesn't have falls on that month's last day and goes
   back to its own day afterwards (the 31st: Jan 31, Feb 28, Mar 31), so `day` is the day of the month it started on. */
/* Twice a month is the 15th and the last day of the month (Deejay's choice, Nov 12, 2026) whenever the schedule sits on
   the 15th, on the 30th or 31st, or on a month's last day. Any other day pairs with the day 15 later: the 1st and 16th,
   the 5th and 20th. semiDay gives the day such a schedule is counted from (15 = the 15th and the last day). */
const semiDay = iso => { const d = +iso.slice(8); return d === 15 || d >= 30 || iso === monthEnd(iso.slice(0, 7)) ? 15 : d; };
const scheduleDay = (iso, freq) => (freq === 'semimonthly' ? semiDay(iso) : +iso.slice(8));
function nextOccurrence(date, freq, day = scheduleDay(date, freq)) {
  const [y, m, d] = date.split('-').map(Number);
  const on = (months, dd) => { const k = addMonths(`${y}-${pad2(m)}`, months); return `${k}-${pad2(Math.min(dd, +monthEnd(k).slice(8)))}`; };
  switch (freq) {
    case 'weekly': return addDays(date, 7);
    case 'biweekly': return addDays(date, 14);
    case 'semimonthly': {
      if (day === 15) return d === 15 ? monthEnd(`${y}-${pad2(m)}`) : on(1, 15);   // the 15th, the last day, the 15th…
      const lo = day < 15 ? day : day - 15; return d === lo ? on(0, lo + 15) : on(1, lo);
    }
    case 'quarterly': return on(3, day);
    case 'semiannual': return on(6, day);
    case 'annual': return on(12, day);
    default: return on(1, day);
  }
}
function occurrences(r, from, to) {
  const out = []; let d = r.nextDate, guard = 0;
  const day = d ? scheduleDay(d, r.freq) : 0;
  while (d && d < from && guard++ < 800) d = nextOccurrence(d, r.freq, day);
  while (d && d <= to && guard++ < 1600) { out.push(d); d = nextOccurrence(d, r.freq, day); }
  return out;
}
function forecastAccounts(useLens = false) { return (useLens ? lensAccounts() : activeAccounts()).filter(a => a.forecast ?? ACCOUNT_TYPES[a.type]?.forecast); }
/* A bill or paycheck belongs to its account's owner; one with no account is household (joint) money */
const recurringInLens = r => inLens(r.accountId ? acctById(r.accountId)?.owner || 'joint' : 'joint');
function forecast(days = 90, useLens = false) {
  return memo('fc:' + days + (useLens ? ':' + UI.lens : ''), () => {
    const start = today(), end = addDays(start, days);
    const startBal = round2(sum(forecastAccounts(useLens).map(accountValue)));
    const events = [];
    for (const r of state.recurring) if (!useLens || recurringInLens(r)) for (const d of occurrences(r, addDays(start, 1), end)) events.push({ date: d, amount: Number(r.amount) || 0, name: r.name, id: r.id });
    events.push(...shareCashEvents(addDays(start, 1), end, useLens));   // only when switched on, on Shares
    events.sort((a, b) => a.date.localeCompare(b.date));
    const series = []; let bal = startBal, i = 0, low = { y: startBal, x: start };
    for (let k = 0; k <= days; k++) {
      const day = addDays(start, k);
      while (i < events.length && events[i].date === day) bal += events[i++].amount;
      series.push({ x: day, y: round2(bal) });
      if (bal < low.y) low = { x: day, y: round2(bal) };
    }
    return { startBal, series, events, low, end: round2(bal) };
  });
}
function upcoming(days = 14, useLens = false) {
  const from = today(), to = addDays(from, days), out = [];
  for (const r of state.recurring) if (!useLens || recurringInLens(r)) for (const d of occurrences(r, from, to)) out.push({ date: d, name: r.name, amount: Number(r.amount) || 0, id: r.id });
  for (const e of shareCashEvents(from, to, useLens)) out.push({ date: e.date, name: e.name, amount: e.amount, id: e.id, share: true });
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/* Repeating charges: same payee, ≥3 of the last 4 months, steady amount. */
function detectRepeating() {
  return memo('rep', () => {
    const since = `${addMonths(thisMonth(), -4)}-01`;
    const all = {};
    for (const t of state.transactions) {
      if (t.amount >= 0 || isTransferCat(t.categoryId)) continue;
      const k = normPayee(t.payee); if (!k) continue;
      (all[k] = all[k] || []).push(t);
    }
    const known = state.recurring.map(r => normPayee(r.name));
    const out = [];
    for (const [k, everything] of Object.entries(all)) {
      const list = everything.filter(t => t.date >= since);
      const months = new Set(list.map(t => monthKey(t.date)));
      if (months.size < 3) continue;
      const perMonth = [...months].map(m => -sum(list.filter(t => t.date.startsWith(m)).map(t => t.amount)));
      if (Math.max(...[...months].map(m => list.filter(t => t.date.startsWith(m)).length)) > 1) continue;
      const avg = sum(perMonth) / perMonth.length;
      const sd = Math.sqrt(sum(perMonth.map(v => (v - avg) ** 2)) / perMonth.length);
      if (avg <= 0 || sd / avg > 0.12) continue;
      list.sort((a, b) => b.date.localeCompare(a.date));
      const last = list[0], firstSeen = everything.map(t => t.date).sort()[0], acct = acctById(last.accountId);
      const fromCash = !!acct && !!(acct.forecast ?? ACCOUNT_TYPES[acct.type]?.forecast);
      const tracked = known.some(n => n && (k.includes(n) || n.includes(k))) || state.recurring.some(r => r.categoryId === last.categoryId && Math.abs(Math.abs(r.amount) - avg) / avg < 0.06);
      out.push({ key: k, payee: last.payee, monthly: round2(avg), lastDate: last.date, categoryId: last.categoryId, accountId: last.accountId, firstSeen, isNew: daysBetween(firstSeen, today()) <= 150, fromCash, tracked });
    }
    return out.sort((a, b) => b.monthly - a.monthly);
  });
}

/* ---------- goals ---------- */
function goalProgress(g) {
  let current = Number(g.saved) || 0, source = 'Updated by hand';
  if (g.accountId && acctById(g.accountId)) { current = accountValue(acctById(g.accountId)); source = acctById(g.accountId).name; }
  else if (g.categoryId && catById(g.categoryId)) { const c = catById(g.categoryId); current = Math.max(0, budgetView(c, thisMonth()).available); source = `${c.name} budget`; }
  const target = Number(g.target) || 0;
  const monthsLeft = g.targetDate ? Math.max(0, monthsBetween(thisMonth(), g.targetDate.slice(0, 7))) : null;
  const remaining = Math.max(0, target - current);
  const needed = monthsLeft == null ? null : monthsLeft ? remaining / monthsLeft : remaining;
  const share = target ? clamp(current / target, 0, 1) : 0;
  let status = 'on';
  if (current >= target) status = 'done';
  else if (g.monthly != null && g.monthly !== '' && needed != null && Number(g.monthly) + 0.01 < needed) status = 'behind';
  const past = !!g.targetDate && g.targetDate.slice(0, 7) < thisMonth() && status !== 'done';
  if (past) status = 'behind';
  return { current: round2(current), target, remaining: round2(remaining), monthsLeft, needed: needed == null ? null : round2(needed), share, status, source, past };
}

/* ---------- attention items ---------- */
function attentionItems() {
  const items = [];
  if (isCompanion()) {
    const dev = deviceLabel();
    if (!SYNC.rec && state.accounts.length && !state.meta.sample) items.push({ tone: 'warn', text: `This ${dev} isn’t connected to your Mac’s data. Open it from iCloud Drive`, act: 'sync' });
    else if (SYNC.rec?.replaced) items.push({ tone: 'warn', text: `The data here no longer matches your Mac’s. Get the latest from iCloud Drive`, act: 'sync' });
    else if (SYNC.rec) {
      const n = syncPending().length;
      if (n) items.push({ tone: 'warn', text: `${changesWord(n)} on this ${dev} ${n === 1 ? 'isn’t' : 'aren’t'} on your Mac yet. Send ${n === 1 ? 'it' : 'them'}`, act: 'sync' });
      if (SYNC.rec.macSaved && daysBetween(SYNC.rec.macSaved.slice(0, 10), today()) >= 3) items.push({ tone: 'info', text: `Your Mac’s data here is from ${whenLabel(SYNC.rec.macSaved)}. Get the latest`, act: 'sync' });
    }
  }
  else if (!hasFolder() && !Store.handle && state.accounts.length && !state.meta.sample) items.push({ tone: 'warn', text: 'Your data only lives in this browser. Choose your Ọrọ̀ folder so it’s saved as files with daily backups', go: '#/data' });
  else if ((Store.dir || Store.handle) && Store.perm !== 'granted') items.push({ tone: 'warn', text: `Ọrọ̀ needs permission again to save to ${Store.fileName}`, go: '#/data' });
  const unc = state.transactions.filter(isUncat).length;
  if (unc) items.push({ tone: 'warn', text: `${unc} transaction${unc > 1 ? 's' : ''} need a category`, go: '#/transactions?cat=_none&m=all' });
  const stale = activeAccounts().filter(a => !holdingsFor(a.id).length && !a.ledger && !ACCOUNT_TYPES[a.type]?.kept && a.balanceDate && daysBetween(a.balanceDate, today()) > (state.settings.staleDays || 35));
  if (stale.length) items.push({ tone: 'info', text: `${stale.length} balance${stale.length > 1 ? 's are' : ' is'} more than ${state.settings.staleDays} days old`, go: '#/accounts?update=1' });
  const marks = state.holdings.filter(h => h.private && daysBetween(h.priceDate || '2000-01-01', today()) > 90);
  if (marks.length) items.push({ tone: 'info', text: `${marks.length} private holding${marks.length > 1 ? 's' : ''} last valued over 90 days ago`, go: '#/investments' });
  const nFlag = state.transactions.filter(t => t.flag).length;
  if (nFlag) items.push({ tone: 'warn', text: `${nFlag} flagged transaction${nFlag > 1 ? 's' : ''} to sort out`, go: '#/transactions?flag=1&m=all' });
  const mk = thisMonth();
  const over = state.categories.filter(c => c.kind === 'expense' && c.budget > 0).map(c => ({ c, v: budgetView(c, mk) })).filter(x => x.v.period === 'year' ? x.v.actual > x.v.budget * 1.0001 : x.v.available < -0.01);
  if (over.length) items.push({ tone: 'bad', k: 'off', text: `${over.length} categor${over.length > 1 ? 'ies are' : 'y is'} over budget: ${over.slice(0, 3).map(x => x.c.name).join(', ')}${over.length > 3 ? '…' : ''}`, go: '#/budget' });
  if (state.recurring.length && forecastAccounts().length) {
    const f = forecast(60);
    if (f.low.y < (state.settings.lowCash || 0)) items.push({ tone: 'bad', k: 'off', text: `Cash is projected to dip to ${money(f.low.y, { cents: false })} on ${dateLabel(f.low.x)}`, go: '#/cashflow' });
  }
  const conc = concentration();
  if (conc) items.push({ tone: 'info', text: `${conc.symbol} is ${pct(conc.share, 0)} of your investments`, go: '#/investments' });
  const behind = state.goals.filter(g => goalProgress(g).status === 'behind');
  if (behind.length) items.push({ tone: 'warn', k: 'off', text: `${behind.length} goal${behind.length > 1 ? 's are' : ' is'} behind pace: ${behind.map(g => g.name).slice(0, 2).join(', ')}`, go: '#/planning' });
  const lm = addMonths(mk, -1);
  if (state.transactions.some(t => t.date.startsWith(lm)) && !state.reviews[lm]?.completedAt) items.push({ tone: 'warn', text: `${MONTHS[+lm.slice(5) - 1]} hasn’t been reviewed yet`, go: `#/review?m=${lm}` });
  // each January: the year just ended, to look back over together
  if (mk.endsWith('-01')) { const y = +mk.slice(0, 4) - 1; if (state.transactions.some(t => t.date.startsWith(String(y))) && !state.reviews['y' + y]?.completedAt) items.push({ tone: 'info', text: `${y} is done. Look back over the year together`, act: 'our-year' }); }
  const rep = detectRepeating();
  const newSubs = rep.filter(d => d.isNew);
  if (newSubs.length) items.push({ tone: 'info', text: `New repeating charge${newSubs.length > 1 ? 's' : ''}: ${newSubs.slice(0, 2).map(d => `${d.payee} (${money(d.monthly)}/mo)`).join(', ')}`, go: '#/cashflow' });
  const untracked = rep.filter(d => d.fromCash && !d.tracked);
  if (untracked.length) items.push({ tone: 'info', text: `${untracked.length} bill${untracked.length > 1 ? 's' : ''} paid from checking ${untracked.length > 1 ? 'aren’t' : 'isn’t'} in your forecast`, go: '#/cashflow' });
  const unrec = activeAccounts().filter(a => a.ledger && (!a.reconciledThrough || daysBetween(a.reconciledThrough, today()) > 45) && txByAccount(a.id).length);
  if (unrec.length) items.push({ tone: 'info', text: `${unrec.length} account${unrec.length > 1 ? 's haven’t' : ' hasn’t'} been reconciled in over 45 days`, go: '#/accounts' });
  return items;
}
function concentration() {
  const inv = state.holdings.filter(h => h.assetClass !== 'Cash' && !/fund|index|etf|portfolio|trust/i.test(h.name || ''));
  const total = sum(activeAccounts().filter(a => ACCOUNT_TYPES[a.type]?.bucket === 'invest' || a.type === 'private').map(accountValue));
  if (!total) return null;
  const top = inv.map(h => ({ symbol: h.symbol, share: holdingValue(h) / total })).sort((a, b) => b.share - a.share)[0];
  return top && top.share >= 0.1 ? top : null;
}

/* ---------- repeating charges whose price changed ----------
   The same payee once a month, the same amount three times running, then a different amount the last time (by at least
   2% and 50 cents). Worked out from your own transactions; nothing is looked up. */
function priceChanges() {
  return memo('pricechg', () => {
    const since = `${addMonths(thisMonth(), -7)}-01`, by = {};
    for (const t of state.transactions) {
      if (t.amount >= 0 || t.date < since || isTransferCat(t.categoryId)) continue;
      const k = normPayee(t.payee); if (k) (by[k] = by[k] || []).push(t);
    }
    const out = [];
    for (const list of Object.values(by)) {
      if (list.length < 4 || new Set(list.map(t => monthKey(t.date))).size !== list.length) continue;   // once a month, four times or more
      list.sort((a, b) => a.date.localeCompare(b.date));
      const last = list[list.length - 1], before = list.slice(-4, -1).map(t => -t.amount), was = before[2], now = -last.amount;
      if (daysBetween(last.date, today()) > 45) continue;
      if (Math.max(...before) - Math.min(...before) > 0.011) continue;   // steady before
      if (Math.abs(now - was) < Math.max(0.5, was * 0.02)) continue;
      out.push({ payee: last.payee, was: round2(was), now: round2(now), date: last.date, id: last.id, accountId: last.accountId });
    }
    return out.sort((a, b) => Math.abs(b.now - b.was) - Math.abs(a.now - a.was));
  });
}

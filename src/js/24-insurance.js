/* ================= Insurance: what each policy would pay and costs, and its cash value =================
   Life insurance (term, group through work, whole, universal), disability and long-term care, in state.policies (whole
   items with ids, so they sync one by one). The page is 57-insurance.js.
   - In your estate when the owner is (you, your spouse, joint, a revocable trust); out when an irrevocable trust, a child,
     a charity or someone else owns it (inEstate, 50-ui.js). Disability and long-term care aren't part of the estate.
   - What a policy would pay is never counted in net worth. A whole or universal policy's cash value is: through an
     account Ọrọ̀ keeps for it (type lifeCash, id life-<policy id>, the same on every device; tidyPolicyAccounts).
   - Premiums are already spending (the Life and disability insurance category, pay stubs), so nothing here adds to cash
     flow; the cost a year is shown, not counted again. */
const INS_KINDS = { term: 'Term life', group: 'Group life through work', whole: 'Whole life', universal: 'Universal life', disability: 'Disability', ltc: 'Long-term care' };
const INS_SHORT = { ...INS_KINDS, group: 'Group life' };   // in a policy's name: "Group life on Alex"
const INS_LIFE = new Set(['term', 'group', 'whole', 'universal']);
const INS_CASH = new Set(['whole', 'universal']);          // can build cash value
const INS_ENDS = new Set(['term', 'universal', 'disability']);   // can have a year the coverage ends
const INS_SPAN_MAX = 40;
const insNum = v => (v === '' || v == null || !Number.isFinite(+v) ? null : +v);
const isLifePolicy = p => INS_LIFE.has(p?.kind);
const policies = () => (Array.isArray(state.policies) ? state.policies : []);

/* "Term life on Alex", or the name typed for it. `ms` is the household's members (a state not yet in use passes its own). */
function policyName(p, ms) {
  const typed = String(p?.name || '').trim();
  if (typed) return typed;
  const who = (ms || members()).find(m => m.id === p?.insured)?.name || 'someone';
  return `${INS_SHORT[p?.kind] || 'Policy'} on ${who}`;
}

/* A person's yearly pay for group life's "times pay": their regular paycheck from pay stubs times paychecks a year (this
   year's stubs, else last year's), else the pay typed on Taxes. { pay, from: 'stubs' | 'taxes' } or null. */
function basePayInfo(id, year) {
  for (const y of [year, year - 1]) {
    const j = stubYear(id, y)?.main;
    const per = j?.freq ? FREQ_PER_YEAR[j.freq] : null;
    if (j?.regular && per) { const g = stubLines(j.regular).gross; if (g > 0) return { pay: round2(g * per), from: 'stubs' }; }
  }
  const typed = insNum(state.tax?.household?.[year]?.people?.[id]?.gross);
  return typed > 0 ? { pay: typed, from: 'taxes' } : null;
}
const basePay = (id, year) => basePayInfo(id, year)?.pay ?? null;

/* Covered in `year`? A policy with an end year counts up to the year before it. */
const policyActive = (p, year) => !(INS_ENDS.has(p?.kind) && insNum(p.endYear) != null && year >= insNum(p.endYear));
/* What it would pay: life insurance its death benefit (less anything borrowed against it; group life at times pay uses the
   pay of `year`); disability and long-term care their monthly benefit. */
function policyPays(p, year) {
  if (!p) return 0;
  if (p.kind === 'group' && insNum(p.timesPay) > 0) return round2(insNum(p.timesPay) * (basePay(p.insured, year) || 0));
  const b = Math.max(0, insNum(p.benefit) || 0);
  return INS_CASH.has(p.kind) ? round2(Math.max(0, b - Math.max(0, insNum(p.loan) || 0))) : round2(b);
}
/* Its cash value less anything borrowed (whole and universal life), or null. */
function policyCash(p) {
  if (!INS_CASH.has(p?.kind) || insNum(p.cashValue) == null) return null;
  return round2(Math.max(0, insNum(p.cashValue) - Math.max(0, insNum(p.loan) || 0)));
}
const policyYearCost = p => round2(Math.max(0, insNum(p?.premium) || 0) * (FREQ_PER_YEAR[p?.freq] || 12));
const policyOwner = p => p?.owner || p?.insured || 'joint';
const policyInEstate = p => inEstate(policyOwner(p));

/* The household's coverage now: would pay (life, in force), in and out of your estate, cash value (in and out), cost a
   year (policies in force), and each insured person's life coverage, through work, disability and long-term care benefit
   a month and cost. */
function insuranceTotals(now) {
  const year = yearOfISO(now), t = { pays: 0, inEstate: 0, outEstate: 0, cash: 0, cashIn: 0, cashOut: 0, cost: 0, people: {} };
  for (const p of policies()) {
    const cash = policyCash(p), inside = policyInEstate(p);
    if (cash != null) { t.cash += cash; if (inside) t.cashIn += cash; else t.cashOut += cash; }   // counted while it's typed, as net worth counts its account, even after the coverage ends
    if (!policyActive(p, year)) continue;
    const who = t.people[p.insured] || (t.people[p.insured] = { life: 0, work: 0, dis: 0, ltc: 0, cost: 0 });
    const v = policyPays(p, year), c = policyYearCost(p);
    t.cost += c; who.cost += c;
    if (isLifePolicy(p)) { t.pays += v; if (inside) t.inEstate += v; else t.outEstate += v; who.life += v; if (p.kind === 'group') who.work += v; }
    else if (p.kind === 'disability') who.dis += v;
    else if (p.kind === 'ltc') who.ltc += v;
  }
  for (const k of ['pays', 'inEstate', 'outEstate', 'cash', 'cashIn', 'cashOut', 'cost']) t[k] = round2(t[k]);
  for (const w of Object.values(t.people)) for (const k of Object.keys(w)) w[k] = round2(w[k]);
  return t;
}
/* What life insurance would pay, by owner, in or out of your estate: { ownerId: amount } (Balance sheet). */
function lifeByOwner(now, inside) {
  const year = yearOfISO(now), out = {};
  for (const p of policies()) {
    if (!isLifePolicy(p) || !policyActive(p, year) || policyInEstate(p) !== inside) continue;
    const o = policyOwner(p); out[o] = round2((out[o] || 0) + policyPays(p, year));
  }
  return out;
}
/* Life insurance year by year, from this year to the year after the last one ends (at least ten years, at most forty):
   [{ year, own, work }]. Each policy keeps this year's amount (group life this year's pay). */
function insuranceYears(now) {
  const y0 = yearOfISO(now), life = policies().filter(isLifePolicy);
  const last = Math.max(0, ...life.filter(p => INS_ENDS.has(p.kind)).map(p => insNum(p.endYear) || 0));
  const y1 = Math.min(y0 + INS_SPAN_MAX - 1, Math.max(y0 + 9, last + 1));
  const amt = new Map(life.map(p => [p, policyPays(p, y0)]));
  const out = [];
  for (let y = y0; y <= y1; y++) {
    let own = 0, work = 0;
    for (const p of life) if (policyActive(p, y)) { if (p.kind === 'group') work += amt.get(p); else own += amt.get(p); }
    out.push({ year: y, own: round2(own), work: round2(work) });
  }
  return out;
}
/* Each year life insurance falls, by how much, and which policies end then: [{ year, less, ends: [names] }]. */
function insuranceDrops(now) {
  const Y = insuranceYears(now), out = [];
  for (let i = 1; i < Y.length; i++) {
    const less = round2(Y[i - 1].own + Y[i - 1].work - Y[i].own - Y[i].work);
    if (less > 0.005) out.push({ year: Y[i].year, less, ends: policies().filter(p => isLifePolicy(p) && insNum(p.endYear) === Y[i].year).map(p => policyName(p)) });
  }
  return out;
}

/* The accounts that carry cash value into net worth: one per whole or universal policy with a cash value, owned like the
   policy, worth its cash value less what's borrowed, dated as typed. Made, kept in step and taken away here: on every
   policy save and in migrate(). Runs the same on every device (same ids, same values), so the Mac and phone agree. */
function tidyPolicyAccounts(s) {
  if (!s || !Array.isArray(s.accounts)) return;
  const want = new Map();
  for (const p of Array.isArray(s.policies) ? s.policies : []) if (p && p.id && policyCash(p) != null) want.set(`life-${p.id}`, p);
  s.accounts = s.accounts.filter(a => a?.type !== 'lifeCash' || want.has(a.id));
  for (const [id, p] of want) {
    const rec = { name: `${policyName(p, s.settings?.members)}, cash value`, type: 'lifeCash', owner: policyOwner(p), institution: String(p.company || '').trim(),
      balance: policyCash(p), balanceDate: p.cashDate || null, ledger: false, policyId: p.id };
    const a = s.accounts.find(x => x.id === id);
    if (!a) { s.accounts.push({ id, ...rec }); continue; }
    for (const [k, v] of Object.entries(rec)) if (a[k] !== v) a[k] = v;
  }
}
/* The policy behind a cash value account. */
const policyOfAccount = a => (a?.type === 'lifeCash' ? policies().find(p => p.id === a.policyId) || null : null);
/* Who a policy can insure: the household's people, not Joint. */
function insurablePeople() { const ps = people().filter(m => m.id !== 'joint'); return ps.length ? ps : people(); }
/* A member taken out of the household: the policies they owned go to Joint, like their accounts, and one that insured
   them insures the first adult left (as the share awards do), so no policy or cash value account points at someone gone. */
function fixPolicyPeople(s, id) {
  const ms = s.settings?.members || [];
  const adult = ms.find(m => m.id !== 'joint' && (!m.role || m.role === 'adult'));
  for (const p of Array.isArray(s.policies) ? s.policies : []) {
    if (p.owner === id) p.owner = 'joint';
    if (p.insured === id) { p.insured = adult ? adult.id : 'joint'; if (!isLifePolicy(p)) p.owner = p.insured; }
  }
  tidyPolicyAccounts(s);
}

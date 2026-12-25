/* ================= Insurance: the household's coverage =================
   What each policy would pay and costs, whose estate it's in, and a whole or universal policy's cash value. The numbers
   come from 24-insurance.js. Premiums are already counted as spending; the death benefit is never in net worth. */
const insM0 = n => money(n, { cents: false });
const INS_ORDER = Object.keys(INS_KINDS);

VIEWS.insurance = () => {
  const now = today(), list = policies();
  const add = '<button class="btn primary" data-act="add-policy">Add a policy</button>';
  const head = pageHead('Insurance', 'What your coverage costs, what it would pay, and whose estate it’s in.', add);
  if (!list.length) return head + emptyState('No policies yet', 'Add each policy: life insurance (term, through work, whole or universal), disability or long-term care. Ọrọ̀ adds up what it would pay, what it costs and what’s in your estate.', add);
  const T = insuranceTotals(now);
  const kpi = (k, label, v, sub = '') => `<div data-k="${k}"><dt>${label}</dt><dd class="num">${insM0(v)}</dd>${sub ? `<span class="muted small">${sub}</span>` : ''}</div>`;
  return head + `<dl class="kpis ins-kpis">
      ${kpi('pays', 'Life insurance would pay', T.pays)}
      ${kpi('in', 'In your estate', T.inEstate)}
      ${kpi('out', 'Out of your estate', T.outEstate)}
      ${kpi('cash', 'Cash value', T.cash, T.cash ? `${insM0(T.cashIn)} counted in net worth` : '')}
      ${kpi('cost', 'Costs a year', T.cost)}
    </dl>` + insPeoplePanel(T) + insYearsPanel(now) + insListPanel(now) + insNotes();
};

/* Who's covered: each insured person's life insurance, through work, disability and long-term care, and cost a year. */
function insPeoplePanel(T) {
  const ids = Object.keys(T.people).sort((a, b) => members().findIndex(m => m.id === a) - members().findIndex(m => m.id === b));
  const row = (label, v) => `<div><dt>${label}</dt><dd class="num">${v}</dd></div>`;
  const cards = ids.map(id => {
    const w = T.people[id], name = members().find(m => m.id === id)?.name || 'Someone';
    return `<article class="ins-person" data-person="${esc(id)}"><h3><span class="person-dot" style="background:${memberColor(id)}"></span>${esc(name)}</h3><dl>
      ${row('Life insurance', insM0(w.life))}${w.work ? row('Through work', insM0(w.work)) : ''}
      ${w.dis ? row('Disability', `${insM0(w.dis)} a month`) : ''}${w.ltc ? row('Long-term care', `${insM0(w.ltc)} a month`) : ''}
      ${row('Costs a year', insM0(w.cost))}</dl></article>`;
  }).join('');
  return cards ? `<section class="panel ins-people"><header class="panel-head"><h2>Who’s covered</h2></header><div class="ins-people-grid">${cards}</div></section>` : '';
}

/* Life insurance by year, with each drop and why. Through work is striped: it may not last. */
function insYearsPanel(now) {
  if (!policies().some(isLifePolicy)) return '';
  const Y = insuranceYears(now), D = insuranceDrops(now), work = Y.some(r => r.work > 0);
  const series = [{ name: 'Your own policies', values: Y.map(r => r.own), color: 'var(--c1)' }];
  if (work) series.push({ name: 'Through work', values: Y.map(r => r.work), color: 'var(--c2)', soft: true });
  const ends = names => (names.length ? `${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]} end` : `${names[0]} ends`}.` : 'A policy ends.');
  return `<section class="panel ins-years">
    <header class="panel-head"><h2>Life insurance by year</h2></header>
    ${chartHost({ type: 'bars', stacked: true, h: 200, label: 'Life insurance by year', labels: Y.map(r => String(r.year)), series,
      tip: i => `<strong>${Y[i].year}</strong><br>${insM0(Y[i].own + Y[i].work)}${Y[i].work ? `<br><span class="muted">Through work ${insM0(Y[i].work)}</span>` : ''}` })}
    <p class="legend">${series.map(s => `<span>${legendKey(s)}${esc(s.name)}</span>`).join('')}</p>
    ${work ? '<p class="muted small">Through work is striped: it usually stops if you leave the job, though some plans let you keep it.</p>' : ''}
    ${D.map(d => `<p class="ins-drop"><strong>${d.year}</strong>: ${insM0(d.less)} less. ${esc(ends(d.ends))}</p>`).join('')}
  </section>`;
}

/* Every policy, one row each; a row opens its window. */
function insListPanel(now) {
  const year = yearOfISO(now), order = id => members().findIndex(m => m.id === id);
  const rows = policies().slice().sort((a, b) => order(a.insured) - order(b.insured) || INS_ORDER.indexOf(a.kind) - INS_ORDER.indexOf(b.kind)).map(p => {
    const life = isLifePolicy(p), act = policyActive(p, year), end = insNum(p.endYear), cash = policyCash(p), who = members().find(m => m.id === p.insured)?.name || 'someone';
    const needsPay = p.kind === 'group' && insNum(p.timesPay) > 0 && !basePay(p.insured, year);
    const pays = !act ? `Ended ${end}` : needsPay ? `${p.timesPay} times pay: add ${who}’s pay` : life ? `Would pay ${insM0(policyPays(p, year))}` : `Pays ${insM0(policyPays(p, year))} a month`;
    const lasts = p.kind === 'group' ? 'While you have the job' : end && act ? `Ends ${end}` : p.kind === 'whole' ? 'For life' : '';
    const kind = INS_KINDS[p.kind] || 'Policy', sub = [policyName(p).startsWith(kind) ? '' : kind, String(p.company || '').trim()].filter(Boolean).join(', ');   // the kind only when the name doesn't already say it
    const whose = life ? `Owned by ${esc(memberName(policyOwner(p)))}, ${policyInEstate(p) ? 'in your estate' : 'out of your estate'}` : `Covers ${esc(who)}`;
    return `<button type="button" class="ins-row${act ? '' : ' ended'}" data-policy="${esc(p.id)}">
      <span class="ins-row-main"><strong>${esc(policyName(p))}</strong>${sub ? `<span class="muted small">${esc(sub)}</span>` : ''}<span class="small${life && !policyInEstate(p) ? ' ins-out' : ''}">${whose}</span></span>
      <span class="ins-row-figs"><span class="num">${pays}</span>${cash != null ? `<span class="muted small">Cash value ${insM0(cash)}</span>` : ''}<span class="muted small">${insM0(policyYearCost(p))} a year</span>${lasts ? `<span class="muted small">${lasts}</span>` : ''}</span>
    </button>`;
  }).join('');
  return `<section class="panel ins-list"><header class="panel-head"><h2>Policies</h2></header><div class="ins-rows">${rows}</div></section>`;
}

function insNotes() {
  return `<section class="ins-notes muted small">
    <p>Premiums are already counted as spending (the Life and disability insurance category, and your pay stubs), so they aren’t added again here.</p>
    <p>What a policy would pay isn’t counted in net worth. Cash value is, on the Balance sheet, when the policy is owned in your estate.</p>
    <p>A policy is in your estate when you, your spouse, joint or a revocable trust owns it, and out when an irrevocable trust or someone else does. One given to a trust less than three years ago still counts in the estate; Ọrọ̀ doesn’t track that.</p>
  </section>`;
}

/* ---------- the policy window ---------- */
function policyModal(id) {
  const a = id ? policies().find(p => p.id === id) : null;
  const year = yearOfISO(today()), first = insurablePeople()[0]?.id || 'joint';
  const v = a || { kind: 'term', insured: first, owner: first, freq: 'monthly', paidFrom: 'bank', cashDate: today() };
  const val = x => (x == null ? '' : esc(String(x)));
  const opts = (list, cur) => Object.entries(list).map(([k, l]) => `<option value="${k}" ${k === cur ? 'selected' : ''}>${esc(l)}</option>`).join('');
  const how = v.kind === 'group' && insNum(v.timesPay) > 0 ? 'times' : 'amount';
  const LIFE = 'term group whole universal';
  openModal({
    title: a ? policyName(a) : 'Add a policy',
    body: `<form id="f" class="form-grid ins-form">
      <label class="field"><span>Kind</span><select name="kind">${opts(INS_KINDS, v.kind)}</select></label>
      <label class="field"><span>Who’s insured</span><select name="insured">${insurablePeople().map(m => `<option value="${m.id}" ${m.id === v.insured ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label>
      <label class="field" data-kinds="${LIFE}"><span>Who owns it</span><select name="owner">${memberOptions(policyOwner(v))}</select><small class="muted" id="estate-hint"></small></label>
      <label class="field"><span>Company</span><input name="company" value="${val(v.company)}" placeholder="Optional" autocomplete="off"></label>
      <label class="field" data-kinds="group"><span>How much</span><select name="how"><option value="amount" ${how === 'amount' ? 'selected' : ''}>An amount</option><option value="times" ${how === 'times' ? 'selected' : ''}>Times pay</option></select></label>
      <label class="field" data-amount><span id="benefit-label">Death benefit</span><input name="benefit" inputmode="decimal" value="${val(v.benefit)}" autocomplete="off"></label>
      <label class="field" data-kinds="group" data-times><span>Times pay</span><input name="timesPay" inputmode="decimal" value="${val(v.timesPay)}" placeholder="e.g. 2" autocomplete="off"><small class="muted" id="pay-hint"></small></label>
      <label class="field"><span>Premium</span><input name="premium" inputmode="decimal" value="${val(v.premium)}" placeholder="Optional" autocomplete="off"></label>
      <label class="field"><span>How often</span><select name="freq">${opts(FREQS, v.freq || 'monthly')}</select></label>
      <label class="field"><span>Paid from</span><select name="paidFrom"><option value="bank" ${v.paidFrom !== 'pay' ? 'selected' : ''}>A bank account</option><option value="pay" ${v.paidFrom === 'pay' ? 'selected' : ''}>Pay</option></select></label>
      <label class="field" data-kinds="term universal disability"><span id="end-label">Coverage ends (year)</span><input name="endYear" inputmode="numeric" value="${val(v.endYear)}" autocomplete="off"></label>
      <label class="field" data-kinds="whole universal"><span>Cash value</span><input name="cashValue" inputmode="decimal" value="${val(v.cashValue)}" placeholder="Optional" autocomplete="off"></label>
      <label class="field" data-kinds="whole universal"><span>As of</span><input type="date" name="cashDate" value="${val(v.cashDate || today())}"></label>
      <label class="field" data-kinds="whole universal"><span>Borrowed against it</span><input name="loan" inputmode="decimal" value="${val(v.loan)}" placeholder="Optional" autocomplete="off"></label>
      <label class="field" data-kinds="${LIFE}"><span>Primary beneficiary</span><input name="primary" value="${val(v.primary)}" placeholder="Names only" autocomplete="off"></label>
      <label class="field" data-kinds="${LIFE}"><span>Contingent beneficiary</span><input name="contingent" value="${val(v.contingent)}" placeholder="Optional" autocomplete="off"></label>
      <label class="field wide"><span>Name</span><input name="name" value="${val(v.name)}" autocomplete="off"></label>
      <label class="field wide"><span>Note</span><input name="note" value="${val(v.note)}" placeholder="Optional" autocomplete="off"></label>
    </form>`,
    actions: `${a ? '<button class="btn ghost danger-text left" id="del">Delete</button>' : ''}<button class="btn ghost" data-close>Cancel</button><button class="btn primary" id="save">${a ? 'Save' : 'Add policy'}</button>`,
  });
  const f = $('#f'), F = f.elements;
  let ownerTouched = !!a && policyOwner(a) !== a.insured;
  const payHint = () => {
    const info = basePayInfo(F.insured.value, year), who = memberName(F.insured.value), t = parseAmount(String(F.timesPay.value || '').trim());
    $('#pay-hint', f).textContent = !info ? `No pay found for ${who}: add a pay stub on Taxes, or type the amount.`
      : `${who}’s pay: ${insM0(info.pay)} a year (${info.from === 'stubs' ? 'from pay stubs' : 'typed on Taxes'}).${t > 0 ? ` ${t} times pay is ${insM0(round2(t * info.pay))}.` : ''}`;
  };
  const sync = () => {
    const k = F.kind.value, times = k === 'group' && F.how.value === 'times';
    $$('[data-kinds]', f).forEach(el => { el.hidden = !el.dataset.kinds.split(' ').includes(k); });
    $('[data-times]', f).hidden = !times;
    $('[data-amount]', f).hidden = times;
    $('#benefit-label', f).textContent = INS_LIFE.has(k) ? 'Death benefit' : 'Monthly benefit';
    $('#end-label', f).textContent = k === 'disability' ? 'Benefit ends (year)' : 'Coverage ends (year)';
    $('#estate-hint', f).textContent = inEstate(F.owner.value) ? 'In your estate' : 'Out of your estate';
    F.name.placeholder = policyName({ kind: k, insured: F.insured.value });
    payHint();
  };
  F.kind.onchange = sync; F.how.onchange = sync;
  F.owner.onchange = () => { ownerTouched = true; sync(); };
  F.insured.onchange = () => { if (!ownerTouched) F.owner.value = F.insured.value; sync(); };
  F.timesPay.addEventListener('input', payHint);
  sync();
  $('#save').onclick = () => {
    const d = formData(f), k = INS_KINDS[d.kind] ? d.kind : 'term', life = INS_LIFE.has(k), times = k === 'group' && d.how === 'times';
    const amt = raw => { const t = String(raw ?? '').trim(); if (t === '') return null; const x = parseAmount(t); return Number.isFinite(x) ? x : NaN; };
    const txt = (x, n) => String(x ?? '').trim().slice(0, n);
    let benefit = null, timesPay = null;
    if (times) { timesPay = amt(d.timesPay); if (!(timesPay > 0 && timesPay <= 20)) return toast('Type how many times pay, like 2.'); }
    else { benefit = amt(d.benefit); if (!(benefit > 0)) return toast(life ? 'Type the death benefit, above $0.' : 'Type the monthly benefit, above $0.'); }
    const premium = amt(d.premium);
    if (Number.isNaN(premium) || premium < 0) return toast('Type the premium, like 45, or leave it blank.');
    let endYear = null;
    if (INS_ENDS.has(k)) {
      const y = amt(d.endYear);
      if (y == null ? k === 'term' : !(y >= 2000 && y <= 2100 && y === Math.round(y))) return toast('Type the year the coverage ends, like 2045.');
      endYear = y;
    }
    let cashValue = null, cashDate = null, loan = null;
    if (INS_CASH.has(k)) {
      cashValue = amt(d.cashValue); loan = amt(d.loan);
      if (Number.isNaN(cashValue) || cashValue < 0) return toast('Type the cash value, like 40,000, or leave it blank.');
      if (Number.isNaN(loan) || loan < 0) return toast('Type what’s borrowed against it, or leave it blank.');
      if (cashValue != null) cashDate = /^\d{4}-\d{2}-\d{2}$/.test(d.cashDate || '') ? d.cashDate : today();
    }
    const r2 = x => (x == null ? null : round2(x));
    const rec = { kind: k, name: txt(d.name, 60), company: txt(d.company, 60), insured: d.insured, owner: life ? d.owner : d.insured, benefit: r2(benefit), timesPay,
      premium: r2(premium), freq: FREQS[d.freq] ? d.freq : 'monthly', paidFrom: d.paidFrom === 'pay' ? 'pay' : 'bank', endYear, cashValue: r2(cashValue), cashDate, loan: r2(loan),
      primary: life ? txt(d.primary, 80) : '', contingent: life ? txt(d.contingent, 80) : '', note: txt(d.note, 120) };
    if (a) Object.assign(a, rec);
    else { if (!Array.isArray(state.policies)) state.policies = []; state.policies.push({ id: uid(), ...rec }); }
    tidyPolicyAccounts(state); closeModal(); commit();
  };
  if (a) $('#del').onclick = () => { state.policies = policies().filter(p => p.id !== a.id); tidyPolicyAccounts(state); closeModal(); commit(); toast('Policy deleted.', { label: 'Undo', fn: undo }); };
}

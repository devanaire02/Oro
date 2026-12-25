/* ================= shared UI: router, shell, modal, toast, visual helpers ================= */
const UI = { nwRange: '12', lens: '', mode: 'detailed' };
try { UI.mode = localStorage.getItem('keel.mode') || 'detailed'; UI.lens = sessionStorage.getItem('keel.lens') || ''; } catch (e) { /* storage blocked */ }

const PAGES = [
  ['overview', 'Overview', ''], ['checkin', 'Check-in', ''], ['transactions', 'Transactions', ''], ['budget', 'Budget', ''], ['cashflow', 'Cash flow', ''], ['reports', 'Reports', ''], ['review', 'Monthly review', ''],
  ['accounts', 'Accounts', 'Wealth'], ['balance', 'Balance sheet', 'Wealth'], ['investments', 'Investments', 'Wealth'], ['property', 'Property', 'Wealth'],
  ['planning', 'Planning', 'Plan'], ['taxes', 'Taxes', 'Plan'], ['shares', 'Shares', 'Plan'], ['insurance', 'Insurance', 'Plan'],
  ['data', 'Settings', 'end'],
];
/* The whose-money menu filters these pages; Simple/Detailed changes these. Each shows only where it does something. */
const LENS_PAGES = new Set(['overview', 'transactions', 'reports', 'accounts', 'investments', 'cashflow']);
const MODE_PAGES = new Set(['overview', 'budget', 'transactions', 'accounts', 'reports', 'balance']);
/* iPhone and iPad portrait: four main sections in a tab bar at the bottom, everything else under More */
const TAB_PAGES = ['overview', 'transactions', 'budget', 'accounts'];
/* The tab bar's signs come from the àdìrẹ cloth: rings, a cowrie (once money itself), a comb, diamonds. Classic has its own. */
const TAB_ICONS = {
  overview: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.8"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
  transactions: '<ellipse cx="12" cy="12" rx="6.6" ry="9"/><path d="M12 6v12M12 8.7h-2.2M12 12H9.4M12 15.3h-2.2M12 8.7h2.2M12 12h2.6M12 15.3h2.2"/>',
  budget: '<path d="M5.5 4v6.5M9.8 4v6.5M14.2 4v6.5M18.5 4v6.5M5.5 13.5V20M9.8 13.5V20M14.2 13.5V20M18.5 13.5V20"/>',
  accounts: '<path d="M12 2.5 21.5 12 12 21.5 2.5 12z"/><path d="M12 7.6 16.4 12 12 16.4 7.6 12z"/>',
  more: '<circle cx="5.5" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="18.5" cy="12" r="1.6" fill="currentColor"/>',
};
const TAB_ICONS_CLASSIC = {
  overview: '<path d="M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1z"/>',
  transactions: '<path d="M5 7h14M5 12h14M5 17h9"/>',
  budget: '<circle cx="12" cy="12" r="7.5"/><path d="M12 4.5V12l5.3 5.3"/>',
  accounts: '<path d="M4 9.5 12 5l8 4.5M5.5 10v7M9.8 10v7M14.2 10v7M18.5 10v7M4 19.5h16"/>',
  more: '<circle cx="6" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18" cy="12" r="1.3"/>',
};
const tabIcon = k => `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${(UI.navLook === 'classic' ? TAB_ICONS_CLASSIC : TAB_ICONS)[k]}</svg>`;
const isTouch = () => { try { return matchMedia('(hover: none)').matches; } catch (e) { return false; } };
function route() {
  const h = location.hash.replace(/^#\/?/, '') || 'overview';
  const [page, qs] = h.split('?');
  const params = Object.fromEntries(new URLSearchParams(qs || ''));
  return { page: PAGES.some(p => p[0] === page) ? page : 'overview', params };
}
function go(hash) { if (location.hash === hash) render(); else location.hash = hash; }
function setParam(k, v) {
  const { page, params } = route();
  if (v === '' || v == null) delete params[k]; else params[k] = v;
  const qs = new URLSearchParams(params).toString();
  history.replaceState(null, '', `#/${page}${qs ? '?' + qs : ''}`);
  render();
}

/* ---------- household members ---------- */
const members = () => state.settings.members || [{ id: 'joint', name: 'Joint' }];
const memberName = id => members().find(m => m.id === id)?.name || 'Joint';
const memberColor = id => { const i = members().findIndex(m => m.id === id); return `var(--c${((i < 0 ? 0 : i) % 8) + 1})`; };
function personOf(t) { return t.person || acctById(t.accountId)?.owner || 'joint'; }

/* Owners: people (adults and children) and others (trusts, charities, someone else). Children's accounts, irrevocable
   trusts, charities and others are outside your estate: listed on Balance sheet › Out of estate, left out of net worth. */
const OWNER_ROLES = { adult: 'Adult', kid: 'Child', revocable: 'Revocable trust', irrevocable: 'Irrevocable trust', charity: 'Charity or DAF', other: 'Someone else' };
const OUT_OF_ESTATE = new Set(['kid', 'irrevocable', 'charity', 'other']);
const roleOf = id => (id || 'joint') === 'joint' ? 'joint' : (members().find(m => m.id === id)?.role || 'adult');
const isPerson = id => ['joint', 'adult', 'kid'].includes(roleOf(id));
const people = () => members().filter(m => isPerson(m.id));
const inEstate = id => !OUT_OF_ESTATE.has(roleOf(id));
const acctInEstate = a => inEstate(a.owner || 'joint');
const hasKids = () => members().some(m => roleOf(m.id) === 'kid');

/* The whose-money menu: '' everyone, 'nokids' everyone but the children, or one person */
function lensOwners() {
  if (!UI.lens) return null;
  if (UI.lens === 'nokids') return hasKids() ? new Set(members().filter(m => roleOf(m.id) !== 'kid').map(m => m.id)) : null;
  return members().some(m => m.id === UI.lens) ? new Set([UI.lens]) : null;
}
const lensActive = () => !!lensOwners();
const inLens = id => { const s = lensOwners(); return !s || s.has(id || 'joint'); };
function lensAccounts(list = activeAccounts()) { const s = lensOwners(); return s ? list.filter(a => s.has(a.owner || 'joint')) : list; }
function lensLabel() { return !lensActive() ? 'Everyone' : UI.lens === 'nokids' ? 'Without the kids' : memberName(UI.lens); }
/* When the menu shows one child (or a trust), their own accounts are what "net worth" means on screen */
const lensSingleOut = () => lensActive() && UI.lens !== 'nokids' && !inEstate(UI.lens);
/* A new account's owner: the person the menu is showing, otherwise joint */
function defaultOwner() { return UI.lens && members().some(m => m.id === UI.lens) ? UI.lens : 'joint'; }
function lensed(txs) { const s = lensOwners(); return s ? txs.filter(t => s.has(personOf(t))) : txs; }
function memberOptions(sel, inherit, peopleOnly = false) {   // owners include trusts and charities; who spent something is a person
  return (inherit ? `<option value="">${esc(inherit)}</option>` : '') + (peopleOnly ? people() : members()).map(m => `<option value="${m.id}" ${m.id === sel ? 'selected' : ''}>${esc(m.name)}</option>`).join('');
}

/* Filters on these pages (month, account, category, report period, tax year…) stay as you left them while you move
   around the app. They reset when the app restarts or locks. */
const STICKY_PAGES = new Set(['transactions', 'budget', 'reports', 'planning', 'taxes']);
function render() {
  if (!$('#main')) return;
  {
    const page = route().page, qs = location.hash.split('?')[1] || '';
    const back = STICKY_PAGES.has(page) && page !== UI.lastPage && !qs && UI.sticky?.[page];
    UI.lastPage = page;
    if (back) { location.replace(`#/${page}?${UI.sticky[page]}`); return; }   // coming back from another section: pick up where you were
    if (STICKY_PAGES.has(page)) (UI.sticky ||= {})[page] = qs;
  }
  invalidate();
  const ae = document.activeElement;
  let focusSel = null;
  if (ae && ae !== document.body && $('#main')?.contains(ae)) focusSel = fieldSel(ae);
  const { page, params } = route();
  // iPhone and iPad: the same page drawn again because of a dropdown or text box: stay where you were (keepScroll, below)
  const changed = Date.now() - (UI.lastChange?.at || 0) < 1500;
  const fromField = isTouch() && (changed || (ae && ae.matches?.('input, select, textarea') && $('#main')?.contains(ae)));
  const keepY = fromField && UI.renderedPage === page && !document.body.classList.contains('page-held') ? Math.max(window.scrollY, changed ? UI.lastChange.y : 0) : 0;
  // Every device: the page drawn again because of a box you just changed: keep that box where it was on screen (keepPlace)
  const anchor = changed && UI.lastChange.sel && UI.renderedPage === page && !document.body.classList.contains('page-held') ? UI.lastChange : null;
  const arrived = UI.renderedPage !== page;
  UI.renderedPage = page;
  for (const k in ChartSpecs) delete ChartSpecs[k];
  document.body.classList.toggle('simple', UI.mode === 'simple');
  document.body.classList.toggle('privacy', !!state.settings.privacy);
  let html;
  try { html = VIEWS[page](params); }
  catch (e) { console.error(e); html = `<div class="notice bad">This page hit an error: ${esc(e.message)}. Your data is safe; try another page or reload.</div>`; }
  // A redraw while you're typing in a box (search as you type, the next box after Budget or Settings, a background
  // save or merge) draws the page around that box and leaves the box itself alone: a new box makes the iPhone's
  // keyboard flip back to letters or close, and moves the cursor. Not when the redraw comes from finishing that box
  // (Enter, Go, leaving it), so the page can show the result.
  const lc = UI.lastCommit, committed = lc && Date.now() - lc.at < 1000 && (lc.el === ae || lc.el?.contains?.(ae));
  const keep = focusSel && isTypingField(ae) && !committed && $('#main')?.contains(ae) ? ae : null;
  const kept = keep && patchAround($('#main'), html, keep, focusSel);
  if (!kept) $('#main').innerHTML = html;
  if (kept) focusSel = null;
  // arriving on a page, its meters and rings fill once (not on every redraw after that, and not with Reduce Motion)
  if (arrived && !reduceMotion()) { const m = $('#main'); m.classList.add('arrive'); clearTimeout(UI.arriveT); UI.arriveT = setTimeout(() => m.classList.remove('arrive'), 1100); }
  wrapTables($('#main'));
  decorateSortable($('#main'));   // headings you can click to sort (51-sort.js)
  if (UI.navCheckin !== (state.settings.checkin !== false) || UI.navLook !== state.settings.look) buildShell();   // Check-in was turned on or off, or the look changed
  $$('.nav a').forEach(a => a.classList.toggle('active', a.dataset.page === page));
  $$('#tabbar [data-tab-page]').forEach(a => { const on = a.dataset.tabPage === page || (a.dataset.tabPage === 'more' && !TAB_PAGES.includes(page)); a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  document.title = `${PAGES.find(p => p[0] === page)[1]} · Ọrọ̀`;
  paintTopbar(page);
  drawCharts($('#main'));
  if (focusSel) {
    const el = $(focusSel, $('#main'));
    // On iPhone and iPad, focusing a dropdown opens its picker again, so dropdowns aren't refocused there
    if (el && el.focus && !(isTouch() && el.tagName === 'SELECT')) { el.focus(); if (el.setSelectionRange && /text|search/.test(el.type)) { const n = el.value.length; el.setSelectionRange(n, n); } }
  }
  paintStatus();
  if (page === 'data') { paintBackups(); voiceMenuSoon(); }
  if (page === 'transactions') updateBulk();   // the bar for rows still ticked from before the list was redrawn
  else if (UI.txSel?.size) UI.txSel.clear();   // leaving Transactions lets go of the selection
  paintTalk();
  if (anchor) keepPlace(anchor, keepY);
  else if (keepY) keepScroll(keepY);
  mdRefresh();   // a Money date that is open follows the change (59-present.js)
}
/* How to find a box again after the page is drawn anew: its id, or its first data- attribute. */
function fieldSel(el) {
  if (el.id) return '#' + CSS.escape(el.id);
  const k = Object.keys(el.dataset || {})[0];
  return k ? `[data-${k.replace(/[A-Z]/g, m => '-' + m.toLowerCase())}="${CSS.escape(el.dataset[k])}"]` : null;
}
/* Put the newly drawn page in place around one element that stays exactly where it is (same node, still focused).
   Only when that element sits at the same depth, under the same kinds of elements, in the new page; otherwise false. */
const isTypingField = el => !!el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !/^(checkbox|radio|file|button|submit|reset|image|range|color|date|month|week|time|datetime-local|hidden)$/i.test(el.type)));
document.addEventListener('change', e => { UI.lastCommit = { el: e.target, at: Date.now() }; }, true);
document.addEventListener('submit', e => { UI.lastCommit = { el: e.target, at: Date.now() }; }, true);
/* Tables scroll sideways inside their own box on narrow screens */
function wrapTables(root) {
  for (const t of root.querySelectorAll('table.ledger')) {
    if (t.parentElement.classList.contains('scroll-table')) continue;
    const w = document.createElement('div'); w.className = 'scroll-table'; t.replaceWith(w); w.appendChild(t);
  }
}
function patchAround(root, html, keep, sel) {
  const tpl = document.createElement('template'); tpl.innerHTML = html;
  wrapTables(tpl.content);   // as the page will be, so the two line up
  let twin = null; try { twin = tpl.content.querySelector(sel); } catch (e) { return false; }
  if (!twin || twin.tagName !== keep.tagName) return false;
  const chain = (el, top) => { const out = []; for (let x = el; x && x !== top; x = x.parentNode) out.unshift(x); return out; };
  const olds = chain(keep, root), news = chain(twin, tpl.content);
  if (olds.length !== news.length || olds.some((o, i) => o.tagName !== news[i].tagName)) return false;
  const syncAttrs = (o, n, skip) => {
    for (const a of [...o.attributes]) if (!n.hasAttribute(a.name) && a.name !== skip) o.removeAttribute(a.name);
    for (const a of [...n.attributes]) if (a.name !== skip && o.getAttribute(a.name) !== a.value) o.setAttribute(a.name, a.value);
  };
  let po = root, pn = tpl.content;
  olds.forEach((co, i) => {
    const cn = news[i];
    for (const x of [...po.childNodes]) if (x !== co) x.remove();
    const sibs = [...pn.childNodes], at = sibs.indexOf(cn);
    co.before(...sibs.slice(0, at)); co.after(...sibs.slice(at + 1));
    syncAttrs(co, cn, co === keep && keep.value !== keep.defaultValue ? 'value' : null);   // what you've typed stays
    po = co; pn = cn;
  });
  return true;
}
/* On the iPhone and iPad, Safari can jump to the top of the page when the field you just used (a dropdown, a name box) is
   replaced as the page is redrawn. Put the page back where it was, unless you've started scrolling or typing since. */
let _keepScroll = null;
function keepScroll(y) {
  const mark = _keepScroll = { y };
  const fix = () => {
    if (_keepScroll !== mark || document.body.classList.contains('page-held')) return;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    if (window.scrollY < 40 && y > 120 && y <= max + 30) window.scrollTo(0, y);   // only Safari's jump to the top, never a deliberate scroll
  };
  fix(); requestAnimationFrame(fix); setTimeout(fix, 120); setTimeout(fix, 400);
  setTimeout(() => { if (_keepScroll === mark) _keepScroll = null; }, 450);
}
/* After a box you changed redraws the page, keep that box where it was on screen: what's above it may have grown or
   shrunk (Taxes' results appear above its boxes and gain rows as you type), and Safari on the iPhone and iPad jumps to
   the top when the box is replaced. Unless you've started scrolling or typing since. Falls back to keepScroll. */
function keepPlace(a, y) {
  const mark = _keepScroll = { a };
  const fix = () => {
    if (_keepScroll !== mark || document.body.classList.contains('page-held')) return;
    const el = $(a.sel, $('#main')), r = el?.getBoundingClientRect();
    if (!r || !r.height) { const max = document.documentElement.scrollHeight - window.innerHeight; if (y && window.scrollY < 40 && y > 120 && y <= max + 30) window.scrollTo(0, y); return; }
    const d = r.top - a.top;
    if (Math.abs(d) > 2) window.scrollBy(0, d);
  };
  fix(); requestAnimationFrame(fix); setTimeout(fix, 120); setTimeout(fix, 400);
  setTimeout(() => { if (_keepScroll === mark) _keepScroll = null; }, 450);
}
['touchstart', 'wheel', 'keydown', 'mousedown'].forEach(ev => window.addEventListener(ev, () => { _keepScroll = null; }, { passive: true, capture: true }));
window.addEventListener('change', e => {   // where you were, and where the box was on screen, when it changed
  const el = e.target, inMain = !!el?.closest?.('#main');
  UI.lastChange = { at: Date.now(), y: window.scrollY, sel: inMain ? fieldSel(el) : null, top: inMain ? el.getBoundingClientRect().top : 0 };
}, { capture: true });

/* Pages in the menu: Check-in only while it's turned on */
const shownPages = () => PAGES.filter(([id]) => id !== 'checkin' || state.settings?.checkin !== false);
function buildShell() {
  UI.navCheckin = state.settings?.checkin !== false; UI.navLook = state.settings?.look;
  let html = '', group = null;
  for (const [id, label, g] of shownPages()) {
    if (g !== group) { if (g && g !== 'end') html += `<span class="nav-group">${esc(g)}</span>`; if (g === 'end') html += '<span class="nav-spacer"></span>'; group = g; }
    html += `<a href="#/${id}" data-page="${id}">${label}</a>`;
  }
  $('#nav').innerHTML = html;
  const tb = $('#tabbar');
  if (tb) tb.innerHTML = TAB_PAGES.map(id => `<a href="#/${id}" data-tab-page="${id}">${tabIcon(id)}<span>${PAGES.find(p => p[0] === id)[1]}</span></a>`).join('')
    + `<button type="button" data-act="more-pages" data-tab-page="more">${tabIcon('more')}<span>More</span></button>`;
}
/* The More sheet on iPhone: the pages that aren't in the tab bar, plus Money date */
function morePagesSheet() {
  const { page } = route();
  const desc = { balance: 'Who owns what, and what’s out of your estate', checkin: 'What needs you today, this week or this month', cashflow: 'Bills, paychecks and the next 90 days', investments: 'Holdings, allocation and fees', property: 'Home, rental and other assets', reports: 'Money in and out, spending, income statement', planning: 'Retirement, goals, debt payoff', shares: 'Work share awards and what they could pay', insurance: 'Life, disability and long-term care', taxes: 'Schedule E and deductions for your CPA', review: 'Close out the month together', data: 'Sync, security, household, rules' };
  const links = shownPages().filter(([id]) => !TAB_PAGES.includes(id)).map(([id, label]) => `<a class="more-link ${id === page ? 'on' : ''}" href="#/${id}" data-close><strong>${label}</strong><span>${desc[id] || ''}</span></a>`).join('');
  openModal({ title: 'More', body: `<div class="more-list">${links}</div>
    <div class="more-row"><button class="btn money-date-btn" data-act="more-money-date">Money date</button>
    ${MODE_PAGES.has(page) ? `<div class="seg mode" role="group" aria-label="Detail level"><button class="${UI.mode === 'simple' ? 'on' : ''}" data-mode="simple">Simple</button><button class="${UI.mode === 'detailed' ? 'on' : ''}" data-mode="detailed">Detailed</button></div>` : ''}</div>` });
  $('#modal')?.classList.add('sheet');
}
function lensOptions() {
  const sel = lensActive() ? UI.lens : '';
  return `<option value="">Everyone</option>${hasKids() ? `<option value="nokids" ${sel === 'nokids' ? 'selected' : ''}>Without the kids</option>` : ''}`
    + people().map(m => `<option value="${m.id}" ${sel === m.id ? 'selected' : ''}>${esc(m.name)}</option>`).join('');
}
function paintTopbar(page) {
  const tb = $('#topbar'); if (!tb) return;
  const lensOn = LENS_PAGES.has(page), modeOn = MODE_PAGES.has(page);
  tb.innerHTML = `
    <button class="search-btn" data-act="palette" aria-label="Search or jump to (Command K)"><span>Search or jump to…</span><kbd>⌘K</kbd></button>
    <div class="tb-right">
      ${people().length > 1 && lensOn ? `<label class="lens ${lensActive() ? 'on' : ''}" title="Whose money to show on this page">
        <span class="sr">Whose money</span>
        <select id="lens-select" aria-label="Whose money">${lensOptions()}</select></label>` : ''}
      ${modeOn ? `<div class="seg mode" role="group" aria-label="Detail level">
        <button class="${UI.mode === 'simple' ? 'on' : ''}" data-mode="simple">Simple</button><button class="${UI.mode === 'detailed' ? 'on' : ''}" data-mode="detailed">Detailed</button>
      </div>` : ''}
      ${talkOn() ? `<button class="btn small talk-btn ${TALK.open ? 'on' : ''}" data-talk-open="" title="Talk to Ọrọ̀: change transactions or accounts by saying it (T)">${MIC_ICON} Talk</button>` : ''}
      <button class="btn small money-date-btn" data-act="money-date" title="Walk through a month together, one screen at a time">Money date</button>
      <button class="icon-btn eye" data-act="privacy" aria-pressed="${state.settings.privacy ? 'true' : 'false'}" title="${state.settings.privacy ? 'Show amounts' : 'Hide amounts'} (⇧P)">${state.settings.privacy ? EYE_OFF : EYE}</button>
    </div>`;
  const st = $('#side-tools');
  if (st) st.innerHTML = `${talkOn() ? `<button class="icon-btn talk-icon ${TALK.open ? 'on' : ''}" data-talk-open="" aria-label="Talk">${MIC_ICON}</button>` : ''}<button class="icon-btn" data-act="palette" aria-label="Search">${SEARCH_ICON}</button><button class="icon-btn eye" data-act="privacy" aria-pressed="${state.settings.privacy ? 'true' : 'false'}" aria-label="${state.settings.privacy ? 'Show amounts' : 'Hide amounts'}">${state.settings.privacy ? EYE_OFF : EYE}</button>`;
}
const CLEAR_ICON = '<svg class="clear-ico" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
const FLAG_ICON = '<svg class="flag-ico" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 14.5V2.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" fill="none"/><path d="M4.7 2.6h8.1l-1.9 3.1 1.9 3.1H4.7z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>';
const SEARCH_ICON = '<svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="m15 15 5 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
const EYE = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>';
const EYE_OFF = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.1 6.1C3.6 7.8 2 12 2 12s3.6 7 10 7a9.6 9.6 0 0 0 4.5-1.1M9.9 9.9a3 3 0 0 0 4.2 4.2" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>';

/* ---------- status in the sidebar ---------- */
function paintStatus() {
  const el = $('#save-status'); if (!el) return;
  let text, tone = 'ok', action = '';
  if (Store.status === 'saving') text = 'Saving…';
  else if (Store.status === 'error') { text = 'Couldn’t save'; tone = 'bad'; }
  else if ((Store.dir || Store.handle) && Store.perm !== 'granted') { text = `Reconnect ${Store.fileName}`; tone = 'warn'; action = 'reconnect'; }
  else if (isCompanion() && SYNC.rec) {
    const n = SYNC.rec.replaced ? 0 : syncPending().length;
    action = 'sync';
    if (SYNC.rec.replaced) { text = 'Not matched to your Mac'; tone = 'warn'; }
    else if (n) { text = `${changesWord(n)} to send to Mac`; tone = 'warn'; }
    else text = SYNC.rec.macSaveNo ? `Mac save ${SYNC.rec.macSaveNo} · ${shortWhen(SYNC.rec.macSaved)}` : `Mac copy · ${shortWhen(SYNC.rec.macSaved)}`;
  }
  else if (isCompanion()) { text = `Saved on this ${deviceLabel()} only`; tone = 'warn'; action = 'sync'; }
  else if (Store.dir) text = `Saved to ${Store.fileName} folder${state.meta.saveNo ? ` · save ${state.meta.saveNo}` : ''}`;
  else if (Store.handle) text = `Saved to ${Store.fileName}`;
  else { text = 'Saved in this browser only'; tone = 'warn'; }
  el.className = 'save-status ' + tone;
  el.innerHTML = `<span class="dot"></span><span>${esc(text)}${Store.key ? ' <span class="lock" title="Encrypted with your passphrase">encrypted</span>' : ''}</span>`;
  el.dataset.action = action;
  el.title = action === 'reconnect' ? 'Click to give Ọrọ̀ permission to keep saving' : action === 'sync' ? 'Sync with your Mac' : (Store.savedAt ? `Last saved ${Store.savedAt.toLocaleTimeString()}` : '');
}

/* ---------- modal ---------- */
let _modalResolve = null;
function openModal({ title, body, actions, wide, id }) {
  closeModal(true);
  const wrap = document.createElement('div');
  wrap.className = 'modal-wrap'; wrap.id = 'modal';
  wrap.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="modal-title" ${id ? `data-id="${esc(id)}"` : ''}>
      <header class="modal-head"><h2 id="modal-title">${esc(title)}</h2><button class="icon-btn" data-close aria-label="Close">×</button></header>
      <div class="modal-body">${body}</div>
      <footer class="modal-foot">${actions || ''}</footer></div>`;
  document.body.appendChild(wrap);
  holdPage(true); fitModal();
  wrap.addEventListener('mousedown', e => { if (e.target === wrap) closeModal(); });
  // on a touch screen, don't pop the keyboard up until a field is tapped (the passphrase box is the exception)
  setTimeout(() => { const f = isTouch() ? wrap.querySelector('input[type=password][autofocus]') : wrap.querySelector('[autofocus], input:not([type=checkbox]):not([type=file]), select, textarea'); if (f) f.focus(); }, 30);
  return wrap;
}
function setModalActions(html) { const f = $('#modal .modal-foot'); if (f) f.innerHTML = html; }
function closeModal(silent) {
  const m = $('#modal'); if (m) m.remove();
  holdPage(false);
  if (!silent && _modalResolve) { const r = _modalResolve; _modalResolve = null; r(null); }
}
function confirmBox(title, text, okLabel = 'Continue', danger) {
  return new Promise(res => {
    openModal({ title, body: `<p>${text}</p>`, actions: `<button class="btn ghost" data-close>Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" id="confirm-ok">${esc(okLabel)}</button>` });
    _modalResolve = res;
    $('#confirm-ok').onclick = () => { _modalResolve = null; closeModal(true); res(true); };
  });
}
function promptPass(title, text, opts = {}) {
  return new Promise(res => {
    openModal({ title, body: `<p>${text}</p><label class="field"><span>Passphrase</span><input type="password" id="pp1" autocomplete="${opts.confirm ? 'new-password' : 'current-password'}" autofocus></label>${opts.confirm ? `<label class="field"><span>Type it again</span><input type="password" id="pp2" autocomplete="new-password"></label>` : ''}<p class="notice small" id="pp-err" hidden></p>`,
      actions: `<button class="btn ghost" data-close>Cancel</button><button class="btn primary" id="pp-ok">${esc(opts.ok || 'Unlock')}</button>` });
    _modalResolve = res;
    const ok = () => {
      const a = $('#pp1').value, b = opts.confirm ? $('#pp2').value : a;
      const err = $('#pp-err');
      if (!a) { err.hidden = false; err.textContent = 'Enter a passphrase.'; return; }
      if (opts.confirm && a.length < 8) { err.hidden = false; err.textContent = 'Use at least 8 characters.'; return; }
      if (a !== b) { err.hidden = false; err.textContent = 'Those don’t match.'; return; }
      _modalResolve = null; closeModal(true); res(a);
    };
    $('#pp-ok').onclick = ok;
    $$('#modal input').forEach(i => i.onkeydown = e => { if (e.key === 'Enter') ok(); });
  });
}

/* ---------- toast ---------- */
function toast(text, action) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.innerHTML = `<span>${esc(text)}</span>${action ? `<button class="btn small">${esc(action.label)}</button>` : ''}<button class="icon-btn" aria-label="Dismiss">×</button>`;
  $('#toasts').appendChild(t);
  while ($$('#toasts .toast').length > 3) $('#toasts .toast').remove();
  const kill = () => { t.classList.add('out'); setTimeout(() => t.remove(), 200); };
  if (action) t.querySelector('.btn').onclick = () => { action.fn(); kill(); };
  t.querySelector('.icon-btn').onclick = kill;
  // Long enough to read: 7 seconds for a short note, more for longer ones (up to 20), at least 12 with an Undo button.
  // Hovering or touching a message holds it until you move away.
  const ms = Math.min(20000, Math.max(action ? 12000 : 7000, 4000 + text.length * 60));
  let timer = setTimeout(kill, ms);
  const hold = () => clearTimeout(timer), resume = () => { clearTimeout(timer); timer = setTimeout(kill, 4000); };
  t.addEventListener('pointerenter', hold); t.addEventListener('pointerleave', resume);
  t.addEventListener('touchstart', () => { hold(); timer = setTimeout(kill, Math.max(ms, 10000)); }, { passive: true });
}

/* ---------- small builders ---------- */
function catOptions(sel, includeNone = true, filter) {
  const groups = groupBy(state.categories.filter(c => !filter || filter(c)), c => c.group);
  return (includeNone ? `<option value="" ${!sel ? 'selected' : ''}>Uncategorized</option>` : '') +
    Object.entries(groups).map(([g, cs]) => `<optgroup label="${esc(g)}">${cs.map(c => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</optgroup>`).join('');
}
function acctOptions(sel, filter, emptyLabel) {
  return (emptyLabel ? `<option value="">${esc(emptyLabel)}</option>` : '') +
    activeAccounts().filter(a => !filter || filter(a)).map(a => `<option value="${a.id}" ${a.id === sel ? 'selected' : ''}>${esc(a.name)}</option>`).join('');
}
const amt = (n, opts) => `<span class="num ${signClass(n)}">${money(n, opts)}</span>`;
const ORO_BUILD = '__BUILD__';
const ORO_MEANING = 'Yoruba for wealth', ORO_TAGLINE = 'Know your wealth. Keep it close.';
// the wordmark: real text for Classic and screen readers; the Ọrọ̀ look draws its two under-dots as brass coins
const BRAND_MARK = '<span class="bm-cl">Ọrọ̀</span><span class="bm-ng" aria-hidden="true"><span>O<i></i></span>r<span>ò<i></i></span></span>';
/* A quiet sign-off at the foot of the overview. */
function colophon() { return `<footer class="colophon"><span class="wordmark">Ọrọ̀</span> is ${ORO_MEANING}. <em>${ORO_TAGLINE}</em></footer>`; }
/* Links to the sections of a long page: [[id, name], …] */
const jumpBar = items => `<nav class="jump" aria-label="On this page">${items.map(([id, name]) => `<button type="button" data-act="jump" data-to="${id}">${name}</button>`).join('')}</nav>`;
function pageHead(title, sub, actions = '') {
  return `<header class="page-head"><div><h1>${esc(title).replace(/Ọrọ̀/g, '<span class="wordmark">Ọrọ̀</span>')}</h1>${sub ? `<p class="sub">${sub}</p>` : ''}</div><div class="actions">${actions}</div></header>`;
}
/* "Net worth", "Net worth · Without the kids", or "Amara’s accounts" when the menu shows one child or trust */
function nwLabel() { return !lensActive() ? 'Net worth' : lensSingleOut() ? `${memberName(UI.lens)}’s accounts` : UI.lens === 'nokids' ? 'Net worth' : `Net worth · ${memberName(UI.lens)}`; }
function outEstateLine(t) {
  if (!t.outAccounts || lensSingleOut()) return '';
  return `<p class="out-estate-line"><a href="#/balance?t=out">Out of estate</a> <span class="num">${money(t.outEstate, { cents: false })}</span> <span class="muted">not counted: children’s accounts, trusts and others</span></p>`;
}
function lensNote() { return lensActive() ? `<p class="lens-note">${UI.lens === 'nokids' ? 'Showing everyone except the children.' : `Showing ${esc(memberName(UI.lens))}’s money only.`} <button class="linklike" data-lens="">Show everyone</button></p>` : ''; }
function monthNav(mk, param = 'm') {
  return `<div class="month-nav" role="group" aria-label="Month">
    <button class="icon-btn" data-month="${addMonths(mk, -1)}" data-param="${param}" aria-label="Previous month">‹</button>
    <span class="month-label">${monthLabel(mk)}</span>
    <button class="icon-btn" data-month="${addMonths(mk, 1)}" data-param="${param}" aria-label="Next month" ${mk >= thisMonth() ? 'disabled' : ''}>›</button></div>`;
}
function bar(actual, budget, opts = {}) {
  const share = budget > 0 ? actual / budget : (actual > 0 ? 1 : 0);
  const over = budget > 0 && actual > budget * 1.0001;
  const pace = opts.pace != null && budget > 0 ? clamp(opts.pace / budget, 0, 1) : null;
  return `<div class="meter ${over ? 'over' : ''}" title="${pct(share, 0)} of budget"><span style="width:${clamp(share, 0, 1) * 100}%"></span>${pace != null ? `<i style="left:${pace * 100}%" title="Where you’d be on an even pace"></i>` : ''}</div>`;
}
/* Progress ring (inline SVG). */
function ring(share, opts = {}) {
  const s = opts.size || 64, w = opts.width || 7, r = (s - w) / 2, p = clamp(share, 0, 1);
  const color = opts.color || (share > 1.0001 ? 'var(--neg)' : 'var(--ink-accent)');
  return `<svg class="ring" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}" role="img" aria-label="${pct(share, 0)}">
    <circle cx="${s / 2}" cy="${s / 2}" r="${r}" fill="none" stroke="var(--rule)" stroke-width="${w}"/>
    <circle class="ring-arc" cx="${s / 2}" cy="${s / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" pathLength="100" stroke-dasharray="${(p * 100).toFixed(2)} 100" transform="rotate(-90 ${s / 2} ${s / 2})"/>
    ${opts.label != null ? `<text x="50%" y="50%" text-anchor="middle" dominant-baseline="central" class="ring-label">${esc(opts.label)}</text>` : ''}</svg>`;
}
/* Sparkline (inline SVG). */
function sparkline(values, opts = {}) {
  const w = opts.w || 90, h = opts.h || 24, n = values.length;
  const box = opts.wide ? `class="spark wide" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"` : `class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"`;   // wide: stretches across its tile
  if (n < 2 || values.every(v => !v)) return `<svg ${box} aria-hidden="true"></svg>`;
  const lo = Math.min(0, ...values), hi = Math.max(...values) || 1;
  const X = i => 1 + (i / (n - 1)) * (w - 2), Y = v => h - 2 - ((v - lo) / (hi - lo || 1)) * (h - 4);
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join('');
  return `<svg ${box} aria-hidden="true"><path d="${d}L${X(n - 1)},${h}L${X(0)},${h}Z" class="spark-area" style="fill:${opts.color || 'var(--ink-accent)'}"/><path d="${d}" fill="none" stroke="${opts.color || 'var(--ink-accent)'}" stroke-width="${opts.wide ? 2 : 1.5}" stroke-linejoin="round"${opts.wide ? ' vector-effect="non-scaling-stroke"' : ''}/>${opts.wide ? '' : `<circle cx="${X(n - 1)}" cy="${Y(values[n - 1])}" r="2" fill="${opts.color || 'var(--ink-accent)'}"/>`}</svg>`;
}
function deltaChip(now, then, opts = {}) {
  if (then == null || !isFinite(then)) return '';
  const d = now - then, good = opts.inverse ? d < 0 : d > 0;
  if (Math.abs(d) < 0.5) return '<span class="chip flat">no change</span>';
  return `<span class="chip ${good ? 'good' : 'bad'}">${d > 0 ? '▲' : '▼'} ${money(Math.abs(d), { cents: false })}${opts.pct && then ? ` · ${pct(Math.abs(d / then), 0)}` : ''}</span>`;
}
function formData(root) {
  const o = {};
  $$('[name]', root).forEach(el => { o[el.dataset.key || el.name] = el.type === 'checkbox' ? el.checked : el.value; });
  return o;
}
/* iPhone and iPad: while a dialog is open, hold the page behind it still and keep the dialog inside the part of the
   screen the keyboard doesn't cover. Otherwise iOS scrolls the page under the dialog and draws the cursor in the wrong place. */
function holdPage(on) {
  const b = document.body;
  if (!isTouch()) return;
  if (on && !b.classList.contains('page-held')) { b.dataset.heldY = String(window.scrollY); b.style.top = `-${window.scrollY}px`; b.classList.add('page-held'); }
  else if (!on && b.classList.contains('page-held')) { const y = +b.dataset.heldY || 0; b.classList.remove('page-held'); b.style.top = ''; window.scrollTo(0, y); }
}
function fitModal() {
  const w = $('#modal'), vv = window.visualViewport;
  if (!w || !vv || !isTouch()) return;
  w.style.top = `${vv.offsetTop}px`; w.style.height = `${vv.height}px`; w.style.bottom = 'auto';
}
if (window.visualViewport) { visualViewport.addEventListener('resize', fitModal); visualViewport.addEventListener('scroll', fitModal); }
function emptyState(title, text, actions) {
  return `<div class="empty"><h2>${esc(title)}</h2><p>${text}</p><div class="actions">${actions || ''}</div></div>`;
}
function staleTag(date, days = state.settings.staleDays || 35) {
  if (!date) return '<span class="tag">No date</span>';
  const d = daysBetween(date, today());
  return d > days ? `<span class="tag warn" title="Updated ${d} days ago">${dateLabel(date)}</span>` : `<span class="muted">${dateLabel(date)}</span>`;
}
function tabs(param, current, list) {
  return `<nav class="tabs" role="tablist">${list.map(([id, label]) => `<button role="tab" aria-selected="${id === current}" class="${id === current ? 'on' : ''}" data-tab="${id}" data-param="${param}">${esc(label)}</button>`).join('')}</nav>`;
}

/* ================= the lock =================
   After a while with nothing happening (lockNow), and at startup when the data is encrypted (lockScreen). */
/* The card both locks show: the name, what it means, why it's locked, and the passphrase box. The boxes' ids start with `id`. */
const lockCard = (id, why, extra = '') => `<form class="lock-card" id="${id === 'lock' ? 'lock-form' : id}"><div class="brand big">${BRAND_MARK}</div><p class="brand-tag">${ORO_MEANING}<br>${ORO_TAGLINE}</p><p>${why}</p>
    <label class="field"><span>Passphrase</span><input type="password" id="${id}-pass" autocomplete="current-password" autofocus></label>
    <p class="notice bad small" id="${id}-err" hidden>That passphrase didn’t work.</p><button class="btn primary" type="submit">Unlock</button>${extra}</form>`;

/* ---------- after a while ---------- */
let _idleTimer = null;
function armAutoLock() {
  clearTimeout(_idleTimer);
  const mins = +state.settings.autoLock || 0;
  if (!Store.key || !mins || $('.lock-screen')) return;
  _idleTimer = setTimeout(lockNow, mins * 60000);
}
['mousemove', 'keydown', 'mousedown', 'touchstart', 'wheel'].forEach(ev => document.addEventListener(ev, debounce(armAutoLock, 1000), { passive: true }));
function lockNow() {
  if (!Store.key || $('.lock-screen')) return;
  UI.sticky = {}; UI.sorts = {}; UI.txSel = null;   // filters, column sorts and ticked rows start fresh after a lock
  ciReset();        // and so does a check-in
  closeTalk(); Object.assign(TALK, { draft: null, heard: '', last: null, ai: null, queue: [], aiThread: null }); UI.talkCtx = null; aiCancel(); aiThreadForget(); BANKS.key = null;
  if ($('#present')) { $('#present').remove(); document.body.classList.remove('presenting'); }
  closeModal(true);
  const wrap = document.createElement('div');
  wrap.className = 'lock-screen';
  wrap.innerHTML = lockCard('relock', 'Ọrọ̀ locked after a period of inactivity.');
  document.body.appendChild(wrap);
  document.body.classList.add('locked');
  setTimeout(() => $('#relock-pass')?.focus(), 30);
  $('#relock').onsubmit = e => {
    e.preventDefault();
    if ($('#relock-pass').value === Store.pass) { wrap.remove(); document.body.classList.remove('locked'); armAutoLock(); }
    else $('#relock-err').hidden = false;
  };
}

/* ---------- at startup ---------- */
function lockScreen(payload) {
  return new Promise(resolve => {
    const wrap = document.createElement('div');
    wrap.className = 'lock-screen';
    wrap.innerHTML = lockCard('lock', 'Your data is encrypted. Enter your passphrase to open it.', `<details><summary>Forgot it?</summary><p class="muted small">There’s no way to recover a forgotten passphrase. If you have an unencrypted backup you can open it after starting over.</p><button class="btn ghost danger-text" type="button" id="lock-reset">Erase this browser’s copy and start over</button></details>`);
    document.body.appendChild(wrap);
    document.body.classList.add('locked');
    setTimeout(() => $('#lock-pass')?.focus(), 30);
    $('#lock-form').onsubmit = async e => {
      e.preventDefault();
      const pass = $('#lock-pass').value;
      const btn = wrap.querySelector('button[type=submit]'); btn.disabled = true; btn.textContent = 'Unlocking…';
      try {
        const o = await Vault.open(payload, pass);
        Store.key = o.key; Store.salt = o.salt; Store.pass = pass;
        state = migrate(unwrap(o.data));
        wrap.remove(); document.body.classList.remove('locked'); resolve();
      } catch (err) { $('#lock-err').hidden = false; btn.disabled = false; btn.textContent = 'Unlock'; }
    };
    $('#lock-reset').onclick = async () => {
      if (!confirm('Erase the encrypted copy in this browser? Your Ọrọ̀ folder (if any) is not touched.')) return;
      try { await IDB.del('state'); await IDB.del('sync'); } catch (e) { /* ignore */ }
      try { localStorage.removeItem('keel.state'); } catch (e) { /* ignore */ }
      state = defaultState(); wrap.remove(); document.body.classList.remove('locked'); resolve();
    };
  });
}

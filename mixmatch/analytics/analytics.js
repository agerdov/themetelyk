/* MixMatch founder analytics. Plain JavaScript, no build step, no third-party code.
 *
 * This page holds no data and no secret. It asks for the passcode, trades it for a 4-hour session token from the owner-analytics
 * Edge Function (kept in sessionStorage, so closing the tab ends it), and draws what the function returns: aggregates only.
 * Everything that comes from the server is put on the page as text, never as markup.
 *
 * Shape (owner, 2026-12-18): the questions a founder asks come first, each as one card with one number, its comparison and a
 * one-line context; then two trends; then everything else behind collapsed sections. Definitions sit behind the "i" buttons,
 * limits in the last section. What each number means is in docs/rebuild/52-founder-analytics.md.
 */
(function () {
  'use strict';

  // ---- not inside another page's frame ---------------------------------------------------------------------------------
  // GitHub Pages cannot send frame-ancestors or X-Frame-Options, and a meta tag cannot carry them. So the page starts hidden
  // (analytics.css) and shows itself only when it is the top window. A page that frames it sees nothing to click, and a frame
  // that blocks scripts leaves it hidden. Nothing below runs, and no request is made, while framed.
  var framed = true;
  try { framed = window.top !== window.self; } catch (e) { framed = true; }
  if (framed) return;
  document.documentElement.classList.add('unframed');

  // ---- where the server is ---------------------------------------------------------------------------------------------
  var PROD_API = 'https://iowplamkjatrmywvhrwz.supabase.co/functions/v1/owner-analytics';
  var qs = new URLSearchParams(location.search);
  var isLocal = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  // Only a page served from this computer may be pointed at another project (a dev check); on the real site the address is fixed.
  var API = isLocal && /^https:\/\/[a-z0-9]{20}\.supabase\.co\/functions\/v1\/owner-analytics$/.test(qs.get('api') || '') ? qs.get('api') : isLocal && qs.get('api') === 'local' ? 'http://127.0.0.1:54321/functions/v1/owner-analytics' : PROD_API;
  var TOKEN_KEY = 'mm-analytics-session';
  var OPEN_KEY = 'mm-analytics-open';

  // ---- small helpers ---------------------------------------------------------------------------------------------------
  var SVG_NS = 'http://www.w3.org/2000/svg';
  function h(tag, attrs) {
    var el = document.createElement(tag);
    build(el, attrs, Array.prototype.slice.call(arguments, 2));
    return el;
  }
  function clear(el) { el.replaceChildren(); return el; }
  function sv(tag, attrs) {
    var el = document.createElementNS(SVG_NS, tag);
    build(el, attrs, Array.prototype.slice.call(arguments, 2));
    return el;
  }
  function build(el, attrs, kids) {
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'class') el.setAttribute('class', v);
      else if (k === 'style') {
        // The page's CSP forbids style attributes; the CSSOM is allowed, so set each declaration through it.
        String(v).split(';').forEach(function (d) {
          var i = d.indexOf(':');
          if (i > 0) el.style.setProperty(d.slice(0, i).trim(), d.slice(i + 1).trim());
        });
      }
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : String(v));
    });
    (function add(list) {
      list.forEach(function (kid) {
        if (kid === null || kid === undefined || kid === false) return;
        if (Array.isArray(kid)) return add(kid);
        el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
      });
    })(kids);
  }
  var NF = new Intl.NumberFormat('en-US');
  function fmt(v) { return v === null || v === undefined ? '—' : NF.format(v); }
  /** "x of y", with a percentage only once y is 20 or more (a percentage of a handful is noise). */
  function xofy(n, of) {
    if (n === null || n === undefined || of === null || of === undefined) return '—';
    return fmt(n) + ' of ' + fmt(of) + (of >= 20 ? ' (' + Math.round((n / of) * 100) + '%)' : '');
  }
  function money(cents, cur) {
    try { return new Intl.NumberFormat('en-US', { style: 'currency', currency: cur }).format(cents / 100); }
    catch (e) { return (cents / 100).toFixed(2) + ' ' + cur; }
  }
  function moneyLines(list) {
    if (!list || !list.length) return h('span', { class: 'muted' }, '—');
    return h('div', null, list.map(function (m) { return h('div', { class: 'num' }, money(m.cents, m.currency)); }));
  }
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function day(d, withYear) {
    if (!d) return '';
    var p = d.slice(0, 10).split('-');
    return MONTHS[Number(p[1]) - 1] + ' ' + Number(p[2]) + (withYear ? ', ' + p[0] : '');
  }
  function when(iso) {
    var d = new Date(iso);
    return isNaN(d) ? '' : d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  }
  function plural(n, one, many) { return fmt(n) + ' ' + (n === 1 ? one : (many || one + 's')); }

  // ---- what each number means ------------------------------------------------------------------------------------------
  var DEFS = {
    active: 'A person is active on a day when they opened MixMatch on their screen or recorded a matchup that day. "Recorded" entered at least one matchup themselves; "only looked" opened it and recorded nothing. Being put in someone else\'s matchup, getting a notification or an email, and anything the app does in the background are not activity. Your own accounts and test accounts are never counted.',
    windows: 'Today is the day so far. "Last 7 days" and "last 30 days" are rolling: they end today and include it, and each is compared with the same number of days just before it. Each person counts once per window however often they came.',
    average: 'The line is the average of that day and the six before it, so one busy evening does not look like a trend. It starts once seven days have been measured and ends yesterday, because today is not over.',
    feed: 'New accounts, recorded matchups, new friendships, claimed history, purchases and refunds, newest first. Opening the app is not listed: only the day is kept, not the time. Tap a name for that person.',
    totals: 'Everything up to now. Guests are players without an account; claimed ones have become someone\'s account. Matchups include those carried over from the old app. Paying: a real, not refunded purchase. Complimentary: a live gift or promo.',
    journey: 'New accounts at least 7 days old that started in the range. Recorded: their own first matchup within 7 days. Came back: recorded again on another day within 14 days, of those at least 14 days past the first. Paid: up to now.',
    limits: 'Free accounts within two of a free limit, or past it. Recording is always unlimited: the history window only sets how many matchups in each sport a Free account can look back on. People active most recently come first.',
    top: 'Who recorded the most matchups in the range, and on how many different days.',
    country: 'Known in one of two ways: the country of the store or card someone bought Pro with, or the region their phone is set to. The second is a setting, not a location, so it is approximate. A time zone alone is never turned into a country, and nobody is asked.',
    about: 'From the optional questions and the old app\'s survey. An age given in the old survey is moved on by the years since. Only counts are shown, and never for fewer than five people.',
    always: 'Test accounts, imported (old app) matchups and deleted matchups are never counted. Days are local days in America/Chicago. A "new" account was made on or after 2026-12-09 and was not carried over from the old app; carried-over accounts are reported apart. Three different things are counted and never mixed: new accounts (created, verified or not), verified accounts (the email address was proven by its code) and activated customers (a new account that recorded a matchup within 7 days of when it could first be used). An account does not need to be verified to be activated.',
    code_requests: 'Distinct email addresses that asked for a sign-up code in the range. Resends and repeat tries collapse into one. Code emails have been logged only since the day shown.',
    accounts_created: 'New accounts created in the range, whether or not their email address is ever verified. Since 2026-12-18 an account can be used at once and its address is verified later (or never); before that the account row existed from the first code request, so people who never entered the code are counted here too.',
    verified: 'New accounts whose email address was verified (the code entered) in the range, not necessarily created in it. Not the same as activated: an unverified account can play, and a verified one may never record. Accounts made before 2026-12-18 count as verified from the moment they were confirmed.',
    verified_24h: 'Of the accounts created in the range: address verified within 24 hours, verified later, or still not verified now. Not verified is not a failed sign-up: those accounts can still be used and are counted in activation below.',
    accounts_total: 'Every account that could be used by the end of the range, verified or not, split into new accounts and accounts carried over from the old app. The verified count is the part whose address is proven.',
    activation: 'New accounts that could first be used in the range and are at least 7 days old, and what they did in their first 7 days from that moment: recorded a matchup (this is activated; verified or not), arrived with history a friend had recorded (they claimed a guest as they verified), appeared in someone else\'s matchup, or opened the app (2.1.0 and later only). Accounts under 7 days old are left out of the fractions until their week is up.',
    recorders: 'Accounts that created at least one counted matchup in the range, whether or not they played in it. Edits do not count.',
    matchups: 'Counted matchups created in the range (by the day they were recorded, not played).',
    two_plus: 'Recorders with a counted matchup on two or more different local days inside the range.',
    first_time: 'New accounts whose very first counted matchup was recorded in the range.',
    reactivated: 'Accounts carried over from the old app that recorded their first counted matchup in this app in the range. A returning host, not an acquisition.',
    appeared: 'Accounts that played in a matchup someone else recorded in the range and recorded none themselves. This measures their host\'s activity, not theirs.',
    opened_only: 'Accounts that opened the app in the range but neither recorded nor appeared in a matchup. Needs MixMatch 2.1.0 or later on their phone; people still on 2.0.0 look absent here.',
    population: 'What each account (verified or not) had done by the end of the range: recorder (created a counted matchup), recorded only (appears in others\' matchups, created none), or neither. A recorded-only account that starts recording moves to recorder.',
    repeat: 'Of recorders whose first counted matchup fell in the range and is at least 7 or 14 days old: how many recorded again on a later local day within 7 or 14 days. Carried-over accounts are shown apart: they are returning hosts.',
    host: 'Of recorders whose first matchup fell in the range: how many recorded again in days 1-30, 31-60, 61-90 or 121-150 after their first. Only recorders old enough to have lived through the whole window are counted.',
    account: 'Of new accounts that could first be used in the range (from the first day app opens were collected): how many opened the app or recorded in each window after that, split by what they had done by then. App opens exist for 2.1.0 and later only.',
    player_to_host: 'Of accounts first seen in someone else\'s matchup in the range (at least 30 days ago): how many went on to record their own matchup within 30 days.',
    poker: 'Recurring poker hosts: recorded poker nights on 3 or more different dates, counting only nights both played and recorded in the 60 days before the end of the range (old nights typed in afterwards do not count), out of everyone who recorded a poker night in those 60 days.',
    sports: 'Counted matchups created in the range, by sport, and how many different accounts recorded them.',
    guests_created: 'Guests (players without an account) created by counted accounts in the range, and how many have no counted matchup yet.',
    guests_claimed: 'Guests claimed by a real account in the range. A claim through an accepted link offer counts as "by link", otherwise "by email".',
    guest_conv: 'Of guests whose first counted matchup fell in the range and is at least 60 days old: how many were claimed within 60 days of it. Guests that never played are not failures and are counted apart.',
    limit: 'Free accounts (no Pro of any kind) stopped at the guest limit in the range, out of free accounts that added a guest or were stopped. "At the limit now" is a current count, not a range count.',
    history_shared: 'Accounts that shared or copied a history message in the range (the "Send history" feature).',
    offer: 'Accounts that were shown the Pro offer in the range, and what they did with it: started a purchase, cancelled in the store sheet, or hit a store error. Counted per account, not per view. iPhone only.',
    paid: 'Real purchases only (App Store, Google Play, web): not sandbox (TestFlight, App Review), not refunded. "New in range" counts the first real purchase per account in the range. The money itself is under Revenue.',
    first_game: 'New accounts that could first be used in the range and are at least 7 days old: how soon they entered their own first matchup, and in which sport. The time runs from when the account could first be used (since 2026-12-18 that is the moment it was made). A matchup someone else recorded with them in it does not count, and neither does one they deleted.',
    by_source: 'New accounts that started in the range, by what they answered to "How\'d you hear about us?". Recorded: a first matchup within 7 days, of accounts at least 7 days old. Another day: recorded again on a later local day within 14 days of that first matchup, of those at least 14 days past it. Saw the offer and Paid are up to now. Self-reported, so an ad and an ordinary post on the same app are easy to mix up.',
    revenue: 'Money charged in production by the App Store, Google Play and on the web, from the purchase events RevenueCat sends, by the day of the charge and in the currency paid. Refunds are taken off. TestFlight and App Review (sandbox), complimentary grants and your own test accounts are never in it. Counted since the day shown.',
    proceeds: 'RevenueCat\'s estimate, in US dollars, of what is left after the store\'s share or card fee and tax. The store\'s own payment report is the final word.',
    stuck: 'Production charges more than 15 minutes old, not refunded and not moved to another account, where no Pro purchase was ever written for the account. A current count, not tied to the range. Anything above 0 needs a look.',
    silent: 'Accounts whose store record says they paid while no charge event ever arrived for them. Then the revenue shown is too low: compare it with RevenueCat. A current count, not tied to the range.',
    restore: 'Accounts that tapped Restore purchases and what they got: Pro back, nothing found, or an error. "Paid, not confirmed at once" is an account the store charged while the app could not yet see Pro; most clear by themselves within minutes. iPhone only, from the first update that counts them.',
    complimentary: 'Accounts with a complimentary (manual or promo) Pro grant that is live right now. A current count: it is not tied to the range and is never counted as paid.',
    pro_conv: 'Of accounts first shown the Pro offer in the range at least 30 days ago: how many paid for real within 30 days of the first view.',
    acquisition: 'What new accounts answered to "How\'d you hear about us?", as they gave it. "Skipped" is a person who finished the questions without choosing; "No answer" is nothing on record (older accounts, or they never got to the question). The free text beside "Other" is never a channel. People who arrived by claiming history are not asked and have their own row. Counted by when the account was created; verified and activated are counted apart. This is self-reported, not verified campaign attribution.',
    spend: 'Money you entered by hand or imported from a Meta Ads Manager file. Days with no entry count as no spend. Currencies are never added together.',
    cost: 'Spend divided by people: per sign-up (new accounts created), per verified account (address verified in the range), and per activated customer (a new account at least 7 days old that recorded a matchup within 7 days of starting; verified or not). Channels are what people said when asked, so a cost per channel is an indication, not proof of what a campaign caused.',
    health: 'Operational problems that are still unresolved in the last 24 hours, from the same checks as the founder digest. A failure that retried and succeeded is not a problem. Sandbox purchase events (TestFlight, App Review) and problems that already cleared are shown as information, never as something to fix.',
    compare: 'The previous period is the same number of days, ending the day before this range starts. A comparison is shown only when that whole period was measured: new-account data begins 2026-12-09, and event counts (app opens, offers, guest-limit hits) later. A percentage appears only when the previous value was 20 or more; below that the difference is written out. "No earlier data" means the number was not measured then, which is not the same as zero.',
  };

  // ---- state -----------------------------------------------------------------------------------------------------------
  var state = { token: null, range: '30d', compare: true, data: null, loading: false, spend: null, open: {}, folds: {} };
  try { state.token = sessionStorage.getItem(TOKEN_KEY); } catch (e) { /* storage may be blocked: the session then lasts until reload */ }
  try { state.open = JSON.parse(sessionStorage.getItem(OPEN_KEY) || '{}') || {}; } catch (e) { state.open = {}; }
  var root = document.getElementById('app');

  function rememberOpen() { try { sessionStorage.setItem(OPEN_KEY, JSON.stringify(state.open)); } catch (e) { /* kept in memory only */ } }

  function signOut(message) {
    state.token = null; state.data = null; state.spend = null;
    try { sessionStorage.removeItem(TOKEN_KEY); } catch (e) { /* nothing to remove */ }
    renderGate(message || '');
  }

  function api(action, body) {
    var headers = { 'Content-Type': 'application/json' };
    if (state.token) headers.Authorization = 'Bearer ' + state.token;
    return fetch(API, { method: 'POST', headers: headers, cache: 'no-store', referrerPolicy: 'no-referrer', body: JSON.stringify(Object.assign({ action: action }, body || {})) })
      .then(function (res) {
        return res.json().catch(function () { return null; }).then(function (json) {
          if (res.status === 401 && action !== 'login') { signOut('Your session ended. Enter the passcode again.'); throw new Error('session ended'); }
          if (!res.ok) {
            var err = new Error((json && json.error) || 'Request failed (' + res.status + ')');
            err.status = res.status; err.body = json; err.retryAfter = Number(res.headers.get('Retry-After')) || 0;
            throw err;
          }
          return json;
        });
      }, function () { var e = new Error('Could not reach the server.'); e.status = 0; throw e; });
  }

  // ---- brand -----------------------------------------------------------------------------------------------------------
  function brand(big) {
    return h('div', { class: 'brand' + (big ? ' big' : '') },
      h('img', { src: './mark.png', alt: '', width: big ? 56 : 36, height: big ? 54 : 35, 'aria-hidden': 'true' }),
      h('div', { class: 'wordmark' }, h('span', { class: 'wm' }, 'MixMatch'), h('span', { class: 'wm-sub' }, 'Analytics')));
  }

  // ---- sign-in ---------------------------------------------------------------------------------------------------------
  function renderGate(message) {
    var input = h('input', { type: 'password', name: 'passcode', autocomplete: 'current-password', 'aria-label': 'Passcode', required: true, maxlength: 200, class: 'field' });
    var err = h('p', { class: 'err', role: 'alert' }, message);
    var button = h('button', { class: 'btn primary', type: 'submit' }, 'Open');
    var form = h('form', { onsubmit: function (ev) {
      ev.preventDefault();
      button.disabled = true; err.textContent = '';
      api('login', { passcode: input.value }).then(function (r) {
        state.token = r.token;
        try { sessionStorage.setItem(TOKEN_KEY, r.token); } catch (e) { /* kept in memory only */ }
        input.value = '';
        start();
      }).catch(function (e) {
        button.disabled = false;
        if (e.status === 401) err.textContent = 'That passcode was not accepted.';
        else if (e.status === 429) err.textContent = 'Too many attempts. Try again in about ' + Math.max(1, Math.ceil((e.retryAfter || 900) / 60)) + ' minutes.';
        else if (e.status === 503) err.textContent = 'The analytics service is not available.';
        else err.textContent = e.message || 'Something went wrong.';
        input.select();
      });
    } }, h('label', { class: 'f' }, 'Passcode', input), button, err);
    root.replaceChildren(h('div', { class: 'gate' }, brand(true), h('p', { class: 'muted small' }, 'Private. Enter the passcode to continue.'), form));
    input.focus();
  }

  // ---- the frame -------------------------------------------------------------------------------------------------------
  var content, homeBox, stamp, compareBox, refreshBtn;
  function renderApp() {
    var seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Date range' }, [['7d', '7 days'], ['30d', '30 days'], ['90d', '90 days'], ['all', 'All']].map(function (r) {
      return h('button', { type: 'button', 'aria-pressed': String(state.range === r[0]), 'data-range': r[0], onclick: function () { state.range = r[0]; syncControls(); load(false); } }, r[1]);
    }));
    compareBox = h('input', { type: 'checkbox', checked: state.compare, onchange: function (e) { state.compare = e.target.checked; if (state.data) renderData(); } });
    refreshBtn = h('button', { class: 'btn small', type: 'button', onclick: function () { loadHome(true); load(true); }, 'aria-label': 'Refresh the numbers' }, 'Refresh');
    stamp = h('span', { class: 'stamp' });
    content = h('div', { id: 'content' });
    homeBox = h('div', { id: 'home' });
    root.replaceChildren(
      h('header', { class: 'top' }, brand(false), h('div', { class: 'bar' }, refreshBtn, h('button', { class: 'btn small', type: 'button', onclick: function () { signOut('Signed out.'); } }, 'Sign out'))),
      homeBox,
      h('div', { class: 'sechead' }, h('h2', null, 'A closer look')),
      h('div', { class: 'bar controls' }, seg, h('label', { class: 'check small' }, compareBox, 'Compare'), stamp),
      content
    );
    syncControls();
  }
  function syncControls() {
    root.querySelectorAll('[data-range]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-range') === state.range)); });
    compareBox.disabled = state.range === 'all';
    compareBox.parentNode.hidden = state.range === 'all';
  }

  function start() {
    renderApp();
    loadHome(false);
    load(false);
    loadSpendLists();
  }

  function load(refresh) {
    state.loading = true;
    refreshBtn.disabled = true;
    content.replaceChildren(h('p', { class: 'spin' }, 'Loading…'));
    return api('overview', { range: state.range, refresh: !!refresh }).then(function (data) {
      state.data = data; state.loading = false; refreshBtn.disabled = false;
      renderData();
    }).catch(function (e) {
      state.loading = false; if (refreshBtn) refreshBtn.disabled = false;
      if (e.message === 'session ended') return;
      content.replaceChildren(h('div', { class: 'note' }, 'Could not load the numbers: ' + (e.message || 'unknown error') + '. '), h('button', { class: 'btn', type: 'button', onclick: function () { load(false); } }, 'Try again'));
    });
  }

  function loadSpendLists() {
    return api('spend_list').then(function (r) { state.spend = r; if (state.data) renderSpendLists(); }).catch(function () { /* the lists show their own empty state */ });
  }

  // ---- building blocks -------------------------------------------------------------------------------------------------
  function infoButton(text) {
    var p = h('p', { class: 'help', hidden: true }, text);
    var b = h('button', { class: 'info', type: 'button', 'aria-label': 'What this measures', 'aria-expanded': 'false', onclick: function (ev) {
      ev.preventDefault(); ev.stopPropagation();
      p.hidden = !p.hidden; b.setAttribute('aria-expanded', String(!p.hidden));
    } }, 'i');
    return { button: b, text: p };
  }

  /** The state of event-based numbers for a range: none (not measured), partial (counted only from a later day) or full. */
  function evState(since, range) {
    if (!since || since > range.to) return { kind: 'none', since: since };
    if (!range.from || since > range.from) return { kind: 'partial', since: since };
    return { kind: 'full', since: since };
  }
  function naText(ev) {
    return ev.since ? 'Not measured in this range (event counts begin ' + day(ev.since, true) + ')' : 'Not measured before 2.1.0 reaches people';
  }

  // New-account data begins here: before it nothing could have been recorded, so an earlier period is "no data", not zero.
  var MEASURE_START = '2026-12-09';
  /** What the comparison covers: off, available (the whole previous period is on or after the start of data) or not available. */
  function compareStatus() {
    var r = state.data && state.data.range;
    if (!state.compare || !r || r.key === 'all' || !r.previous) return { on: false };
    return { on: true, from: r.previous.from, to: r.previous.to, measured: r.previous.from >= MEASURE_START };
  }
  /** o: since (first day this number was measured; default: the day new-account data began), fmt (how to write a value), min (below this a percentage is noise). */
  function delta(cur, prev, o) {
    o = o || {};
    var c = compareStatus();
    if (!c.on || cur === null || cur === undefined) return null;
    // The server leaves a previous-period number empty when it was not measured then: that is "no data", not zero.
    if (prev === null || prev === undefined) return c.measured ? h('span', { class: 'delta flat' }, 'no earlier data') : null;
    var start = o.since || MEASURE_START;
    // Not measured for the whole previous period: no comparison at all (the line above the cards says why), never "up from 0".
    if (start && c.from < start) return c.measured ? h('span', { class: 'delta flat' }, 'no earlier data') : null;
    var f = o.fmt || fmt, min = o.min === undefined ? 20 : o.min;
    var diff = cur - prev;
    var cls = diff > 0 ? 'up' : diff < 0 ? 'down' : 'flat';
    var text, speech;
    if (diff === 0) { text = '• same as before'; speech = 'unchanged from ' + f(prev); }
    else if (prev === 0) { text = '▲ up from 0'; speech = 'up from 0 in the previous period'; }
    else if (prev < min) { text = (diff > 0 ? '▲ ' : '▼ ') + f(Math.abs(diff)) + ' vs ' + f(prev); speech = (diff > 0 ? 'up ' : 'down ') + f(Math.abs(diff)) + ' from ' + f(prev); }
    else { var pc = Math.round((diff / prev) * 100); text = (diff > 0 ? '▲ ' : '▼ ') + Math.abs(pc) + '% vs ' + f(prev); speech = (diff > 0 ? 'up ' : 'down ') + Math.abs(pc) + ' percent from ' + f(prev); }
    return h('span', { class: 'delta ' + cls, 'aria-label': speech + ' in the previous period' }, text);
  }
  /** One short line under the controls instead of a repeated phrase on every card. */
  function compareLine() {
    var c = compareStatus();
    if (!c.on) return null;
    var span = day(c.from) + ' – ' + day(c.to, true);
    var i = infoButton(DEFS.compare);
    if (c.measured) return h('div', { class: 'cmp' }, h('span', null, 'Compared with ' + span), i.button, i.text);
    return h('div', { class: 'cmp' }, h('span', null, 'No comparison: the previous period (' + span + ') is before data began on ' + day(MEASURE_START, true) + '. That is "not available", not zero.'), i.button, i.text);
  }

  /** opts: label, value (number or text), na (text shown instead of a value), sub, help, cur/prev for the comparison. */
  function tile(opts) {
    var help = opts.help ? infoButton(opts.help) : null;
    var text = typeof opts.value === 'number' ? fmt(opts.value) : opts.value;
    // A long figure gets a smaller type size instead of being broken across lines or cut off.
    var size = typeof text === 'string' && text.length > 12 ? ' xlong' : typeof text === 'string' && text.length > 8 ? ' long' : '';
    var valueEl = opts.na ? h('div', { class: 'value na' }, opts.na) : h('div', { class: 'value' + size }, text);
    return h('div', { class: 'tile' },
      h('div', { class: 'label' }, h('span', null, opts.label), help && help.button),
      valueEl,
      opts.sub ? h('div', { class: 'sub' }, opts.sub) : null,
      !opts.na && opts.cur !== undefined ? h('div', null, delta(opts.cur, opts.prev, { since: opts.since, fmt: opts.dfmt, min: opts.dmin })) : null,
      help && help.text);
  }
  function evTile(opts, ev) {
    if (ev.kind === 'none') return tile({ label: opts.label, help: opts.help, na: naText(ev) });
    var o = Object.assign({}, opts);
    o.since = ev.since;
    if (ev.kind === 'partial') o.sub = (opts.sub ? opts.sub + ' · ' : '') + 'counted from ' + day(ev.since);
    return tile(o);
  }

  /** A decision card: the question, one number, its comparison, one line of context, and a sparkline when there is a series.
   *  q: question; label: metric name; value; na; sub; cur/prev; spark: [numbers or null]; help. */
  function card(o) {
    var help = o.help ? infoButton(o.help) : null;
    var text = typeof o.value === 'number' ? fmt(o.value) : o.value;
    var size = typeof text === 'string' && text.length > 12 ? ' xlong' : typeof text === 'string' && text.length > 8 ? ' long' : '';
    return h('div', { class: 'qcard' },
      h('div', { class: 'q' }, o.q),
      h('div', { class: 'label' }, h('span', null, o.label), help && help.button),
      o.na ? h('div', { class: 'value na' }, o.na) : h('div', { class: 'value' + size }, text),
      o.extra || null,
      h('div', { class: 'row' },
        !o.na && o.cur !== undefined ? delta(o.cur, o.prev, { since: o.since, fmt: o.dfmt, min: o.dmin }) : null,
        o.spark && o.spark.some(function (v) { return v !== null; }) ? sparkline(o.spark) : null),
      o.sub ? h('div', { class: 'sub' }, o.sub) : null,
      help && help.text);
  }
  function sparkline(values) {
    var W = 72, H = 22, n = values.length;
    var known = values.filter(function (v) { return v !== null; });
    var max = Math.max.apply(null, known.concat([1]));
    var x = function (i) { return n > 1 ? (i / (n - 1)) * (W - 2) + 1 : W / 2; };
    var y = function (v) { return H - 2 - (v / max) * (H - 4); };
    var d = '', open = false;
    values.forEach(function (v, i) { if (v === null) { open = false; return; } d += (open ? 'L' : 'M') + x(i).toFixed(1) + ',' + y(v).toFixed(1) + ' '; open = true; });
    return sv('svg', { class: 'spark', viewBox: '0 0 ' + W + ' ' + H, width: W, height: H, 'aria-hidden': 'true' },
      sv('path', { d: d, fill: 'none', stroke: 'var(--c1)', 'stroke-width': 1.75, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
  }

  /** A collapsed section: title, a one-line summary of its key figures, and the body behind it. Open state is remembered. */
  function section(id, title, summary, body) {
    var open = state.open[id] === true;
    return h('details', { class: 'sec', id: id, open: open, ontoggle: function (e) { state.open[id] = e.target.open; rememberOpen(); } },
      h('summary', null, h('h2', null, title), summary ? h('span', { class: 'sum' }, summary) : null),
      h('div', { class: 'body' }, body));
  }
  function sub3(text, helpText) {
    var i = helpText ? infoButton(helpText) : null;
    return h('div', null, h('div', { class: 'h3row' }, h('h3', null, text), i && i.button), i && i.text);
  }
  function note(text, plain) { return h('div', { class: 'note' + (plain ? ' plain' : '') }, text); }
  function table(head, rows, opts) {
    opts = opts || {};
    return h('div', { class: 'scroll' }, h('table', null,
      h('thead', null, h('tr', null, head.map(function (c, i) { return h('th', { class: opts.num && opts.num.indexOf(i) >= 0 ? 'num' : null }, c); }))),
      h('tbody', null, rows.map(function (r) { return h('tr', null, r.map(function (c, i) { return h('td', { class: opts.num && opts.num.indexOf(i) >= 0 ? 'num' : (opts.wrap && opts.wrap.indexOf(i) >= 0 ? 'wrap' : null) }, c); })); }))));
  }
  var toastTimer = null;
  function toast(text) {
    var el = document.getElementById('toast');
    if (!el) { el = h('div', { id: 'toast', class: 'toast', role: 'status' }); document.body.append(el); }
    el.textContent = text; el.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { el.hidden = true; }, 3500);
  }
  function emptyNote(text) { return h('p', { class: 'muted small' }, text); }

  // ---- charts: hand-written SVG ----------------------------------------------------------------------------------------
  function niceMax(max) {
    if (max <= 4) return Math.max(2, Math.ceil(max / 2) * 2);
    var pow = Math.pow(10, Math.floor(Math.log10(max)));
    var steps = [1, 2, 2.5, 5, 10];
    var step = steps.find(function (s) { return s * pow >= max / 4; }) * pow;
    return Math.ceil(max / step) * step;
  }
  /** kind: 'column' or 'line'. series: [{label, values (null = not measured)}]. partial: index of a still-running last period. */
  function trendChart(opts) {
    var labels = opts.labels, series = opts.series, kind = opts.kind || 'column';
    var columns = series.filter(function (s) { return kind === 'column' && !s.line; });
    var wrap = h('div', { class: 'chart' });
    var colors = ['var(--c1)', 'var(--c2)'];
    var legend = h('div', { class: 'legend' }, opts.title ? h('b', null, opts.title) : null, series.map(function (s, i) { return h('span', null, h('i', { style: 'background:' + colors[i] }), s.label); }));
    var plot = h('div');
    var tip = h('div', { class: 'tip', hidden: true });
    var all = [].concat.apply([], series.map(function (s) { return s.values; })).filter(function (v) { return v !== null; });
    var unknownAll = all.length === 0;
    var tableView = h('details', { class: 'tv' }, h('summary', null, 'Table view'),
      table(['Period'].concat(series.map(function (s) { return s.label; })), labels.map(function (l, i) {
        return [l + (opts.partial === i ? ' (so far)' : '')].concat(series.map(function (s) { return s.values[i] === null ? 'not measured' : fmt(s.values[i]); }));
      }), { num: series.map(function (s, i) { return i + 1; }) }));
    wrap.append(legend, plot, tip, tableView);

    function draw() {
      var W = Math.max(240, Math.round(wrap.clientWidth || 320));
      var H = 150, P = { t: 10, r: 8, b: 22, l: 32 };
      var n = labels.length;
      var yMax = niceMax(Math.max(0, Math.max.apply(null, all.concat([0]))));
      var pw = W - P.l - P.r, ph = H - P.t - P.b, slot = n ? pw / n : pw;
      var x = function (i) { return P.l + slot * i + slot / 2; };
      var y = function (v) { return P.t + ph - (v / yMax) * ph; };
      var svg = sv('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': series.map(function (s) { return s.label; }).join(' and ') + ' over time' });
      [0, yMax / 2, yMax].filter(function (t, i, a) { return Number.isInteger(t) && a.indexOf(t) === i; }).forEach(function (t) {
        svg.append(sv('line', { class: 'grid', x1: P.l, x2: W - P.r, y1: y(t), y2: y(t) }), sv('text', { x: P.l - 6, y: y(t) + 4, 'text-anchor': 'end' }, fmt(t)));
      });
      var idx = n <= 1 ? [0] : n === 2 ? [0, 1] : [0, Math.floor((n - 1) / 2), n - 1];
      idx.forEach(function (i) { svg.append(sv('text', { x: x(i), y: H - 6, 'text-anchor': i === 0 && n > 2 ? 'start' : i === n - 1 && n > 2 ? 'end' : 'middle' }, labels[i])); });
      if (kind === 'column') {
        var bw = Math.max(2, Math.min(22, (slot - 3) / columns.length));
        columns.forEach(function (s, si) {
          s.values.forEach(function (v, i) {
            if (v === null || v <= 0) return;
            var bh = Math.max(2, (v / yMax) * ph);
            svg.append(sv('rect', { x: x(i) - (bw * columns.length) / 2 + bw * si, y: P.t + ph - bh, width: Math.max(1, bw - 1), height: bh, rx: Math.min(3, bw / 2), fill: colors[si], opacity: opts.partial === i ? 0.5 : 1 }));
          });
        });
      }
      if (kind !== 'column' || columns.length < series.length) {
        series.forEach(function (s, si) {
          if (columns.indexOf(s) >= 0) return;
          var d = '', open = false;
          s.values.forEach(function (v, i) { if (v === null) { open = false; return; } d += (open ? 'L' : 'M') + x(i) + ',' + y(v) + ' '; open = true; });
          svg.append(sv('path', { d: d, fill: 'none', stroke: colors[si], 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
          s.values.forEach(function (v, i) { if (v !== null && n <= 40 && !s.line) svg.append(sv('circle', { cx: x(i), cy: y(v), r: 2.5, fill: colors[si] })); });
        });
      }
      var hit = sv('rect', { x: P.l, y: P.t, width: pw, height: ph, fill: 'transparent' });
      var move = function (ev) {
        var r = svg.getBoundingClientRect();
        var i = Math.min(n - 1, Math.max(0, Math.floor(((ev.clientX - r.left) / r.width * W - P.l) / slot)));
        tip.replaceChildren(h('div', null, h('b', null, labels[i] + (opts.partial === i ? ' (so far)' : ''))), series.map(function (s, si) {
          return h('div', null, h('span', { style: 'color:' + colors[si] }, '● '), s.label + ': ', s.values[i] === null ? 'not measured' : fmt(s.values[i]));
        }));
        tip.hidden = false;
        tip.style.left = Math.max(0, Math.min(wrap.clientWidth - tip.offsetWidth, x(i) / W * r.width - tip.offsetWidth / 2)) + 'px';
      };
      hit.addEventListener('pointermove', move); hit.addEventListener('pointerdown', move);
      hit.addEventListener('pointerleave', function () { tip.hidden = true; });
      svg.append(hit);
      plot.replaceChildren(svg);
    }
    if (unknownAll && opts.na) { plot.replaceChildren(note(opts.na, true)); return wrap; }
    draw();
    if (typeof ResizeObserver !== 'undefined') {
      var last = wrap.clientWidth;
      new ResizeObserver(function () { if (wrap.clientWidth !== last) { last = wrap.clientWidth; draw(); } }).observe(wrap);
    }
    return wrap;
  }

  function seriesLabel(p, bucket) { return bucket === 'week' ? 'Week of ' + day(p.start) : day(p.start); }
  function partialIndex(pts) { for (var i = 0; i < pts.length; i++) if (pts[i].partial) return i; return -1; }

  // ---- the data --------------------------------------------------------------------------------------------------------
  function renderData() {
    var o = state.data;
    var r = o.range;
    stamp.textContent = (r.from ? day(r.from) + ' – ' + day(r.to, true) : 'All time to ' + day(r.to, true)) + ' · as of ' + when(o.data_as_of);
    var G = o.growth.current, Gp = o.growth.previous, R = o.recording.current, Rp = o.recording.previous, RT = o.retention.current;
    var S = o.sports.current, Sp = o.sports.previous, GU = o.guests.current, GUp = o.guests.previous, PR = o.pro.current, PRp = o.pro.previous;
    var A = o.acquisition.current;
    var expand = h('div', { class: 'expand small' },
      h('button', { class: 'linkish', type: 'button', onclick: function () { setAll(true); } }, 'Expand all'),
      ' · ',
      h('button', { class: 'linkish', type: 'button', onclick: function () { setAll(false); } }, 'Collapse all'));
    // a problem is said near the top; "nothing needs attention" waits below
    var health = healthStatus(o.health), trouble = / bad/.test(' ' + health.className);
    build(clear(content), null, [
      compareLine(),
      trouble ? health : null,
      journey(o.funnel && o.funnel.current, PR),
      sportsSection(o, S, Sp),
      limitsSection(o.people),
      topSection(o.people),
      audienceSection(o.audience),
      sourcesSection(o, A, o.funnel && o.funnel.current),
      h('div', { class: 'sechead' }, h('h2', null, 'Everything else'), expand),
      trouble ? null : health,
      section('questions', 'Eight questions, with trends', 'New customers, activation, recording, return, poker, guests, money, marketing', [glance(o, G, Gp, R, Rp, RT, S, Sp, GU, GUp, PR, PRp), trends(o)]),
      growthSection(o, G, Gp, o.funnel && o.funnel.current),
      recordingSection(o, R, Rp, RT),
      guestsSection(o, GU, GUp),
      proSection(o, PR, PRp, o.purchases && o.purchases.current),
      spendSection(o),
      manageSection(o),
      gapsSection(o),
      h('footer', { class: 'page' }, 'This page holds no data of its own. Numbers come from the owner-analytics function when you open or refresh it. Generated ' + when(o.generated_at) + '.')]);
    renderSpendLists();
  }
  function setAll(open) {
    content.querySelectorAll('details.sec').forEach(function (d) { d.open = open; });
  }

  // ---- Overview: who is active, today, the newest activity, lifetime totals ----------------------------------------------
  function loadHome(refresh) {
    homeBox.replaceChildren(h('p', { class: 'spin' }, 'Loading…'));
    return api('home', { refresh: !!refresh }).then(renderHome).catch(function (e) {
      if (e.message === 'session ended') return;
      homeBox.replaceChildren(h('div', { class: 'note' }, 'Could not load the overview: ' + (e.message || 'unknown error') + '. '), h('button', { class: 'btn', type: 'button', onclick: function () { loadHome(false); } }, 'Try again'));
    });
  }
  function windowCard(o, key, title, prevText, prevLabel) {
    var w = o.windows[key], p = o.windows[key + '_prev'];
    // a window that starts before opens were collected is not compared: the earlier one would look too small
    var comparable = p && !p.partial;
    var diff = comparable ? w.active - p.active : null;
    return h('div', { class: 'qcard' },
      h('div', { class: 'q' }, title),
      h('div', { class: 'value' }, fmt(w.active)),
      h('div', { class: 'sub' }, fmt(w.recorded) + ' recorded · ' + fmt(w.active - w.recorded) + ' only looked'),
      comparable ? h('div', { class: 'delta ' + (key === 'dau' ? 'flat' : diff > 0 ? 'up' : diff < 0 ? 'down' : 'flat') }, key === 'dau' ? fmt(p.active) + ' ' + prevText : (diff > 0 ? '+' : '') + fmt(diff) + ' ' + prevText)
        : h('div', { class: 'delta flat' }, w.partial ? (o.events_since ? 'Opens counted since ' + day(o.events_since) : 'Opens not counted yet') : 'No complete ' + prevLabel + ' before it yet'));
  }
  function renderHome(o) {
    var T = o.totals, D = o.day, pts = o.series || [];
    var act = infoButton(DEFS.active + ' ' + DEFS.windows), feedInfo = infoButton(DEFS.feed), totalInfo = infoButton(DEFS.totals);
    var small = function (label, value, sub) { return h('div', { class: 'tile' }, h('div', { class: 'label' }, label), h('div', { class: 'value' }, fmt(value)), sub ? h('div', { class: 'sub' }, sub) : null); };
    build(clear(homeBox), null, [
      h('div', { class: 'sechead' }, h('h2', null, 'Overview'), h('span', { class: 'stamp' }, 'as of ' + when(o.data_as_of))),
      h('div', { class: 'h3row' }, h('h3', null, 'People active'), act.button), act.text,
      h('div', { class: 'cards three' },
        windowCard(o, 'dau', 'Today so far', 'yesterday, all day', 'day'),
        windowCard(o, 'wau', 'Last 7 days', 'vs the 7 days before', '7 days'),
        windowCard(o, 'mau', 'Last 30 days', 'vs the 30 days before', '30 days')),
      h('div', { class: 'panel gap' }, trendChart({ kind: 'column', title: 'Active each day', labels: pts.map(function (p) { return day(p.day); }), partial: pts.length - 1, na: 'App opens are not counted here yet.',
        series: [{ label: 'People active', values: pts.map(function (p) { return p.active; }) }, { label: '7-day average', line: true, values: pts.map(function (p, i) { return i === pts.length - 1 ? null : p.avg7; }) }] }), h('div', { class: 'muted small' }, DEFS.average)),
      h('div', { class: 'h3row' }, h('h3', null, 'Today')),
      h('div', { class: 'tiles four' }, small('New accounts', D.accounts), small('Active', D.active, fmt(D.recorded_by) + ' recorded'), small('Matchups recorded', D.matchups), small('Purchases', D.purchases)),
      h('div', { class: 'panel gap' }, h('div', { class: 'h3row' }, h('h3', null, 'Recent activity'), feedInfo.button), feedInfo.text, feedList(o.feed)),
      h('div', { class: 'panel gap' }, h('div', { class: 'h3row' }, h('h3', null, 'Lifetime totals'), totalInfo.button), totalInfo.text,
        h('div', { class: 'kv' },
          h('span', null, 'Accounts ', h('b', null, fmt(T.accounts))), h('span', null, 'Guests ', h('b', null, fmt(T.guests)), T.guests_claimed ? ' (+' + fmt(T.guests_claimed) + ' claimed)' : null),
          h('span', null, 'Matchups ', h('b', null, fmt(T.matchups)), T.matchups_imported ? ' (' + fmt(T.matchups_imported) + ' from the old app)' : null),
          h('span', null, 'Paying ', h('b', null, fmt(T.paying))), h('span', null, 'Complimentary Pro ', h('b', null, fmt(T.complimentary))), h('span', null, 'Friendships ', h('b', null, fmt(T.friendships)))))]);
  }

  function ago(iso) {
    var m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : m < 10080 ? plural(Math.round(m / 1440), 'day') + ' ago' : when(iso);
  }
  function personButton(id, username) { return h('button', { class: 'linkish who', type: 'button', onclick: function () { openPerson(id, username); } }, '@' + username); }
  function feedText(i, linked) {
    var who = linked === i.who ? h('b', null, '@' + i.username) : personButton(i.who, i.username);
    var other = i.other ? (linked === i.other ? h('b', null, '@' + i.other_username) : personButton(i.other, i.other_username)) : 'someone';
    if (i.kind === 'joined') return [who, ' made an account'];
    if (i.kind === 'recorded') return [who, ' recorded ' + i.sport + (i.players > 1 ? ', ' + plural(i.players, 'player') : '')];
    if (i.kind === 'friends') return [who, ' and ', other, ' became friends'];
    if (i.kind === 'claimed') return [who, ' claimed the games ', other, ' had recorded with them'];
    if (i.kind === 'bought') return [who, ' bought Pro'];
    return [who, ' was refunded'];
  }
  function feedRow(i, linked) { return h('li', null, h('span', null, feedText(i, linked)), h('time', { class: 'muted small', datetime: i.at, title: when(i.at) }, ago(i.at))); }
  function feedList(feed) {
    if (!feed.items.length) return emptyNote('Nothing yet.');
    var list = h('ul', { class: 'feed' }, feed.items.map(function (i) { return feedRow(i); }));
    var next = feed.next;
    var more = h('button', { class: 'btn small', type: 'button', hidden: !next, onclick: function () {
      more.disabled = true;
      api('feed', { before: next }).then(function (f) {
        f.items.forEach(function (i) { list.append(feedRow(i)); });
        next = f.next; more.hidden = !next; more.disabled = false;
      }).catch(function (e) { more.disabled = false; if (e.message !== 'session ended') toast('Could not load more.'); });
    } }, 'Show more');
    return h('div', null, list, more);
  }

  var REGION = null;
  try { REGION = new Intl.DisplayNames(['en'], { type: 'region' }); } catch (e) { /* the code is shown instead */ }
  function countryName(code) { try { return (REGION && REGION.of(code)) || code; } catch (e) { return code; } }
  var PLANS = { paid: 'Pro, paid', complimentary: 'Pro, complimentary', promo: 'Pro, promo code', free: 'Free', 'test purchase': 'Pro, test purchase' };
  function openPerson(id, username) {
    var old = document.getElementById('person');
    if (old) old.remove();
    var body = h('div', null, h('p', { class: 'spin' }, 'Loading…'));
    var box = h('dialog', { id: 'person', class: 'person', 'aria-label': '@' + username },
      h('div', { class: 'top' }, h('h2', null, '@' + username), h('button', { class: 'btn small', type: 'button', onclick: function () { box.close(); } }, 'Close')), body);
    box.addEventListener('close', function () { box.remove(); });
    box.addEventListener('click', function (e) { if (e.target === box) box.close(); });
    document.body.append(box);
    box.showModal();
    api('person', { id: id }).then(function (p) {
      body.replaceChildren(
        p.name && p.name !== p.username ? h('p', { class: 'muted' }, p.name) : '',
        table(['', ''], [
          ['Plan', PLANS[p.plan] || p.plan],
          ['Joined', day(p.joined.slice(0, 10), true) + (p.is_new ? '' : ' (old app)')],
          ['Last active', p.last_active ? day(p.last_active, true) : 'Not since opens are counted'],
          ['Active days, last 30', fmt(p.active_days_30)],
          ['Matchups recorded', fmt(p.recorded) + (p.first_recorded ? ', first ' + day(p.first_recorded.slice(0, 10), true) : '')],
          ['Played in', p.sports.length ? p.sports.map(function (s) { return s.name + ' ' + fmt(s.games); }).join(' · ') : 'Nothing yet'],
          ['Guests', fmt(p.guests) + (p.plan === 'free' ? ' of ' + fmt(p.guest_limit) + ' free' : '')],
          ['Friends', fmt(p.friends)],
          ['Heard about it from', p.source],
          ['Country', p.country ? countryName(p.country.code) + (p.country.basis === 'store' ? ' (where they bought Pro)' : ' (phone setting, approximate)') : 'Unknown'],
        ], { wrap: [1] }),
        h('h3', { class: 'gap' }, 'Latest activity'),
        p.feed.length ? h('ul', { class: 'feed' }, p.feed.map(function (i) { return feedRow(i, p.id); })) : emptyNote('Nothing with a time yet.'));
    }).catch(function (e) { if (e.message === 'session ended') { box.close(); return; } body.replaceChildren(h('p', { class: 'note' }, e.message || 'Could not load this person.')); });
  }

  // ---- signup, first recording, return, purchase ---------------------------------------------------------------------------
  function journey(F) {
    if (!F) return null;
    var add = function (key) { return F.by_source.reduce(function (n, s) { return n + (s[key] || 0); }, 0); };
    var mature = add('mature'), recorded = add('recorded_7d'), returnOf = add('return_of'), returned = add('returned_14d'), paid = add('paid'), started = add('started');
    var i = infoButton(DEFS.journey);
    var step = function (label, n, of, text) {
      return h('div', { class: 'step' }, h('div', { class: 'label' }, label), h('div', { class: 'track' }, h('span', { class: 'fill', style: 'width:' + (of && n ? Math.max(1, Math.round(n / of * 100)) : 0) + '%' })), h('div', { class: 'num' }, text));
    };
    return h('div', { class: 'panel gap' }, h('div', { class: 'h3row' }, h('h3', null, 'From new account to Pro'), i.button), i.text,
      started ? [
        step('New accounts, 7+ days old', mature, mature, fmt(mature) + (started > mature ? ' (+' + fmt(started - mature) + ' too new)' : '')),
        step('Recorded a matchup', recorded, mature, mature ? xofy(recorded, mature) : 'too early to say'),
        step('Came back and recorded', returned, returnOf, returnOf ? xofy(returned, returnOf) : 'too early to say'),
        step('Bought Pro', paid, started, xofy(paid, started)),
      ] : emptyNote('No new account in this range.'));
  }

  // ---- people: near a limit, most active; the audience -----------------------------------------------------------------------
  function lastSeen(d) { return d ? day(d) : '—'; }
  function limitsSection(P) {
    if (!P) return null;
    var g = P.near_guests, w = P.near_history;
    return section('limits', 'Near a free limit', plural(g.at + g.near, 'person', 'people') + ' near the guest limit · ' + plural(w.at + w.near, 'person', 'people') + ' near the history window', [
      sub3('Guests: ' + fmt(P.guest_limit) + ' on Free', DEFS.limits),
      g.people.length ? table(['Person', 'Guests', 'Last active'], g.people.map(function (x) { return [personButton(x.id, x.username), fmt(x.n) + ' of ' + fmt(P.guest_limit), lastSeen(x.last_active)]; }), { num: [1] }) : emptyNote('Nobody within two of it.'),
      g.at + g.near > g.people.length ? emptyNote('Showing the ' + g.people.length + ' active most recently.') : null,
      sub3('History: the latest ' + fmt(P.window) + ' in each sport on Free'),
      w.people.length ? table(['Person', 'Closest sport', 'Last active'], w.people.map(function (x) { return [personButton(x.id, x.username), x.sport + ' ' + fmt(x.n) + (x.sports > 1 ? ' (+' + plural(x.sports - 1, 'sport') + ')' : ''), lastSeen(x.last_active)]; }), { wrap: [1] }) : emptyNote('Nobody within two of it.'),
      w.at + w.near > w.people.length ? emptyNote('Showing the ' + w.people.length + ' active most recently.') : null,
      note('Everyone can keep recording without a limit. Past the window, older matchups are saved and Pro shows them again.', true)]);
  }
  function topSection(P) {
    if (!P) return null;
    return section('top', 'Most active people', P.top.length ? '@' + P.top[0].username + ' leads with ' + plural(P.top[0].games, 'matchup') : 'Nobody recorded in this range', [
      sub3('Matchups recorded in the range', DEFS.top),
      P.top.length ? table(['Person', 'Matchups', 'Days', 'Sports'], P.top.map(function (x) { return [personButton(x.id, x.username), fmt(x.games), fmt(x.days), fmt(x.sports)]; }), { num: [1, 2, 3] }) : emptyNote('Nobody recorded in this range.')]);
  }
  function audienceSection(A) {
    if (!A) return null;
    var known = A.accounts - A.country_unknown;
    var counts = function (list, unknown, unknownLabel) {
      return table(['', 'People'], list.map(function (x) { return [x.label, x.n === null ? 'fewer than 5' : fmt(x.n)]; }).concat([[unknownLabel, fmt(unknown)]]), { num: [1] });
    };
    return section('audience', 'Who they are', 'Country known for ' + fmt(known) + ' of ' + fmt(A.accounts), [
      sub3('Country (approximate)', DEFS.country),
      table(['Country', 'People', 'From a purchase', 'From phone settings'], A.countries.map(function (c) { return [countryName(c.code), fmt(c.n), fmt(c.store), fmt(c.device)]; }).concat([['Unknown', fmt(A.country_unknown), '', '']]), { num: [1, 2, 3] }),
      sub3('Age', DEFS.about), counts(A.age, A.age_unknown, 'Not answered'),
      sub3('Gender'), counts(A.gender, A.gender_unknown, 'Not answered')]);
  }

  // ---- health: one line when all is well, the problems when it is not ----------------------------------------------------
  function healthStatus(hs) {
    var names = { auth: 'Sign-in or sign-up emails not delivered', mail: 'Other emails failing', bounces: 'Email bounces or complaints', purchases: 'Production purchase events still unresolved', pushes: 'Push notifications failing', cron: 'Scheduled jobs failing', functions: 'Edge Function calls failing', queue: 'Founder emails waiting to send', auth_rate: 'Sign-in emails near the hourly limit', mail_24h: 'Email near the daily limit', db: 'Database size near the plan limit' };
    var INFO = ['sandbox', 'cleared'];
    var i = infoButton(DEFS.health);
    if (!hs || !hs.available) return h('div', { class: 'status unknown' }, h('span', { class: 'dot' }), h('span', { class: 'line' }, 'Health summary not available on this server yet'), i.button, i.text);
    var problems = hs.crossed.filter(function (c) { return INFO.indexOf(c) < 0; });
    var infoLines = [];
    if (hs.crossed.indexOf('sandbox') >= 0) infoLines.push(fmt(hs.purchases_sandbox_unresolved) + ' sandbox purchase event' + (hs.purchases_sandbox_unresolved === 1 ? '' : 's') + ' not yet matched (TestFlight or App Review testing; expected, no action)');
    if (hs.crossed.indexOf('cleared') >= 0) infoLines.push('A problem cleared in the last 24 hours');
    var detail = h('div', { class: 'kv small muted' },
      h('span', null, 'Production purchase events unresolved ', h('b', null, fmt(hs.purchases_unresolved))),
      h('span', null, 'Sign-in emails failed ', h('b', null, fmt(hs.auth_failed))),
      hs.mail_24h ? h('span', null, 'Email today ', h('b', null, fmt(hs.mail_24h.sent) + ' of ' + fmt(hs.mail_24h.limit))) : null,
      hs.db ? h('span', null, 'Database ', h('b', null, fmt(hs.db.mb) + ' of ' + fmt(hs.db.limit_mb) + ' MB')) : null);
    var more = h('details', { class: 'more' }, h('summary', { class: 'small' }, infoLines.length ? 'Details and information (' + infoLines.length + ')' : 'Details'),
      infoLines.length ? h('ul', { class: 'plain small' }, infoLines.map(function (t) { return h('li', null, t); })) : null, detail);
    if (!problems.length) {
      return h('div', { class: 'status ok' }, h('span', { class: 'dot' }), h('span', { class: 'line' }, 'Nothing needs attention', h('span', { class: 'muted' }, ' · last 24 hours')), i.button, i.text, more);
    }
    return h('div', { class: 'status bad' },
      h('div', { class: 'line-row' }, h('span', { class: 'dot' }), h('span', { class: 'line' }, plural(problems.length, 'thing needs attention', 'things need attention'), h('span', { class: 'muted' }, ' · last 24 hours')), i.button),
      i.text,
      h('ul', { class: 'plain problems' }, problems.map(function (c) { return h('li', null, names[c] || c); })),
      more);
  }

  // ---- at a glance: the eight questions -----------------------------------------------------------------------------------
  function glance(o, G, Gp, R, Rp, RT, S, Sp, GU, GUp, PR, PRp) {
    var pts = o.series.points, a = G.activation, ap = Gp && Gp.activation, P = S.poker, c = GU.conversion_60d, C = o.cost.current;
    var repeat7 = (RT.repeat || []).filter(function (x) { return x.origin === 'new' && x.days === 7; })[0];
    var repeat14 = (RT.repeat || []).filter(function (x) { return x.origin === 'new' && x.days === 14; })[0];
    var totals = C.spendTotals, blended = C.blended;
    var costSub = null;
    if (totals.length) {
      var perV = blended.costPerVerified && blended.costPerVerified[0], perA = blended.costPerActivated && blended.costPerActivated[0];
      costSub = [perV ? money(perV.cents, perV.currency) + ' per verified' : null, perA ? money(perA.cents, perA.currency) + ' per activated' : (blended.verified ? 'none activated yet' : null)].filter(Boolean).join(' · ') || 'no sign-ups to divide by yet';
    }
    var spendPrev = o.cost.previous && totals.length ? (o.cost.previous.spendTotals.filter(function (x) { return x.currency === totals[0].currency; })[0] || { cents: 0 }).cents : null;
    var cards = [
      card({ q: 'Attracting new customers?', label: 'New accounts', value: G.accounts_created, cur: G.accounts_created, prev: Gp && Gp.accounts_created, spark: pts.map(function (p) { return p.accounts; }),
        sub: fmt(G.verified) + ' verified · ' + fmt(G.unverified) + ' not verified yet', help: DEFS.accounts_created }),
      card({ q: 'Activating?', label: 'Recorded within 7 days', value: a.mature ? xofy(a.recorded_7d, a.mature) : null, na: a.mature ? null : (a.accounts ? 'No account old enough yet' : 'No new account in range'),
        cur: a.mature ? a.recorded_7d : undefined, prev: ap && ap.recorded_7d, sub: [a.immature ? fmt(a.immature) + ' too new to count yet' : 'of new accounts, verified or not', a.recorded_7d_unverified ? fmt(a.recorded_7d_unverified) + ' not verified' : null].filter(Boolean).join(' · '), help: DEFS.activation }),
      card({ q: 'Recording games?', label: 'Matchups recorded', value: R.matchups, cur: R.matchups, prev: Rp && Rp.matchups, spark: pts.map(function (p) { return p.matchups; }),
        sub: plural(R.recorders, 'recorder') + ' · ' + fmt(R.two_plus_days) + ' on 2+ days', help: DEFS.matchups }),
      card({ q: 'Coming back?', label: 'Recorded again within 7 days', value: repeat7 ? xofy(repeat7.n, repeat7.of) : null, na: repeat7 ? null : 'No recorder old enough yet',
        sub: [repeat14 ? '14 days: ' + xofy(repeat14.n, repeat14.of) : null, R.reactivated ? fmt(R.reactivated) + ' returning from the old app' : null].filter(Boolean).join(' · ') || 'new accounts whose first matchup was in range', help: DEFS.repeat }),
      card({ q: 'Poker gaining traction?', label: 'Recurring poker hosts', value: P.recurring_of ? xofy(P.recurring, P.recurring_of) : null, na: P.recurring_of ? null : 'No poker night in the last 60 days',
        cur: P.recurring_of ? P.recurring : undefined, prev: Sp && Sp.poker.recurring, sub: plural(P.hosts_in_range, 'host') + ' · ' + plural(P.nights_in_range, 'night') + ' in range', help: DEFS.poker }),
      card({ q: 'Guests becoming customers?', label: 'Guests claimed', value: GU.claimed, cur: GU.claimed, prev: GUp && GUp.claimed,
        sub: fmt(GU.created) + ' created · ' + (c.guests ? 'claimed within 60 days: ' + xofy(c.claimed_email + c.claimed_link, c.guests) : 'none old enough for the 60-day rate'), help: DEFS.guests_claimed }),
      card({ q: 'Making money?', label: 'New paid Pro', value: PR.paid_in_range, cur: PR.paid_in_range, prev: PRp && PRp.paid_in_range,
        sub: fmt(PR.paid_ever) + ' paid ever · ' + fmt(PR.complimentary_now) + ' complimentary', extra: revenueLines(o.purchases && o.purchases.current), help: DEFS.paid }),
      totals.length
        ? card({ q: 'Marketing paying off?', label: 'Spend', value: money(totals[0].cents, totals[0].currency), cur: totals[0].cents, prev: spendPrev, dfmt: function (v) { return money(v, totals[0].currency); }, dmin: 2000,
          extra: totals.length > 1 ? h('div', { class: 'also' }, totals.slice(1).map(function (t) { return h('div', { class: 'num' }, '+ ' + money(t.cents, t.currency)); })) : null, sub: costSub, help: DEFS.cost })
        : card({ q: 'Marketing paying off?', label: 'Spend', na: 'No spend entered for this range', sub: 'Add it under Manage spend below', help: DEFS.cost }),
    ];
    return h('section', { class: 'glance', 'aria-label': 'At a glance' }, h('div', { class: 'cards' }, cards));
  }

  /** Net money in the range, one line per currency. */
  function revenueLines(M) {
    if (!M) return h('div', { class: 'flag' }, 'Revenue not available yet');
    if (!M.by_currency.length) return h('div', { class: 'also' }, 'No charge in range');
    return h('div', { class: 'also' }, M.by_currency.map(function (m) { return h('div', { class: 'num' }, money(m.cents, m.currency) + ' net'); }));
  }
  function minutesText(m) {
    m = Number(m);
    if (m < 1) return 'under a minute';
    if (m < 90) return plural(m, 'minute');
    if (m < 2880) return plural(Math.round(m / 60), 'hour');
    return plural(Math.round(m / 1440), 'day');
  }

  // ---- trends: two charts -------------------------------------------------------------------------------------------------
  function trends(o) {
    var pts = o.series.points, bucket = o.series.bucket, labels = pts.map(function (p) { return seriesLabel(p, bucket); }), pi = partialIndex(pts);
    return h('section', { class: 'trends', 'aria-label': 'Trends' },
      h('div', { class: 'two' },
        h('div', { class: 'panel' }, trendChart({ kind: 'column', title: 'Accounts', labels: labels, partial: pi, series: [{ label: 'Created', values: pts.map(function (p) { return p.accounts; }) }, { label: 'Verified', values: pts.map(function (p) { return p.verified; }) }] })),
        h('div', { class: 'panel' }, trendChart({ kind: 'column', title: 'Recording', labels: labels, partial: pi, series: [{ label: 'Recorders', values: pts.map(function (p) { return p.recorders; }) }, { label: 'Matchups', values: pts.map(function (p) { return p.matchups; }) }] }))));
  }

  // ---- details -----------------------------------------------------------------------------------------------------------
  function firstGame(F) {
    if (!F) return null;
    var g = F.first_game;
    var body = g.accounts ? table(['New accounts at least 7 days old', 'Count'], [
      ['Recorded a first matchup within 7 days', xofy(g.recorded_7d, g.accounts)],
      ['Of those, within 10 minutes', xofy(g.within_10m, g.recorded_7d)],
      ['Of those, within an hour', xofy(g.within_1h, g.recorded_7d)],
      ['Of those, within a day', xofy(g.within_24h, g.recorded_7d)],
      ['Typical time to the first matchup (median)', g.median_minutes === null ? '—' : minutesText(g.median_minutes)],
      ['First matchup was', g.sports.length ? g.sports.map(function (s) { return s.name + ' ' + fmt(s.n); }).join(' · ') : '—']], { num: [1], wrap: [0, 1] })
      : emptyNote('No new account in this range is 7 days old yet.');
    return [sub3('First matchup', DEFS.first_game), body];
  }

  function growthSection(o, G, Gp, F) {
    var a = G.activation;
    var codeSince = G.code_logged_since;
    var codeNote = codeSince && (!o.range.from || codeSince > o.range.from) ? 'logged from ' + day(codeSince, true) : null;
    var funnel = table(['New accounts created in the range', 'Count'], [
      ['Asked for a sign-up code (distinct addresses)', fmt(G.code_requests) + (G.code_failed ? ' (' + fmt(G.code_failed) + ' code emails failed)' : '')],
      ['Accounts created', fmt(G.accounts_created)],
      ['Verified within 24 hours', xofy(G.verified_24h, G.accounts_created)],
      ['Verified later', xofy(G.verified_later, G.accounts_created)],
      ['Not verified yet', xofy(G.unverified, G.accounts_created)]], { num: [1] });
    var cohort = table(['First 7 days of new accounts started in the range', 'Count'], [
      ['New accounts that started in the range', fmt(a.accounts)],
      ['Of them, address verified by now', xofy(a.verified, a.accounts)],
      ['Old enough (7+ days since starting)', xofy(a.mature, a.accounts)],
      ['Recorded a matchup (activated)', xofy(a.recorded_7d, a.mature)],
      ['Of those, address not verified', xofy(a.recorded_7d_unverified, a.recorded_7d)],
      ['Arrived with history (claimed a guest)', xofy(a.arrived_with_history, a.mature)],
      ['Appeared in someone else\'s matchup', xofy(a.in_others_game_7d, a.mature)],
      ['Opened the app (2.1.0 and later)', a.opened_app_7d === null ? 'Not measured before 2.1.0 reaches people' : xofy(a.opened_app_7d, a.opened_app_of)]], { num: [1] });
    var summary = fmt(G.code_requests) + ' asked for a code · ' + fmt(G.accounts_created) + ' created · ' + fmt(G.verified) + ' verified · ' + fmt(G.accounts_total_end) + ' accounts in all';
    return section('growth', 'Growth and activation', summary, [
      h('div', { class: 'tiles' },
        tile({ label: 'Asked for a code', value: G.code_requests, cur: G.code_requests, prev: Gp && Gp.code_requests, sub: [G.code_failed ? fmt(G.code_failed) + ' emails failed' : null, codeNote].filter(Boolean).join(' · ') || null, help: DEFS.code_requests }),
        tile({ label: 'Accounts created', value: G.accounts_created, cur: G.accounts_created, prev: Gp && Gp.accounts_created, help: DEFS.accounts_created }),
        tile({ label: 'Not verified yet', value: xofy(G.unverified, G.accounts_created), help: DEFS.verified_24h }),
        tile({ label: 'All accounts', value: G.accounts_total_end, sub: fmt(G.accounts_verified_end) + ' verified · ' + fmt(G.accounts_new_end) + ' new · ' + fmt(G.accounts_migrated_end) + ' from the old app', help: DEFS.accounts_total })),
      h('div', { class: 'two' }, funnel, cohort),
      firstGame(F),
      a.immature ? note(fmt(a.immature) + ' of the ' + fmt(a.accounts) + ' new accounts are under 7 days old; their first week is not finished, so the fractions leave them out.', true) : null,
    ]);
  }

  function recordingSection(o, R, Rp, RT) {
    var pts = o.series.points, bucket = o.series.bucket, ev = evState(R.events_since, o.range);
    var pop = R.population;
    var popTable = table(['Accounts at the end of the range', 'New accounts', 'From the old app'], [
      ['Recorders', fmt(pop.new.recorder), fmt(pop.migrated.recorder)],
      ['Recorded only (appear in others\' matchups)', fmt(pop.new.recorded_only), fmt(pop.migrated.recorded_only)],
      ['Neither yet', fmt(pop.new.neither), fmt(pop.migrated.neither)]], { num: [1, 2], wrap: [0] });
    var repeat = RT.repeat.length ? table(['Recorders', 'Recorded again within', 'Count'], RT.repeat.map(function (x) { return [x.origin === 'new' ? 'New accounts' : 'From the old app', x.days + ' days', xofy(x.n, x.of)]; }), { num: [2] }) : emptyNote('No recorder in this range is old enough to measure yet (7 days after their first matchup).');
    var host = RT.host.length ? table(['Recorders', 'Recorded in', 'Count'], RT.host.map(function (x) { return [x.origin === 'new' ? 'New accounts' : 'From the old app', x.window, xofy(x.n, x.of)]; }), { num: [2] }) : emptyNote('No recorder in this range has lived through a full 30-day window yet.');
    var acct = RT.account === null ? note('Not measured before 2.1.0 reaches people: this needs app opens.', true)
      : RT.account.length ? table(['Window after starting', 'What they had done by then', 'Active (opened the app or recorded)'], RT.account.map(function (x) { return [x.window, { recorder: 'Recorder', recorded_only: 'Recorded only', neither: 'Neither' }[x.population], xofy(x.n, x.of)]; }), { num: [2], wrap: [1] }) : emptyNote('No new account started in this range is old enough yet.');
    var p2h = RT.player_to_host.length ? table(['People first seen in others\' matchups', 'Recorded their own within 30 days'], RT.player_to_host.map(function (x) { return [x.origin === 'new' ? 'New accounts' : 'From the old app', xofy(x.n, x.of)]; }), { num: [1] }) : emptyNote('Nobody first seen in this range is 30 days old yet.');
    var summary = plural(R.recorders, 'recorder') + ' · ' + plural(R.matchups, 'matchup') + ' · ' + fmt(R.appeared_in_others) + ' only appeared in others\' matchups';
    return section('recording', 'Recording, players and retention', summary, [
      h('div', { class: 'tiles' },
        tile({ label: 'Recorded on 2+ days', value: xofy(R.two_plus_days, R.recorders), cur: R.two_plus_days, prev: Rp && Rp.two_plus_days, help: DEFS.two_plus }),
        tile({ label: 'First-time recorders', value: R.first_time_new, cur: R.first_time_new, prev: Rp && Rp.first_time_new, sub: 'new accounts', help: DEFS.first_time }),
        tile({ label: 'Returning hosts', value: R.reactivated, cur: R.reactivated, prev: Rp && Rp.reactivated, sub: 'from the old app', help: DEFS.reactivated }),
        tile({ label: 'Appeared in others\' matchups', value: R.appeared_in_others, cur: R.appeared_in_others, prev: Rp && Rp.appeared_in_others, sub: 'recorded none themselves', help: DEFS.appeared }),
        evTile({ label: 'Opened the app only', value: R.opened_only, cur: R.opened_only, prev: Rp && Rp.opened_only, sub: 'no recording, no matchup', help: DEFS.opened_only }, ev)),
      sub3('Who has done what', DEFS.population), popTable,
      sub3('Repeat recording', DEFS.repeat), repeat,
      sub3('Still recording later', DEFS.host), host,
      sub3('Account retention', DEFS.account), acct,
      sub3('From player to host', DEFS.player_to_host), p2h,
      o.messages && o.messages.length ? [sub3('What came of the emails'),
        table(['Email', 'Sent', 'Recorded within 7 days', 'Within 30 days', 'Unsubscribed'], o.messages.map(function (m) {
          var name = { first_matchup: 'First matchup recap', inactivity: 'Reminder' + ({ result: ': results', poker: ': poker', discovery: ': other sports' }[m.variant] || ''), first_game: 'First game' }[m.kind] || m.kind;
          return [name, fmt(m.sent), fmt(m.recorded_7d), fmt(m.recorded_30d), fmt(m.unsubscribed)];
        }), { num: [1, 2, 3, 4], wrap: [0] }),
        h('p', { class: 'muted small' }, 'Everyone since each was switched on, not only this range. A matchup recorded afterwards is what counts; opens are not tracked.')] : null,
      sub3('Accounts that opened the app', DEFS.opened_only),
      trendChart({ kind: 'line', labels: pts.map(function (p) { return seriesLabel(p, bucket); }), partial: partialIndex(pts), series: [{ label: 'Opened the app', values: pts.map(function (p) { return p.opened_app; }) }], na: 'Not measured before 2.1.0 reaches people. Shown only for periods from the day app opens began to be collected.' }),
    ]);
  }

  function sportsSection(o, S, Sp) {
    var P = S.poker, max = S.sports.length ? S.sports[0].matchups : 1;
    var rows = S.sports.map(function (s) {
      return [s.name, fmt(s.matchups), fmt(s.recorders), h('span', { class: 'bar-cell', style: 'width:' + Math.max(2, Math.round((s.matchups / max) * 120)) + 'px', 'aria-hidden': 'true' })];
    });
    var top = S.sports.slice(0, 3).map(function (s) { return s.name + ' ' + fmt(s.matchups); }).join(' · ');
    return section('sports', 'Sports and poker', top || 'No counted matchup in this range', [
      h('div', { class: 'tiles' },
        tile({ label: 'Poker hosts in range', value: P.hosts_in_range, cur: P.hosts_in_range, prev: Sp && Sp.poker.hosts_in_range, sub: plural(P.nights_in_range, 'night') + ' recorded' }),
        tile({ label: 'Recurring poker hosts', value: xofy(P.recurring, P.recurring_of), sub: '3+ nights in the 60 days before ' + day(o.range.to), cur: P.recurring, prev: Sp && Sp.poker.recurring, help: DEFS.poker })),
      sub3('By sport', DEFS.sports),
      rows.length ? table(['Sport', 'Matchups', 'Recorders', ''], rows, { num: [1, 2] }) : emptyNote('No counted matchup was recorded in this range.'),
    ]);
  }

  function guestsSection(o, GU, GUp) {
    var ev = evState(GU.events_since, o.range), c = GU.conversion_60d, L = GU.limit;
    var conv = c.guests ? table(['Guests whose first matchup was 60+ days ago', 'Count'], [
      ['Guests', fmt(c.guests)], ['Claimed by email within 60 days', xofy(c.claimed_email, c.guests)], ['Claimed by link within 60 days', xofy(c.claimed_link, c.guests)],
      ['Had an invitation email', xofy(c.invited, c.guests)], ['Invited and claimed', xofy(c.invited_claimed, c.invited)]], { num: [1] }) : emptyNote('No guest whose first matchup fell in this range is 60 days old yet.');
    var summary = fmt(GU.created) + ' created · ' + fmt(GU.claimed) + ' claimed · ' + fmt(L.at_limit_now) + ' free accounts at the guest limit now';
    return section('guests', 'Guests and the guest limit', summary, [
      h('div', { class: 'tiles' },
        tile({ label: 'Guests created', value: GU.created, cur: GU.created, prev: GUp && GUp.created, sub: fmt(GU.created_never_played) + ' never played yet', help: DEFS.guests_created }),
        tile({ label: 'Guests claimed', value: GU.claimed, cur: GU.claimed, prev: GUp && GUp.claimed, sub: fmt(GU.claimed_email) + ' by email · ' + fmt(GU.claimed_link) + ' by link', help: DEFS.guests_claimed }),
        evTile({ label: 'Blocked at the guest limit', value: L.of_free === null ? null : xofy(L.blocked, L.of_free), cur: L.blocked, prev: GUp && GUp.limit.blocked, sub: 'free accounts, limit ' + L.limit, help: DEFS.limit }, ev),
        tile({ label: 'At the limit now', value: L.at_limit_now, sub: 'of ' + fmt(L.free_accounts_now) + ' free accounts today', help: DEFS.limit }),
        evTile({ label: 'Shared history messages', value: GU.history_shared_by, cur: GU.history_shared_by, prev: GUp && GUp.history_shared_by, sub: 'accounts', help: DEFS.history_shared }, ev)),
      sub3('Guest conversion', DEFS.guest_conv), conv,
    ]);
  }

  function revenuePart(M) {
    if (!M) return note('Revenue is not available: the server does not answer it yet.', true);
    var since = M.webhook_since ? 'Counted since ' + day(M.webhook_since, true) + '.' : 'No purchase event has arrived yet.';
    var ev = M.restore_events_since;
    return [
      sub3('Revenue', DEFS.revenue),
      M.by_currency.length ? table(['Currency', 'Charged', 'Refunded', 'Net'], M.by_currency.map(function (m) { return [m.currency, money(m.charged, m.currency), money(m.refunded, m.currency), money(m.cents, m.currency)]; }), { num: [1, 2, 3] }) : emptyNote('No charge in this range. ' + since),
      (M.by_store || []).length ? table(['Store', 'Charges', 'Refunds', 'Net, US dollars'], M.by_store.map(function (s) { return [{ APP_STORE: 'App Store', PLAY_STORE: 'Google Play', STRIPE: 'Web', RC_BILLING: 'Web' }[s.store] || 'Not named', fmt(s.charges), fmt(s.refunds), s.usd_cents === null ? '—' : money(s.usd_cents, 'USD')]; }), { num: [1, 2, 3] }) : null,
      h('div', { class: 'tiles' },
        tile({ label: 'Charges', value: M.charges, sub: fmt(M.refunds) + ' refunded' + (M.amount_unknown ? ' · ' + fmt(M.amount_unknown) + ' without an amount' : ''), help: DEFS.revenue }),
        tile({ label: 'Estimated proceeds', value: M.proceeds_usd_cents === null ? '—' : money(M.proceeds_usd_cents, 'USD'), sub: !M.charges ? 'no charge in range' : M.proceeds_usd_cents === null ? 'a charge came without the estimate' : 'after store share or card fee, and tax', help: DEFS.proceeds }),
        tile({ label: 'Charged without Pro', value: M.charged_without_pro, sub: M.charged_without_pro ? 'needs a look' : 'none open', help: DEFS.stuck }),
        tile({ label: 'Paid without a charge on record', value: M.paid_without_charge, sub: M.paid_without_charge ? 'revenue above is too low' : 'none', help: DEFS.silent })),
      h('div', { class: 'kv small muted' }, h('span', null, 'Never in revenue: '), h('span', null, 'sandbox purchases ', h('b', null, fmt(M.sandbox_charges))), h('span', null, 'your own test purchases ', h('b', null, fmt(M.own_test_charges)))),
      sub3('Restores and unconfirmed purchases', DEFS.restore),
      ev === null ? note('None seen yet. Counted only from the app update that adds it, so this is "not measured", not zero.', true)
        : table(['Accounts, counted from ' + day(ev, true), 'Count'], [['Restored Pro', fmt(M.restored)], ['Restore found nothing', fmt(M.restore_none)], ['Restore failed', fmt(M.restore_failed)], ['Paid, not confirmed at once', fmt(M.unconfirmed)]], { num: [1] }),
    ];
  }

  function proSection(o, PR, PRp, M) {
    var ev = evState(PR.events_since, o.range), c = PR.conversion_30d;
    var summary = fmt(PR.paid_in_range) + ' new paid · ' + fmt(PR.paid_ever) + ' paid ever · ' + (PR.saw_offer === null ? 'offer views not measured yet' : fmt(PR.saw_offer) + ' saw the offer');
    return section('pro', 'Pro: offer and purchases', summary, [
      h('div', { class: 'tiles' },
        evTile({ label: 'Saw the Pro offer', value: PR.saw_offer, cur: PR.saw_offer, prev: PRp && PRp.saw_offer, sub: 'accounts, iPhone only', help: DEFS.offer }, ev),
        evTile({ label: 'Started a purchase', value: PR.started, cur: PR.started, prev: PRp && PRp.started, help: DEFS.offer }, ev),
        evTile({ label: 'Cancelled in the store', value: PR.cancelled, cur: PR.cancelled, prev: PRp && PRp.cancelled, help: DEFS.offer }, ev),
        evTile({ label: 'Store error', value: PR.failed, cur: PR.failed, prev: PRp && PRp.failed, help: DEFS.offer }, ev),
        tile({ label: 'Paid, ever', value: PR.paid_ever, sub: 'up to the end of the range', help: DEFS.paid }),
        tile({ label: 'Complimentary now', value: PR.complimentary_now, sub: 'live grants, never counted as paid', help: DEFS.complimentary })),
      h('div', { class: 'kv small muted' }, h('span', null, 'Left out of "paid": '), h('span', null, 'sandbox ', h('b', null, fmt(PR.sandbox))), h('span', null, 'refunded ', h('b', null, fmt(PR.refunded))), h('span', null, 'unclear ', h('b', null, fmt(PR.unclear)))),
      revenuePart(M),
      sub3('Purchase conversion', DEFS.pro_conv),
      c === null ? note('Not measured before 2.1.0 reaches people.', true) : c.shown ? table(['Accounts first shown the offer 30+ days ago', 'Count'], [['Paid for real within 30 days', xofy(c.paid, c.shown)]], { num: [1] }) : emptyNote('Nobody first shown the offer in this range is 30 days old yet.'),
      note('Web purchases are not tracked here. Purchase reporting has to be verified once with a real production purchase before these numbers can be trusted.', true),
    ]);
  }

  function sourcesSection(o, A, F) {
    var max = Math.max.apply(null, A.rows.map(function (r) { return r.created; }).concat([1]));
    var live = A.rows.filter(function (r) { return r.created || r.verified || r.cohort; });
    var rows = live.map(function (r) {
      return [r.label, fmt(r.created), fmt(r.verified), h('span', { class: 'bar-cell', style: 'width:' + Math.max(2, Math.round((r.created / max) * 100)) + 'px', 'aria-hidden': 'true' }), r.mature ? xofy(r.activated, r.mature) : '—'];
    });
    var top = live.slice().sort(function (a, b) { return b.created - a.created; }).slice(0, 3).filter(function (r) { return r.created; }).map(function (r) { return r.label + ' ' + fmt(r.created); }).join(' · ');
    var i = infoButton(DEFS.acquisition);
    return section('sources', 'Where new customers come from', top ? top + ' (self-reported)' : 'No new account in this range', [
      h('div', { class: 'h3row' }, h('span', { class: 'small muted' }, 'What people answered when asked; not verified campaign attribution.'), i.button), i.text,
      rows.length ? table(['Said they came from', 'Created', 'Verified', '', 'Activated in 7 days'], rows, { num: [1, 2, 4] }) : emptyNote('No new account was created in this range.'),
      F && F.by_source.length ? [sub3('What they went on to do', DEFS.by_source),
        table(['Said they came from', 'Started', 'Recorded in 7 days', 'Recorded on another day', 'Saw the Pro offer', 'Paid'], F.by_source.map(function (r) {
          return [r.label, fmt(r.started), r.mature ? xofy(r.recorded_7d, r.mature) : '—', r.return_of ? xofy(r.returned_14d, r.return_of) : '—', r.saw_offer === null ? 'not measured' : fmt(r.saw_offer), fmt(r.paid)];
        }), { num: [1, 2, 3, 4, 5] }), h('p', { class: 'muted small' }, 'A dash means nobody from that source is old enough to judge yet.')] : null,
      o.referrals && (o.referrals.enabled || o.referrals.answered) ? [sub3('Invited by a friend'),
        table(['', 'People'], [['Answered “Did someone invite you?”', fmt(o.referrals.answered)], ['Named a friend', fmt(o.referrals.invited)], ['… from the friend’s own link', fmt(o.referrals.by_link)], ['… and recorded their first matchup', fmt(o.referrals.recorded)], ['Friends who brought somebody', fmt(o.referrals.inviters)]], { num: [1] }),
        h('p', { class: 'muted small' }, 'Everyone since it was switched on, not only this range. Nobody gets anything for it.')] : null,
    ]);
  }

  function costCell(list) { return moneyLines(list); }
  function spendSection(o) {
    var C = o.cost.current, Cp = o.cost.previous;
    var tiles = C.spendTotals.map(function (t) {
      var prev = Cp ? (Cp.spendTotals.filter(function (x) { return x.currency === t.currency; })[0] || { cents: 0 }).cents : null;
      return tile({ label: 'Spend in ' + t.currency, value: money(t.cents, t.currency), cur: t.cents, prev: prev, dfmt: function (v) { return money(v, t.currency); }, dmin: 2000, help: DEFS.spend });
    });
    var lines = C.channels.concat([C.blended]);
    var rows = lines.map(function (l, i) {
      var blended = i === lines.length - 1;
      return [h(blended ? 'b' : 'span', null, blended ? 'All channels (blended)' : l.channel), l.spend.length ? h('div', null, l.spend.map(function (s) { return h('div', { class: 'num' }, money(s.cents, s.currency)); }), l.spendPartial ? h('div', { class: 'small', style: 'color:var(--bad)' }, 'partial') : null) : h('span', { class: 'muted' }, 'none'),
        fmt(l.signups), fmt(l.verified), l.mature ? fmt(l.activated) + (l.immature ? ' (+' + l.immature + ' too new)' : '') : (l.cohort ? '0 old enough' : '—'),
        costCell(l.costPerSignup), costCell(l.costPerVerified), costCell(l.costPerActivated)];
    });
    var noteItems = lines.filter(function (l) { return l.notes.length; });
    var partial = lines.filter(function (l) { return l.spendPartial; }).length;
    // one line of consolidated caveats; the detail behind it
    var caveat = ['Channels are self-reported', partial ? plural(partial, 'channel has', 'channels have') + ' spend on only part of the range' : null, noteItems.length ? plural(noteItems.length, 'channel note') : null].filter(Boolean).join(' · ');
    var summary = C.spendTotals.length ? C.spendTotals.map(function (t) { return money(t.cents, t.currency); }).join(' + ') + ' spent' : 'No spend entered for this range';
    return section('spend', 'Marketing spend and cost per customer', summary, [
      tiles.length ? h('div', { class: 'tiles' }, tiles) : note('No spend has been entered for this range, so there is no cost to show. Enter it under Manage spend.', true),
      sub3('Cost per customer, by channel', DEFS.cost),
      table(['Channel', 'Spend', 'Sign-ups', 'Verified', 'Activated', 'Per sign-up', 'Per verified', 'Per activated'], rows, { num: [2, 3, 4] }),
      h('details', { class: 'more' }, h('summary', { class: 'small' }, caveat),
        h('ul', { class: 'plain small' }, [h('li', null, 'A cost per channel is an indication, not proof of what a campaign caused: people say where they heard of MixMatch, and links are not tracked yet.')].concat(noteItems.map(function (l) { return h('li', null, h('b', null, l.channel), ': ', l.notes.join(' ')); })))),
    ]);
  }

  function manageSection(o) {
    var m = state.spend ? (state.spend.manual || []).length : null, b = state.spend ? (state.spend.batches || []).length : null;
    return section('manage', 'Manage spend', m === null ? 'entries and imports' : plural(m, 'entry', 'entries') + ' · ' + plural(b, 'import'), [
      sub3('Add or correct an entry'), manualForm(o.channels),
      h('hr', { class: 'hr' }),
      sub3('Import a Meta Ads Manager export'), importForm(o.channels),
      h('hr', { class: 'hr' }),
      h('div', { id: 'spend-lists' }),
    ]);
  }

  function gapsSection(o) {
    var items = o.not_tracked.map(function (n) { return n.text; }).concat([
      'App opens, guest-limit blocks, Pro offer views, purchase attempts and "Send history" use: not measured before 2.1.0 reaches people, and only for people on 2.1.0 or later. A period before that has no number, which is not the same as zero.',
      'Signup code emails: logged only since 2026-12-09.',
      'Past periods can shrink later: deleting an account removes the rows its numbers were counted from.',
      'A percentage is shown only when the denominator is 20 or more; otherwise read the "x of y".',
      DEFS.compare]);
    return section('gaps', 'What is not measured, and how numbers are defined', o.not_tracked.length + ' things not tracked · counting rules', [
      h('ul', { class: 'plain' }, items.map(function (t) { return h('li', null, t); })),
      note(DEFS.always, true),
    ]);
  }

  // ---- spend forms and lists -------------------------------------------------------------------------------------------
  var editing = null;
  function localToday() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function channelSelect(channels, value) {
    return h('select', { name: 'channel' }, channels.map(function (c) { return h('option', { value: c, selected: c === value }, c === 'Unassigned' ? 'Unassigned (no single channel)' : c); }));
  }
  function manualForm(channels) {
    var f = {
      date: h('input', { type: 'date', name: 'date', required: true, value: localToday() }),
      channel: channelSelect(channels, 'TikTok'),
      amount: h('input', { type: 'text', inputmode: 'decimal', name: 'amount', required: true, placeholder: '25.00', autocomplete: 'off' }),
      currency: h('input', { type: 'text', name: 'currency', required: true, maxlength: 3, value: (function () { try { return sessionStorage.getItem('mm-currency') || 'USD'; } catch (e) { return 'USD'; } })(), class: 'upper', autocomplete: 'off' }),
      note: h('input', { type: 'text', name: 'note', maxlength: 300, placeholder: 'optional', autocomplete: 'off' })
    };
    var msg = h('p', { class: 'small', role: 'status' });
    var submit = h('button', { class: 'btn primary', type: 'submit' }, 'Add entry');
    var cancel = h('button', { class: 'btn', type: 'button', hidden: true, onclick: function () { reset(); } }, 'Cancel');
    function reset() { editing = null; f.amount.value = ''; f.note.value = ''; submit.textContent = 'Add entry'; cancel.hidden = true; msg.textContent = ''; }
    state.fillForm = function (e) {
      var sec = document.getElementById('manage'); if (sec) sec.open = true;
      editing = e.id; f.date.value = e.date; f.channel.value = e.channel; f.amount.value = (e.cents / 100).toFixed(2); f.currency.value = e.currency; f.note.value = e.note || '';
      submit.textContent = 'Save changes'; cancel.hidden = false; msg.textContent = 'Editing an entry.'; f.amount.focus(); f.date.scrollIntoView({ block: 'center', behavior: 'smooth' });
    };
    return h('form', { class: 'grid', onsubmit: function (ev) {
      ev.preventDefault(); submit.disabled = true; msg.textContent = '';
      var body = { date: f.date.value, channel: f.channel.value, amount: f.amount.value, currency: f.currency.value, note: f.note.value };
      if (editing) body.id = editing;
      api(editing ? 'spend_update' : 'spend_add', body).then(function () {
        try { sessionStorage.setItem('mm-currency', f.currency.value.toUpperCase()); } catch (e) { /* ignore */ }
        var wasEdit = !!editing; reset(); toast(wasEdit ? 'Saved.' : 'Entry added.'); return Promise.all([loadSpendLists(), load(false)]);
      }).catch(function (e) { if (e.message !== 'session ended') msg.textContent = e.message; }).then(function () { submit.disabled = false; });
    } },
      h('label', { class: 'f' }, 'Date', f.date), h('label', { class: 'f' }, 'Channel', f.channel), h('label', { class: 'f' }, 'Amount', f.amount), h('label', { class: 'f' }, 'Currency', f.currency), h('label', { class: 'f' }, 'Note', f.note),
      h('div', { class: 'actions' }, submit, cancel), h('div', { class: 'span' }, msg));
  }

  function importForm(channels) {
    var channel = channelSelect(channels, 'Facebook ad');
    var file = h('input', { type: 'file', accept: '.csv,text/csv' });
    var currency = h('input', { type: 'text', maxlength: 3, placeholder: 'only if the file has none', class: 'upper', autocomplete: 'off' });
    var result = h('div', { role: 'status' });
    var csv = null, filename = null;
    file.addEventListener('change', function () {
      csv = null; result.replaceChildren();
      var f = file.files && file.files[0];
      if (!f) return;
      if (f.size > 2500000) { result.replaceChildren(note('That file is larger than 2.5 MB. Export a shorter period.')); return; }
      filename = f.name; f.text().then(function (t) { csv = t; });
    });
    function send(dry) {
      if (!csv) { result.replaceChildren(note('Choose a CSV file first.')); return Promise.resolve(); }
      return api('spend_import', { channel: channel.value, csv: csv, filename: filename, currency: currency.value, dry_run: dry }).then(function (r) { showPlan(r, dry); }).catch(function (e) {
        if (e.message === 'session ended') return;
        var problems = e.body && e.body.problems;
        result.replaceChildren(h('div', { class: 'note' }, h('b', null, e.message), problems ? h('ul', { class: 'plain' }, problems.map(function (p) { return h('li', null, p); })) : null));
      });
    }
    function showPlan(r, dry) {
      var s = r.summary, p = r.plan;
      var lines = [h('p', null, h('b', null, s.rows + ' ad-days'), ' · ' + s.ads + ' ads · ' + day(s.firstDay, true) + ' to ' + day(s.lastDay, true) + ' · ', h('b', null, money(s.totalCents, s.currency)), ' in ' + s.currency + ', counted under ', h('b', null, r.channel)),
        h('p', null, dry ? 'Importing would add ' : 'Added ', h('b', null, fmt(p.added)), ', replacing ', h('b', null, fmt(p.replaced)), ' rows from an earlier import of the same ads and days.')];
      (r.warnings || []).forEach(function (w) { lines.push(note(w)); });
      if (dry) lines.push(h('button', { class: 'btn primary', type: 'button', onclick: function (ev) { ev.target.disabled = true; send(false); } }, 'Import ' + p.rows + ' rows'));
      else { lines.push(h('p', { class: 'ok' }, 'Imported. You can undo this import from the list below.')); toast('Imported ' + p.rows + ' rows.'); }
      result.replaceChildren(h('div', { class: 'note plain' }, lines));
      if (!dry) { loadSpendLists(); load(false); csv = null; file.value = ''; }
    }
    var how = infoButton('In Ads Manager choose Breakdown > By Day and add the Campaign ID, Ad set ID and Ad ID columns. Nothing is written until you press Import; re-importing the same file replaces its rows instead of adding to them. All spend in the file is counted under the one channel you choose.');
    return h('div', null,
      h('div', { class: 'h3row small muted' }, h('span', null, 'A By-Day export with campaign, ad set and ad ids.'), how.button), how.text,
      h('form', { class: 'grid', onsubmit: function (ev) { ev.preventDefault(); send(true); } },
        h('label', { class: 'f' }, 'Channel for this file', channel), h('label', { class: 'f' }, 'Currency', currency), h('label', { class: 'f' }, 'File', file),
        h('div', null, h('button', { class: 'btn primary', type: 'submit' }, 'Check file'))),
      result);
  }

  function renderSpendLists() {
    var host = document.getElementById('spend-lists');
    if (!host) return;
    if (!state.spend) { host.replaceChildren(h('p', { class: 'muted small' }, 'Loading entries…')); return; }
    var manual = state.spend.manual || [], batches = state.spend.batches || [];
    var mt = manual.length ? table(['Date', 'Channel', 'Amount', 'Note', ''], manual.map(function (e) {
      return [day(e.date, true), e.channel, h('span', { class: 'num' }, money(e.cents, e.currency)), e.note || '', h('div', { class: 'row-actions' },
        h('button', { class: 'btn small', type: 'button', onclick: function () { state.fillForm && state.fillForm(e); } }, 'Edit'),
        h('button', { class: 'btn small danger', type: 'button', onclick: function () {
          if (!window.confirm('Delete this entry (' + money(e.cents, e.currency) + ' on ' + day(e.date, true) + ')?')) return;
          api('spend_delete', { id: e.id }).then(function () { toast('Entry deleted.'); return Promise.all([loadSpendLists(), load(false)]); }).catch(function (er) { if (er.message !== 'session ended') window.alert(er.message); });
        } }, 'Delete'))];
    }), { num: [2], wrap: [3] }) : emptyNote('No entries yet.');
    var bt = batches.length ? table(['Imported', 'File', 'Channel', 'Rows', 'Days', 'Total', ''], batches.map(function (b) {
      var totals = Object.keys(b.totals || {}).map(function (c) { return money(b.totals[c], c); }).join(' + ');
      return [when(b.imported_at), b.filename || '', b.channel, fmt(b.rows), day(b.first_day) + ' – ' + day(b.last_day, true), totals, h('button', { class: 'btn small danger', type: 'button', onclick: function () {
        if (!window.confirm('Undo this import? Its ' + b.rows + ' rows are removed (rows a later import replaced are left alone).')) return;
        api('spend_undo', { batch: b.batch }).then(function (r) { toast('Import undone: ' + r.removed + ' rows removed.'); return Promise.all([loadSpendLists(), load(false)]); }).catch(function (er) { if (er.message !== 'session ended') window.alert(er.message); });
      } }, 'Undo')];
    }), { num: [3], wrap: [1] }) : emptyNote('No imports yet.');
    // Long lists fold away; whether each is open survives any redraw (an add, a delete, an undo, Refresh).
    function fold(key, title, count, inner) {
      return h('details', { class: 'fold', open: state.folds[key] === true, ontoggle: function (e) { state.folds[key] = e.target.open; } }, h('summary', null, title, h('span', { class: 'count' }, count)), inner);
    }
    host.replaceChildren(
      fold('manual', 'Spend entries', manual.length ? 'latest ' + manual.length : 'none yet', mt),
      fold('imports', 'Imports', batches.length ? plural(batches.length, 'import') : 'none yet', bt));
    var sum = document.querySelector('#manage > summary .sum');
    if (sum) sum.textContent = plural(manual.length, 'entry', 'entries') + ' · ' + plural(batches.length, 'import');
  }

  // ---- go --------------------------------------------------------------------------------------------------------------
  if (state.token) start(); else renderGate('');
}());

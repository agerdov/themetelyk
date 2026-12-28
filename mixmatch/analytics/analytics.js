/* MixMatch founder analytics. Plain JavaScript, no build step, no third-party code.
 *
 * This page holds no data and no secret. It asks for the passcode, trades it for a 4-hour session token from the owner-analytics
 * Edge Function (kept in sessionStorage, so closing the tab ends it), and draws what the function returns.
 * Everything that comes from the server is put on the page as text, never as markup.
 *
 * Shape (owner, 2026-12-26): Overview, Users, Sports, Revenue, and More for marketing and checks. A tab asks for its own numbers when it
 * is opened. Every count of people opens the list of those people. Definitions sit behind the "i" buttons; what each number means is in
 * docs/rebuild/104-founder-analytics-v2.md.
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
  var plain = fmt;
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
    adoption: 'Every registered account is exactly one of three. Activated: recorded at least one completed matchup. Engaged: did something else (added a guest, sent or accepted a friend request, made a custom sport, made a league or accepted an invitation to one) but has not recorded a matchup. Registered only: none of these. Opening the app, signing in and the sign-up questions do not count, nor does being put in a matchup or a league by someone else. A matchup started and not finished stays on the phone, so it cannot be counted.',
    activation_rate: 'Activated accounts out of all registered accounts at the end of the range, compared with the day before the range began. "New accounts" is the same for accounts made in the range only.',
    active_people: 'DAU, WAU and MAU: different people who did at least one product action in the last 1, 7 or 30 days, whatever their adoption. A product action: recorded a matchup, added a guest, sent or accepted a friend request, made a custom sport, made a league or accepted an invitation to one. Opening the app is not enough. The old app\'s matchups, guests and friendships kept their original times, so this reads back to the start.',
    growth: 'Each line is the whole total as it stood at the end of each day or week, with everything from before the range in it. Beside each name: the total at the end of the range, and how much of it was added in the range. Ever engaged: did something other than recording (added a guest, made a friend, a custom sport or a league), whether or not they recorded before or after. Engaged only: did something and has not recorded; this line falls when one of them records. Ever active: did any product action, recording included. Someone counts once and is never taken off again, so it is not the same as DAU, WAU or MAU. Played: was in a matchup, whoever recorded it. Deleted accounts and matchups are gone from the past too.',
    rolling: 'Different people who did a product action in the 1, 7 or 30 days up to each point. People drop out again when they stop, so these can fall; the running totals above count everybody who ever did something. Whatever their adoption. Opening the app and signing in do not count.',
    sport_growth: 'Matchups: all that were ever recorded in the sport up to each point. Players: different people who were in at least one completed matchup of it, whoever recorded it, counted once however often they played. Registered: players with an account at that time. Guests: players without one. A guest who later claimed an account is one person: a guest until the account existed, registered from then on, so the two always add up to all players. Recorded it: accounts that entered a matchup of it themselves. Two unclaimed guests who are really one person cannot be told apart. Players whose account was deleted are not counted. Interest answers are never in here.',
    label: 'Friends, family, helpers and other known people are people you know. Together with test accounts and your own they are left out of every number, unless you tick "Include people I know" at the top; test accounts and your own never come in. Labels are only for this page: emails and campaigns do not look at them.',
    sign_ins: 'Only the latest sign-in of each account is kept, and only since the move of 2026-12-09. Most people stay signed in, so few sign-ins does not mean few people.',
    location: 'City and state or region come from the old app, which looked them up from the internet connection, so they are approximate. The country is that of the store or card someone bought Pro with; else the region their phone is set to; else the old app\'s. The old app\'s city is shown only when it is in that country. Nobody has typed in where they live, so none of this is reported by them, and a time zone is never turned into a place.',
    period: 'What happened during the range, by the day it was entered, against the same number of days before it. A matchup counts once however many people were in it, and a friendship once per pair.',
    sessions: 'A session is one person, one sport, one day it was played. Six Smash games in an evening are six matchups and one session, so sessions compare sports more fairly than matchups do.',
    super: 'Super users played in 10 or more completed matchups, in any sports, whoever recorded them. So someone can be a super user without having recorded anything themselves.',
    buyers: 'Potential buyers are Free accounts near or at a real limit. Matchups: a Free account can look back on its latest 10 in EACH sport, counted over every matchup it played in. Recording is never blocked; older matchups stay saved and Pro shows them. Guests: a Free account can keep 10 active guests, and the 11th cannot be added. 8 or 9 is approaching, 10 or more is reached. Someone near both is counted once in the total. These are counts for now; the past cannot be rebuilt, because guests can be archived.',
    paying: 'Paying customers have a real purchase that was not refunded. TestFlight and App Review purchases, gifts, Pro carried over from the old app and your own accounts are never counted.',
    weekly: 'Weeks run Sunday to Saturday; the first one here is still running. Came back: active that week and in some earlier week. Activated: recorded their first matchup ever.',
    months: 'Accounts by the month they were made, and what they have become since. A new month has had less time.',
    plans: 'Free: no Pro. Complimentary: a gift, or Pro carried over from the old app; it has no limits and has paid nothing here. Paying: a real purchase.',
    sport_people: 'People recorded that sport in the range. First time: they had never recorded it before. Registered players and guest players: were ever in a matchup of it, whoever recorded it. A custom sport named like a built-in one is counted with the built-in one; singles and doubles are the same sport.',
    interests: 'What people ticked when asked which sports they play (the old app\'s survey and the questions today), and how many of those same people were ever in a matchup of that sport here. What people say is kept apart from what they do.',
    feed: 'Accounts, recorded matchups, guests, friendships, custom sports, leagues, claimed history and purchases. Tap a name for that person.',
    journey: 'New accounts at least 7 days old that started in the range. Recorded: their own first matchup within 7 days. Came back: recorded again on another day within 14 days, of those at least 14 days past the first. Paid: up to now.',
    country: 'Known in one of three ways, best first: the country of the store or card someone bought Pro with; the region their phone is set to, which is a setting and not a location; or the country the old app last saw them in, from their internet connection. All are approximate. A time zone alone is never turned into a country, and nobody is asked.',
    about: 'From the optional questions and the old app\'s survey. An age given in the old survey is moved on by the years since. Only counts are shown, and never for fewer than five people.',
    always: 'On this tab, new accounts and their first weeks are measured from the move of 2026-12-09; the other tabs go back to the start. Three things are counted apart: new accounts (created, verified or not), verified accounts (the address was proven by its code) and activated customers (a new account that recorded a matchup within 7 days of when it could first be used). An account does not need to be verified to be activated. Your own accounts, test accounts and deleted matchups are never counted. Days are local days in America/Chicago.',
    code_requests: 'Distinct email addresses that asked for a sign-up code in the range. Resends and repeat tries collapse into one. Code emails have been logged only since the day shown.',
    accounts_created: 'New accounts created in the range, whether or not their email address is ever verified. Since 2026-12-18 an account can be used at once and its address is verified later (or never); before that the account row existed from the first code request, so people who never entered the code are counted here too.',
    verified: 'New accounts whose email address was verified (the code entered) in the range, not necessarily created in it. Not the same as activated: an unverified account can play, and a verified one may never record. Accounts made before 2026-12-18 count as verified from the moment they were confirmed.',
    verified_24h: 'Of the accounts created in the range: address verified within 24 hours, verified later, or still not verified now. Not verified is not a failed sign-up: those accounts can still be used and are counted in activation below.',
    accounts_total: 'Every account that could be used by the end of the range, verified or not, split into new accounts and accounts carried over from the old app. The verified count is the part whose address is proven.',
    activation: 'New accounts that could first be used in the range and are at least 7 days old, and what they did in their first 7 days from that moment: recorded a matchup (this is activated; verified or not), arrived with history a friend had recorded (they claimed a guest as they verified), appeared in someone else\'s matchup, or opened the app (2.1.0 and later only). Accounts under 7 days old are left out of the fractions until their week is up.',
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
  var state = { token: null, tab: 'overview', range: '30d', bucket: 'day', data: null, spend: null, open: {}, folds: {}, metric: 'matchups', sport: null, sportMetric: 'people', sportSort: 'people', users: {},
    from: '', to: '', known: false, lines: ['registered', 'ever_engaged', 'activated', 'super'], rolling: ['dau', 'wau', 'mau'], sports: null, players: 'players', feed: 'people', camp: null, marks: { organic: true, paid: true, email: true } };
  try { state.token = sessionStorage.getItem(TOKEN_KEY); } catch (e) { /* storage may be blocked: the session then lasts until reload */ }
  try { state.open = JSON.parse(sessionStorage.getItem(OPEN_KEY) || '{}') || {}; } catch (e) { state.open = {}; }
  var root = document.getElementById('app');

  function rememberOpen() { try { sessionStorage.setItem(OPEN_KEY, JSON.stringify(state.open)); } catch (e) { /* kept in memory only */ } }

  function signOut(message) {
    state.token = null; state.data = null; state.spend = null; state.users = {}; state.camp = null; asked++;
    var open = document.getElementById('person'); if (open) open.remove();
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
      }, function () { var e = new Error('Could not reach the server'); e.status = 0; throw e; });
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
  var TABS = [['overview', 'Overview'], ['users', 'Users'], ['sports', 'Sports'], ['revenue', 'Revenue'], ['more', 'More']];
  var ACTIONS = { overview: 'dashboard', sports: 'sports', revenue: 'revenue', more: 'overview' };
  var content, stamp, refreshBtn, bucketSeg, rangeSeg, customBox, knownBox, asked = 0;
  function seg(label, options, attr, pick) {
    return h('div', { class: 'seg', role: 'group', 'aria-label': label }, options.map(function (r) {
      var attrs = { type: 'button', onclick: function () { pick(r[0]); syncControls(); load(false); } };
      attrs[attr] = r[0];
      return h('button', attrs, r[1]);
    }));
  }
  function renderApp() {
    rangeSeg = seg('Date range', [['7d', '7 days'], ['30d', '30 days'], ['90d', '90 days'], ['1y', '1 year'], ['all', 'All'], ['custom', 'Custom']], 'data-range', function (v) {
      state.range = v; state.bucket = v === '7d' || v === '30d' ? 'day' : 'week';
      if (v === 'custom' && !state.from) { var d = new Date(), iso = function (x) { return x.getFullYear() + '-' + String(x.getMonth() + 101).slice(1) + '-' + String(x.getDate() + 100).slice(1); }; state.to = iso(d); d.setDate(d.getDate() - 59); state.from = iso(d); customBox.querySelectorAll('input').forEach(function (e, i) { e.value = i ? state.to : state.from; }); }
    });
    var dateField = function (label, key) { return h('label', { class: 'f' }, label, h('input', { type: 'date', class: 'field date', value: state[key], min: '2020-01-01', required: true, onchange: function (e) { state[key] = e.target.value; } })); };
    customBox = h('form', { class: 'bar custom', onsubmit: function (e) { e.preventDefault(); if (state.from > state.to) { toast('The first day is after the last.'); return; } load(false); } }, dateField('From', 'from'), dateField('To', 'to'), h('button', { class: 'btn primary', type: 'submit' }, 'Show'));
    var knownHelp = infoButton(DEFS.label);
    knownBox = h('div', { class: 'known' }, h('label', { class: 'check small' }, h('input', { type: 'checkbox', checked: state.known, onchange: function (e) { state.known = e.target.checked; load(false); } }), 'Include people I know'), knownHelp.button, knownHelp.text);
    bucketSeg = seg('Points of the chart', [['day', 'Daily'], ['week', 'Weekly']], 'data-bucket', function (v) { state.bucket = v; });
    refreshBtn = h('button', { class: 'btn small', type: 'button', onclick: function () { load(true); }, 'aria-label': 'Refresh the numbers' }, 'Refresh');
    stamp = h('span', { class: 'stamp' });
    content = h('div', { id: 'content' });
    root.replaceChildren(
      h('header', { class: 'top' }, brand(false), h('div', { class: 'bar' }, refreshBtn, h('button', { class: 'btn small', type: 'button', onclick: function () { signOut('Signed out.'); } }, 'Sign out'))),
      h('nav', { class: 'tabs', 'aria-label': 'Sections' }, TABS.map(function (t) { return h('button', { type: 'button', 'data-tab': t[0], onclick: function () { if (t[0] === 'users' && state.tab !== 'users') state.users = freshUsers(); go(t[0]); } }, t[1]); })),
      h('div', { class: 'bar controls' }, rangeSeg, customBox, bucketSeg, knownBox, stamp),
      content
    );
    syncControls();
  }
  function syncControls() {
    var mark = function (attr, value, name) { root.querySelectorAll('[' + attr + ']').forEach(function (b) { b.setAttribute(name, String(b.getAttribute(attr) === value)); }); };
    mark('data-range', state.range, 'aria-pressed'); mark('data-bucket', state.bucket, 'aria-pressed');
    root.querySelectorAll('[data-tab]').forEach(function (b) { if (b.getAttribute('data-tab') === state.tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    rangeSeg.hidden = state.tab === 'users'; // the list has its own filters
    customBox.hidden = state.tab === 'users' || state.range !== 'custom';
    bucketSeg.hidden = (state.tab !== 'overview' && state.tab !== 'sports') || state.range === '7d' || state.range === 'all';
  }
  function tabFromAddress() { var t = location.hash.slice(1); return TABS.some(function (x) { return x[0] === t; }) ? t : 'overview'; }
  /** Opens a tab. It becomes part of the address, so Back returns from a list of people to the count it was opened from. */
  function go(tab) {
    if (tab !== tabFromAddress()) history.pushState(null, '', '#' + tab);
    state.tab = tab; syncControls(); load(false);
    window.scrollTo(0, 0);
  }
  /** who: a filter by name, or {who, from, to, sport, recent, adoption} for the people behind a count of a period or a sport. */
  function openUsers(who, plan, sort, title) {
    var f = typeof who === 'object' && who ? who : { who: who };
    state.users = Object.assign(freshUsers(), { who: f.who || 'all', plan: plan || 'any', sort: sort || 'last_active', from: f.from || null, to: f.to || null, sport: f.sport || null, recent: !!f.recent, adoption: f.adoption || null, title: title || '' });
    go('users');
  }
  /** What every request for numbers carries. */
  function asking(more) { return Object.assign({ range: state.range, from: state.range === 'custom' ? state.from : null, to: state.range === 'custom' ? state.to : null, scope: state.known ? 'known' : 'organic' }, more); }
  window.addEventListener('popstate', function () { if (!state.token) return; state.tab = tabFromAddress(); syncControls(); load(false); });

  function start() { state.tab = tabFromAddress(); renderApp(); load(false); }

  /** Asks for the open tab's numbers. An answer that comes back after another question was asked is dropped. */
  function load(refresh) {
    var mine = ++asked, tab = state.tab;
    state.data = null; stamp.textContent = '';
    if (tab === 'users') return renderUsers();
    if (tab === 'more') loadSpendLists();
    refreshBtn.disabled = true;
    content.replaceChildren(h('p', { class: 'spin' }, 'Loading…'));
    var marked = tab === 'overview' || tab === 'sports' ? api('campaigns', asking()).catch(function () { return null; }) : null;
    return Promise.all([api(ACTIONS[tab], asking({ bucket: state.bucket, refresh: !!refresh })), marked]).then(function (got) {
      var data = got[0];
      if (mine !== asked) return;
      state.camp = got[1];
      refreshBtn.disabled = false;
      var r = data.range;
      stamp.textContent = (r.from ? dates(r.from, r.to) : 'All time to ' + day(r.to, true)) + (data.data_as_of ? ' · as of ' + when(data.data_as_of) : '');
      if (tab === 'more') { state.data = data; renderData(); } else ({ overview: renderOverview, sports: renderSports, revenue: renderRevenue })[tab](data);
    }).catch(function (e) {
      if (mine !== asked || e.message === 'session ended') return;
      refreshBtn.disabled = false;
      failed('Could not load the numbers: ' + (e.message || 'unknown error') + '. ', function () { load(false); });
    });
  }
  function failed(text, again) { content.replaceChildren(h('div', { class: 'note' }, text), h('button', { class: 'btn', type: 'button', onclick: again }, 'Try again')); }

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
  /** What the comparison covers: the period before this one. Only the "More" tab compares this way; the others write the earlier number out. */
  function compareStatus() {
    var r = state.data && state.data.range;
    if (!r || r.key === 'all' || !r.previous) return { on: false };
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
    var span = dates(c.from, c.to);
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
      head.some(Boolean) ? h('thead', null, h('tr', null, head.map(function (c, i) { return h('th', { class: opts.num && opts.num.indexOf(i) >= 0 ? 'num' : null }, c); }))) : null,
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
    var labels = opts.labels, series = opts.series, kind = opts.kind || 'column', fmt = opts.fmt || plain;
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
      var H = opts.span ? 168 : 150, P = { t: opts.span ? 26 : 10, r: 8, b: 22, l: 32 };
      var n = labels.length;
      var yMax = niceMax(Math.max(0, Math.max.apply(null, all.concat([0]))));
      var pw = W - P.l - P.r, ph = H - P.t - P.b, slot = n ? pw / n : pw;
      var x = function (i) { return P.l + slot * i + slot / 2; };
      var y = function (v) { return P.t + ph - (v / yMax) * ph; };
      var svg = sv('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': series.map(function (s) { return s.label; }).join(' and ') + ' over time' });
      [0, yMax / 2, yMax].filter(function (t, i, a) { return Number.isInteger(t) && a.indexOf(t) === i; }).forEach(function (t) {
        svg.append(sv('line', { class: 'grid', x1: P.l, x2: W - P.r, y1: y(t), y2: y(t) }), sv('text', { x: P.l - 6, y: y(t) + 4, 'text-anchor': 'end' }, fmt(t)));
      });
      var marks = opts.span ? eventLayer({ starts: opts.span.starts, stops: opts.span.stops, sports: opts.sports || null, x: function (i, f) { return P.l + slot * (i + f); }, top: P.t, height: ph, width: pw, right: W - P.r, tip: tip, wrap: wrap, W: W }) : null;
      if (marks) svg.append(marks.under);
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
        tip.replaceChildren.apply(tip, [h('div', null, h('b', null, labels[i] + (opts.partial === i ? ' (so far)' : '')))].concat(series.map(function (s, si) {
          return h('div', null, h('span', { style: 'color:' + colors[si] }, '● '), s.label + ': ', s.values[i] === null ? 'not measured' : fmt(s.values[i]));
        }), marks ? marks.at(i, (ev.clientX - r.left) / r.width * W) : []));
        tip.hidden = false;
        tip.style.left = Math.max(0, Math.min(wrap.clientWidth - tip.offsetWidth, x(i) / W * r.width - tip.offsetWidth / 2)) + 'px';
      };
      hit.addEventListener('pointermove', move); hit.addEventListener('pointerdown', move);
      hit.addEventListener('pointerleave', function () { tip.hidden = true; });
      svg.append(hit);
      if (marks) svg.append(marks.heads);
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

  // Eight colours in a fixed order, then the same eight dashed. A line keeps its colour whatever else is chosen.
  function lineLook(i) { return { color: 'var(--s' + (i % 8 + 1) + ')', dash: i < 8 ? null : i < 16 ? '6 4' : '2 4' }; }
  function swatch(look) { return sv('svg', { class: 'swatch', viewBox: '0 0 18 8', width: 18, height: 8, 'aria-hidden': 'true' }, sv('line', { x1: 1, x2: 17, y1: 4, y2: 4, 'stroke-dasharray': look.dash, style: 'stroke:' + look.color })); }
  /** Round steps from lo to hi, at most five of them, whole numbers only. */
  function ticksFor(lo, hi) {
    var raw = Math.max(1, (hi - lo) / 4), pow = Math.pow(10, Math.floor(Math.log10(raw)));
    var step = Math.max(1, [1, 2, 2.5, 5, 10].map(function (m) { return m * pow; }).filter(function (v) { return v >= raw && v === Math.round(v); })[0] || raw);
    var out = []; for (var t = Math.floor(lo / step) * step; t < hi + step; t += step) out.push(t);
    return out;
  }
  /** Any number of lines on one scale. series: [{label, look, values}]; stops: the last day of each point. */
  function lineChart(opts) {
    var wrap = h('div', { class: 'chart lines' }), plot = h('div'), tip = h('div', { class: 'tip', hidden: true }), foot = h('p', { class: 'muted small' }), S = opts.series, n = opts.stops.length;
    if (!S.length) return h('p', { class: 'muted small empty' }, 'Choose at least one line above.');
    var years = opts.stops[0].slice(0, 4) !== opts.stops[n - 1].slice(0, 4);
    var all = [].concat.apply([], S.map(function (s) { return s.values; })), hi = Math.max.apply(null, all), lo = Math.min.apply(null, all);
    // a small change on a large total would be a flat line: then the scale starts just below the lowest point, and says so
    var cut = lo > 20 && (hi - lo) < lo * 0.5, ticks = ticksFor(cut ? Math.max(0, lo - Math.max(1, (hi - lo) * 0.15)) : 0, Math.max(hi, 2)), y0 = ticks[0], y1 = ticks[ticks.length - 1];
    foot.textContent = (y0 > 0 ? 'The scale starts at ' + fmt(y0) + ', not at 0. ' : '') + (opts.foot || '');
    function draw() {
      var W = Math.max(260, Math.round(wrap.clientWidth || 320)), H = W < 520 ? 228 : 290, P = { t: 24, r: 12, b: 24, l: Math.max(30, fmt(y1).length * 8 + 10) }, pw = W - P.l - P.r, ph = H - P.t - P.b;
      var x = function (i) { return n < 2 ? P.l + pw / 2 : P.l + pw * i / (n - 1); }, y = function (v) { return P.t + ph - (v - y0) / (y1 - y0) * ph; };
      var svg = sv('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': S.map(function (s) { return s.label; }).join(', ') + ' from ' + day(opts.stops[0], true) + ' to ' + day(opts.stops[n - 1], true) });
      ticks.forEach(function (t) { svg.append(sv('line', { class: 'grid', x1: P.l, x2: W - P.r, y1: y(t), y2: y(t) }), sv('text', { x: P.l - 6, y: y(t) + 4, 'text-anchor': 'end' }, fmt(t))); });
      var marks = Math.min(n, W < 520 ? 3 : 6), seen = {};
      for (var q = 0; q < marks; q++) { var i = marks < 2 ? 0 : Math.round(q * (n - 1) / (marks - 1)); if (!seen[i]) svg.append(sv('text', { x: x(i), y: H - 6, 'text-anchor': n < 2 ? 'middle' : i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle' }, day(opts.stops[i], years && W >= 520))); seen[i] = 1; }
      var starts = opts.starts || opts.stops.map(function (d, i) { return i ? shiftDay(opts.stops[i - 1], 1) : d; });
      var events = eventLayer({ starts: starts, stops: opts.stops, sports: opts.sports || null, onPoints: true, x: function (i, f) { return i === 0 ? x(0) : x(i - 1) + (x(i) - x(i - 1)) * f; }, top: P.t, height: ph, width: pw, right: W - P.r, tip: tip, wrap: wrap, W: W });
      svg.append(events.under);
      var cross = sv('line', { class: 'cross', y1: P.t, y2: P.t + ph, visibility: 'hidden' }); svg.append(cross);
      S.forEach(function (s) {
        svg.append(sv('path', { class: 'ln', d: s.values.map(function (v, i) { return (i ? 'L' : 'M') + x(i).toFixed(1) + ',' + y(v).toFixed(1); }).join(' '), 'stroke-dasharray': s.look.dash, style: 'stroke:' + s.look.color }));
        svg.append(sv('circle', { class: 'end', cx: x(n - 1), cy: y(s.values[n - 1]), r: 4, style: 'fill:' + s.look.color }));
      });
      var hit = sv('rect', { x: P.l, y: P.t, width: pw, height: ph, fill: 'transparent' });
      var move = function (ev) {
        var r = svg.getBoundingClientRect(), i = Math.min(n - 1, Math.max(0, Math.round(((ev.clientX - r.left) / r.width * W - P.l) / pw * (n - 1)))) || 0;
        cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.setAttribute('visibility', 'visible');
        tip.replaceChildren.apply(tip, [h('div', null, h('b', null, (opts.bucket === 'week' ? 'Up to ' : '') + day(opts.stops[i], true)))].concat(S.slice().sort(function (a, b) { return b.values[i] - a.values[i]; }).map(function (s) { return h('div', { class: 'tiprow' }, swatch(s.look), h('span', null, s.label), h('b', { class: 'num' }, fmt(s.values[i]))); }), events.at(i, (ev.clientX - r.left) / r.width * W)));
        tip.hidden = false;
        tip.style.left = Math.max(0, Math.min(wrap.clientWidth - tip.offsetWidth, x(i) / W * r.width + (x(i) > W / 2 ? -tip.offsetWidth - 12 : 12))) + 'px';
      };
      hit.addEventListener('pointermove', move); hit.addEventListener('pointerdown', move);
      hit.addEventListener('pointerleave', function () { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); });
      svg.append(hit, events.heads); plot.replaceChildren(svg);
    }
    var filled = false, tv = h('details', { class: 'tv', ontoggle: function () {
      if (filled) return; filled = true;
      tv.append(table(['Up to'].concat(S.map(function (s) { return s.label; })), opts.stops.map(function (d, i) { return [day(d, true)].concat(S.map(function (s) { return fmt(s.values[i]); })); }).reverse(), { num: S.map(function (s, i) { return i + 1; }) }));
    } }, h('summary', null, 'Table view'));
    wrap.append(plot, tip, foot, tv);
    if (typeof ResizeObserver !== 'undefined') { var last = -1; new ResizeObserver(function () { if (wrap.clientWidth !== last) { last = wrap.clientWidth; draw(); } }).observe(wrap); } else draw();
    return wrap;
  }
  /** The names to choose from are the legend too: a pressed one is on the chart, and each shows its number. */
  function linePicker(items, chosen, change) {
    return h('div', { class: 'picks', role: 'group' }, items.map(function (it) {
      var on = chosen.indexOf(it.key) >= 0;
      return h('button', { type: 'button', class: 'pickb', 'data-line': it.key, 'aria-pressed': String(on), onclick: function () { change(on ? chosen.filter(function (k) { return k !== it.key; }) : chosen.concat([it.key])); } },
        swatch(it.look), h('span', null, it.label), h('b', { class: 'num' }, fmt(it.now)), it.added === null || it.added === undefined ? null : h('span', { class: 'added num' }, (it.added > 0 ? '+' : it.added < 0 ? '−' : '±') + fmt(Math.abs(it.added))));
    }));
  }
  /** Two days as one range; the first says its year when it is another one. */
  function dates(from, to) { return day(from, from.slice(0, 4) !== to.slice(0, 4)) + ' – ' + day(to, true); }
  function last(list) { return list[list.length - 1]; }

  function seriesLabel(p, bucket) { return bucket === 'week' ? 'Week of ' + day(p.start) : day(p.start); }
  function spanOf(pts, bucket, to) { return pts.length ? { starts: pts.map(function (p) { return p.start; }), stops: pts.map(function (p) { var d = bucket === 'week' ? shiftDay(p.start, 6) : p.start; return d > to ? to : d; }) } : null; }
  function partialIndex(pts) { for (var i = 0; i < pts.length; i++) if (pts[i].partial) return i; return -1; }

  // ---- campaign events on the graphs ------------------------------------------------------------------------------------
  var EVENT_KINDS = { organic: 'Organic', paid: 'Paid ads', email: 'Email' };
  var EVENT_STATUS = { scheduled: 'Scheduled, not sent or shown yet', no_delivery: 'Active, nothing delivered', delivering: 'Delivering', ended: 'Ended', sent: 'Sent' };
  var EVENT_SPORTS = { poker: 'Poker', smash: 'Smash', pingpong: 'Ping Pong', pool: 'Pool', basketball: 'Basketball', tennis: 'Tennis', golf: 'Golf', pickleball: 'Pickleball', bowling: 'Bowling', dye: 'Dye' };
  function sportName(k) { return !k ? 'No one sport' : EVENT_SPORTS[k] || k; }
  function appText(e) { return e.kind === 'email' ? null : e.shows_app === true ? 'App on screen' : e.shows_app === false ? 'No app on screen' : 'App on screen: not checked'; }
  function eventEnd(e) { return e.ends_on || e.starts_on; }
  function daysApart(a, b) { var n = function (d) { var p = d.split('-').map(Number); return Date.UTC(p[0], p[1] - 1, p[2]); }; return Math.round((n(b) - n(a)) / 86400000); }
  function eventDates(e) { return e.ends_on && e.ends_on !== e.starts_on ? dates(e.starts_on, e.ends_on) : day(e.starts_on, true); }
  /** The events of the kinds switched on that touch these days. sports: null for all; otherwise those sports and the events of no one sport. */
  function eventsIn(from, to, sports) {
    var all = (state.camp && state.camp.events) || [];
    return all.filter(function (e) { return state.marks[e.kind] && e.starts_on <= to && eventEnd(e) >= from && (!sports || !e.sport || sports.indexOf(e.sport) >= 0); });
  }
  function eventNumbers(e) {
    return [e.views === null ? null : fmt(e.views) + ' views', e.reach === null ? null : (e.kind === 'email' ? fmt(e.reach) + ' received it' : 'reach ' + fmt(e.reach)), e.spend_cents === null ? null : usd(e.spend_cents / 100) + ' spent'].filter(Boolean).join(' · ');
  }
  function eventMark(kind) {
    return sv('svg', { class: 'evmark ' + kind, viewBox: '-6 -6 12 12', width: 11, height: 11, 'aria-hidden': 'true' }, kind === 'paid' ? sv('rect', { x: -4, y: -4, width: 8, height: 8 }) : kind === 'email' ? sv('path', { d: 'M0,-5.5L5.5,0L0,5.5L-5.5,0Z' }) : sv('circle', { r: 4.5 }));
  }
  function eventTip(e) {
    return h('div', { class: 'evtip' }, h('div', null, eventMark(e.kind), ' ', h('b', null, e.name)),
      h('div', { class: 'muted' }, [eventDates(e), e.platform, e.sport ? sportName(e.sport) : null, appText(e), eventNumbers(e) || null].filter(Boolean).join(' · ')));
  }
  var drawn = 0;
  /**
   * Shades and marks the events on a chart. x(i, f) is the place f of the way through point i (0 its first day, 1 after its last).
   * Returns the shading, to go under the data; the heads, to go above everything; and the events of one point, for its tooltip.
   */
  function eventLayer(c) {
    var n = c.stops.length, first = c.starts[0], end = c.stops[n - 1], list = eventsIn(first, end, c.sports), id = 'ev' + (++drawn);
    var place = function (d, after) {
      var i = 0; while (i < n - 1 && c.stops[i] < d) i++;
      return c.x(i, Math.max(0, Math.min(1, (daysApart(c.starts[i], d) + (after ? 1 : 0)) / (daysApart(c.starts[i], c.stops[i]) + 1))));
    };
    var under = sv('g', { class: 'events' }), heads = sv('g', { class: 'heads' }), taken = [], xs = new Map();
    under.append(sv('defs', null, Object.keys(EVENT_KINDS).map(function (k) {
      var stop = function (o, a) { return sv('stop', { offset: o, style: 'stop-color:var(--ev-' + k + ');stop-opacity:' + a }); };
      return [sv('linearGradient', { id: id + k + 'one', x1: 0, x2: 1, y1: 0, y2: 0 }, stop(0, 0.22), stop(1, 0)), sv('linearGradient', { id: id + k + 'run', x1: 0, x2: 0, y1: 0, y2: 1 }, stop(0, 0.2), stop(1, 0.04))];
    })));
    list.forEach(function (e) {
      var ranged = !!e.ends_on && e.ends_on !== e.starts_on, a = place(e.starts_on < first ? first : e.starts_on, c.onPoints), planned = e.status === 'scheduled' || e.status === 'no_delivery';
      var b = ranged ? place(eventEnd(e) > end ? end : eventEnd(e), true) : a + Math.min(34, Math.max(10, c.width * 0.045));
      under.append(sv('rect', { x: a.toFixed(1), y: c.top, width: Math.max(3, Math.min(b, c.right) - a).toFixed(1), height: c.height, fill: 'url(#' + id + e.kind + (ranged ? 'run' : 'one') + ')', opacity: planned ? 0.5 : 1 }),
        sv('line', { class: 'evline ' + e.kind, x1: a.toFixed(1), x2: a.toFixed(1), y1: c.top, y2: c.top + c.height, 'stroke-dasharray': ranged ? null : '3 3' }));
      var level = 0; while (taken.some(function (t) { return t[1] === level && Math.abs(t[0] - a) < 10; }) && level < 4) level++;
      taken.push([a, level]); xs.set(e, a);
      var head = sv('g', { class: 'evhead ' + e.kind, tabindex: 0, role: 'button', 'data-event': e.name, 'aria-label': EVENT_KINDS[e.kind] + ': ' + e.name + ', ' + eventDates(e), transform: 'translate(' + a.toFixed(1) + ',' + (c.top - 6 + level * 11) + ')' },
        sv('circle', { r: 9, fill: 'transparent' }), e.kind === 'paid' ? sv('rect', { class: 'shape', x: -4, y: -4, width: 8, height: 8 }) : e.kind === 'email' ? sv('path', { class: 'shape', d: 'M0,-5.5L5.5,0L0,5.5L-5.5,0Z' }) : sv('circle', { class: 'shape', r: 4.5 }));
      var show = function () { c.tip.replaceChildren(eventTip(e), h('div', { class: 'muted' }, 'Click or tap for details')); c.tip.hidden = false; c.tip.style.left = Math.max(0, Math.min(c.wrap.clientWidth - c.tip.offsetWidth, a / c.W * c.wrap.clientWidth - c.tip.offsetWidth / 2)) + 'px'; };
      head.addEventListener('pointerenter', show); head.addEventListener('focus', show);
      head.addEventListener('pointerleave', function () { c.tip.hidden = true; }); head.addEventListener('blur', function () { c.tip.hidden = true; });
      head.addEventListener('click', function () { c.tip.hidden = true; openEvent(e); });
      head.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); openEvent(e); } });
      heads.append(head);
    });
    return { under: under, heads: heads, count: list.length, at: function (i, px) {
      // the events of the point, and any whose marker is under the pointer
      var on = list.filter(function (e) { return (e.starts_on <= c.stops[i] && eventEnd(e) >= c.starts[i]) || Math.abs(xs.get(e) - px) < 8; });
      return on.slice(0, 4).map(eventTip).concat(on.length > 4 ? [h('div', { class: 'muted' }, 'and ' + (on.length - 4) + ' more')] : []);
    } };
  }
  /** The next so-many days after an event, next to the same number before it. */
  function eventAfter(e) {
    var near = ((state.camp && state.camp.events) || []).filter(function (x) { return x !== e && x.starts_on <= shiftDay(e.starts_on, 6) && eventEnd(x) >= e.starts_on; }).length;
    if (!e.after) return h('p', { class: 'muted small' }, 'Nothing to count yet.');
    var of = function (n, before) { return fmt(n) + ' (before: ' + fmt(before) + ')'; };
    return [table(['From its first day', 'Registered', 'Activated'], e.after.map(function (w) { return [(w.days === 1 ? 'That day' : w.days + ' days') + (w.complete ? '' : ' (so far)'), of(w.registered, w.registered_before), of(w.activated, w.activated_before)]; }), { num: [1, 2], wrap: [0] }),
      near ? h('p', { class: 'muted small' }, plural(near, 'other event') + ' fell in the same 7 days, so these counts are shared with ' + (near === 1 ? 'it.' : 'them.')) : null,
      h('p', { class: 'muted small' }, 'Everybody who registered, or recorded a first matchup, in those days; in brackets, the same number of days before. A change seen, not sign-ups this event is known to have brought: other things happen in the same days.')];
  }
  function openEvent(e) {
    var rows = [['Type', EVENT_KINDS[e.kind]], e.status ? ['Status', EVENT_STATUS[e.status] || e.status] : null, ['Date', eventDates(e)], e.platform ? ['Platform', e.platform] : null, ['Sport', sportName(e.sport)], e.kind === 'email' ? null : ['App on screen', e.shows_app === true ? 'Yes, the app is shown' : e.shows_app === false ? 'No, general sports entertainment' : 'Not checked'],
      e.views === null ? null : ['Views', fmt(e.views)], e.reach === null ? null : [e.kind === 'email' ? 'Received it' : 'Reach', fmt(e.reach)], e.spend_cents === null ? null : ['Spent', usd(e.spend_cents / 100)],
      e.landing ? ['Ad page', fmt(e.landing.visits) + ' visits (' + fmt(e.landing.visits_in_app) + ' inside Instagram or Facebook) · ' + fmt(e.landing.app_store) + ' App Store taps · ' + fmt(e.landing.web_start) + ' browser starts · ' + fmt(e.landing.web_signups) + ' web sign-ups. Counted from Dec 28; installs are not counted.'] : null,
      e.url ? ['Link', h('a', { href: e.url, target: '_blank', rel: 'noopener noreferrer' }, e.url.replace(/^https?:\/\/(www\.)?/, ''))] : null, e.notes ? ['Notes', e.notes] : null].filter(Boolean);
    dialog(e.name, Promise.resolve([table(['', ''], rows.map(function (r) { return r; }), { wrap: [1] }), h('h3', null, 'What happened next'), eventAfter(e),
      e.id ? h('div', { class: 'actions' }, h('button', { class: 'btn small', type: 'button', onclick: function () { editEvent(e); } }, 'Edit'),
        h('button', { class: 'btn small', type: 'button', onclick: function (ev) { var b = ev.target; if (b.textContent !== 'Delete for good?') { b.textContent = 'Delete for good?'; return; } api('campaign_delete', { id: e.id }).then(function () { eventsChanged('Deleted.'); }).catch(function (x) { toast(x.message); }); } }, 'Delete')) : null]));
  }
  function eventsChanged(said) { var box = document.getElementById('person'); if (box) box.close(); toast(said); load(false); }
  function editEvent(e) {
    var v = e || { kind: 'organic', starts_on: '' };
    var field = function (label, el) { return h('label', { class: 'f' }, label, el); };
    var input = function (name, type, value, more) { return h('input', Object.assign({ class: 'field', name: name, type: type, value: value === null || value === undefined ? '' : String(value) }, more)); };
    var choose = function (name, pairs, value) { return h('select', { class: 'field', name: name }, pairs.map(function (p) { return h('option', { value: p[0], selected: p[0] === (value || '') }, p[1]); })); };
    var sports = Object.keys(EVENT_SPORTS).map(function (k) { return [k, EVENT_SPORTS[k]]; });
    if (v.sport && !EVENT_SPORTS[v.sport]) sports.push([v.sport, v.sport]);
    var error = h('p', { class: 'note', hidden: true });
    var form = h('form', { class: 'evform', onsubmit: function (ev) {
      ev.preventDefault();
      var get = function (n) { return form.elements.namedItem(n).value.trim(); }, num = function (n) { return get(n) === '' ? null : Math.round(Number(get(n))); };
      var out = { name: get('name'), kind: get('kind'), platform: get('platform'), starts_on: get('starts_on'), ends_on: get('ends_on'), sport: get('sport'), url: get('url'), status: get('status'), notes: get('notes'), shows_app: get('shows_app') === '' ? null : get('shows_app') === 'yes',
        spend_cents: get('spend') === '' ? null : Math.round(Number(get('spend')) * 100), views: num('views'), reach: num('reach') };
      api('campaign_save', { id: e && e.id, event: out }).then(function () { eventsChanged('Saved.'); }).catch(function (x) { error.textContent = x.message; error.hidden = false; });
    } },
      field('Name', input('name', 'text', v.name, { required: true, maxlength: 160 })),
      field('Type', choose('kind', Object.keys(EVENT_KINDS).map(function (k) { return [k, EVENT_KINDS[k]]; }), v.kind)),
      field('Platform', input('platform', 'text', v.platform, { maxlength: 80 })),
      field('First day', input('starts_on', 'date', v.starts_on, { required: true })),
      field('Last day, if it ran longer', input('ends_on', 'date', v.ends_on)),
      field('Sport', choose('sport', [['', 'No one sport']].concat(sports), v.sport)),
      field('Status', choose('status', [['', '—']].concat(Object.keys(EVENT_STATUS).map(function (k) { return [k, EVENT_STATUS[k]]; })), v.status)),
      field('App on screen', choose('shows_app', [['', 'Not checked'], ['yes', 'Yes'], ['no', 'No']], v.shows_app === true ? 'yes' : v.shows_app === false ? 'no' : '')),
      field('Link', input('url', 'url', v.url, { maxlength: 500 })),
      field('Spent, $', input('spend', 'number', v.spend_cents === null || v.spend_cents === undefined ? '' : v.spend_cents / 100, { min: 0, step: '0.01' })),
      field('Views', input('views', 'number', v.views, { min: 0, step: 1 })),
      field('Reach, or people it reached', input('reach', 'number', v.reach, { min: 0, step: 1 })),
      field('Notes', h('textarea', { class: 'field', name: 'notes', rows: 3, maxlength: 2000 }, v.notes || '')),
      error, h('div', { class: 'actions' }, h('button', { class: 'btn', type: 'submit' }, 'Save')));
    dialog(e ? 'Edit event' : 'Add event', Promise.resolve([form]));
  }
  /** Above the graphs: which kinds are drawn, and the events of the dates shown, each opening its details. */
  function campaignPanel(from, to, redraw) {
    if (!state.camp) return panel(heading('Campaigns on the graphs'), h('p', { class: 'muted small' }, 'The campaign events could not be loaded. The graphs below are unmarked.'));
    var inDates = (state.camp.events || []).filter(function (e) { return e.starts_on <= to && eventEnd(e) >= from; });
    var shown = inDates.filter(function (e) { return state.marks[e.kind]; }).reverse();
    var week = function (e) { var w = e.after[1]; return fmt(w.registered) + ', ' + fmt(w.registered_before) + ' in the 7 before' + (w.complete ? '' : ' (so far)'); };
    var list = h('details', { class: 'tv', open: !!state.open.events, ontoggle: function () { state.open.events = list.open; rememberOpen(); } }, h('summary', null, plural(shown.length, 'event') + ' in these dates'),
      shown.length ? h('ul', { class: 'evlist' }, shown.map(function (e) {
        var w = (e.after || [])[1];
        return h('li', null, eventMark(e.kind), h('div', null, h('button', { class: 'linkish', type: 'button', onclick: function () { openEvent(e); } }, e.name),
          h('div', { class: 'muted small' }, [eventDates(e), appText(e), eventNumbers(e) || null, w ? 'registered in 7 days: ' + week(e) : null].filter(Boolean).join(' · '))));
      })) : h('p', { class: 'muted small' }, 'None.'));
    return panel(heading('Campaigns on the graphs'),
      h('div', { class: 'evbar' }, Object.keys(EVENT_KINDS).map(function (k) {
        return h('button', { type: 'button', class: 'pickb', 'data-kind': k, 'aria-pressed': String(state.marks[k]), onclick: function () { state.marks[k] = !state.marks[k]; redraw(); } }, eventMark(k), h('span', null, EVENT_KINDS[k]), h('b', { class: 'num' }, fmt(inDates.filter(function (e) { return e.kind === k; }).length)));
      }), h('button', { class: 'btn small', type: 'button', onclick: function () { editEvent(null); } }, 'Add event')),
      list);
  }

  // ---- the More tab --------------------------------------------------------------------------------------------------------
  function renderData() {
    var o = state.data;
    var expand = h('div', { class: 'expand small' },
      h('button', { class: 'linkish', type: 'button', onclick: function () { setAll(true); } }, 'Expand all'),
      ' · ',
      h('button', { class: 'linkish', type: 'button', onclick: function () { setAll(false); } }, 'Collapse all'));
    build(clear(content), null, [
      healthStatus(o.health),
      h('div', { class: 'sechead' }, h('h2', null, 'New accounts, guests and marketing'), expand),
      h('p', { class: 'muted small' }, 'New accounts on this tab are the ones made in the new app, from ' + day(MEASURE_START, true) + ' on, so there can be fewer than on the Overview.'),
      compareLine(),
      journey(o.funnel && o.funnel.current),
      growthSection(o, o.growth.current, o.growth.previous, o.funnel && o.funnel.current),
      sourcesSection(o, o.acquisition.current, o.funnel && o.funnel.current),
      audienceSection(o.audience),
      guestsSection(o, o.guests.current, o.guests.previous),
      messagesSection(o.messages),
      spendSection(o),
      manageSection(o),
      gapsSection(o),
      h('footer', { class: 'page' }, 'This page holds no data of its own. Numbers come from the owner-analytics function when you open or refresh it. Generated ' + when(o.generated_at) + '.')]);
    renderSpendLists();
  }
  function setAll(open) {
    content.querySelectorAll('details.sec').forEach(function (d) { d.open = open; });
  }

  // ---- pieces of the tabs ----------------------------------------------------------------------------------------------------
  function pct(n, of, digits) { return of ? (n / of * 100).toFixed(digits === undefined ? 1 : digits) + '%' : '—'; }
  function usd(v) { return money(Math.round(Number(v) * 100), 'USD'); }
  /** The number, and how it differs from the period before. The earlier value is always written out: a percentage of a handful is noise. */
  function change(cur, prev, before) {
    if (prev === null || prev === undefined) return null;
    var d = cur - prev;
    var text = (d === 0 ? 'same as ' : (d > 0 ? '▲ ' : '▼ ') + (prev >= 20 ? Math.round(Math.abs(d) / prev * 100) + '% ' : '') + (d > 0 ? 'up from ' : 'down from ') + fmt(prev)) + (before ? (d === 0 ? '' : ', ') + before : d === 0 ? 'before' : '');
    return h('div', { class: 'delta ' + (d > 0 ? 'up' : d < 0 ? 'down' : 'flat') }, text);
  }
  function countLink(n, onclick, label) { return h('button', { class: 'linkish count', type: 'button', onclick: onclick, 'aria-label': label ? label + ': ' + fmt(n) + '. Show them' : null }, fmt(n)); }
  function peopleLink(n, who, label, plan, sort) { return n ? countLink(n, function () { openUsers(who, plan, sort, label); }, label) : fmt(n); }
  function heading(text, help) { var i = help ? infoButton(help) : null; return [h('div', { class: 'h3row' }, h('h3', null, text), i && i.button), i && i.text]; }
  function panel() { return h('div', { class: 'panel gap' }, Array.prototype.slice.call(arguments)); }
  function select(label, options, value, pick) {
    var opt = function (o) { return h('option', { value: o[0], selected: o[0] === value }, o[1]); };
    return h('label', { class: 'f' }, label, h('select', { onchange: function (e) { pick(e.target.value); } }, options.map(function (o) { return Array.isArray(o[1]) ? h('optgroup', { label: o[0] }, o[1].map(opt)) : opt(o); })));
  }
  /** A table whose headings sort it. cols: [{key, label, cell(row), num, wrap, first}]. */
  function sortable(cols, rows, sort, desc, pick) {
    return h('div', { class: 'scroll' }, h('table', { class: 'sortable' },
      h('thead', null, h('tr', null, cols.map(function (c) {
        var on = c.key && c.key === sort;
        return h('th', { class: c.num ? 'num' : null, scope: 'col', 'aria-sort': on ? (desc ? 'descending' : 'ascending') : null },
          c.key ? h('button', { type: 'button', class: 'sort', onclick: function () { pick(c.key); } }, c.label, h('span', { 'aria-hidden': 'true' }, on ? (desc ? ' ↓' : ' ↑') : '')) : c.label);
      }))),
      h('tbody', null, rows.map(function (r) { return h('tr', null, cols.map(function (c) { return h('td', { class: c.num ? 'num' : c.wrap ? 'wrap' : null }, c.cell(r)); })); }))));
  }

  // ---- Overview ----------------------------------------------------------------------------------------------------------------
  var ADOPTION = { activated: ['Activated', 'recorded a matchup'], engaged: ['Engaged', 'did something, recorded nothing'], registered: ['Registered only', 'no product action yet'] };
  /** The bars: what happened in each day or week. Totals and active people have their own lines above. */
  var METRICS = { matchups: 'Matchups recorded', sessions: 'Sessions', recorders: 'People who recorded', active: 'Active people', accounts: 'New accounts', activated: 'Newly activated', guests: 'Guests added', friends: 'Friendships made' };
  function metricChart(o) {
    var pts = o.series.points, week = o.series.bucket === 'week';
    return h('div', null,
      trendChart({ span: spanOf(pts, o.series.bucket, o.range.to), labels: pts.map(function (p) { return seriesLabel(p, o.series.bucket); }), partial: partialIndex(pts), series: [{ label: METRICS[state.metric] + (week ? ' each week' : ' each day'), values: pts.map(function (p) { return p[state.metric]; }) }] }),
      h('p', { class: 'muted small' }, 'Only what happened in each ' + (week ? 'week, Sunday to Saturday' : 'day') + '. A paler bar is still running.'));
  }
  function chartPanel(o) {
    var box = h('div', null, metricChart(o));
    return panel(heading('What happened each ' + o.series.bucket, DEFS.period), h('div', { class: 'pick' }, select('Show', Object.keys(METRICS).map(function (k) { return [k, METRICS[k]]; }), state.metric, function (v) { state.metric = v; box.replaceChildren(metricChart(o)); })), box);
  }
  /** [key, name, group, who opens it]. The order fixes each line's colour. */
  var TOTALS = [['registered', 'Registered', 'people', 'joined_in'], ['ever_engaged', 'Ever engaged', 'people', 'ever_engaged'], ['activated', 'Activated', 'people', 'activated_in'], ['ever_active', 'Ever active', 'people', 'ever_active'], ['super', 'Super users', 'people', 'super_in'],
    ['matchups', 'Matchups', 'things'], ['guests', 'Guests', 'things'], ['friends', 'Friendships', 'things'],
    ['engaged_only', 'Engaged only', 'people'], ['registered_only', 'Registered only', 'people'], ['ever_played', 'Played', 'people', 'ever_played'], ['sessions', 'Sessions', 'things'], ['custom_sports', 'Custom sports', 'things'], ['leagues', 'Leagues and groups', 'things']];
  function growthPanel(o) {
    var L = o.lines, box = h('div'), items = TOTALS.map(function (t, i) { var v = L.totals[t[0]]; return { key: t[0], label: t[1], group: t[2], who: t[3], look: lineLook(i), values: v, now: last(v), added: L.before ? last(v) - L.before[t[0]] : null }; });
    var draw = function () {
      var pick = function (g) { return linePicker(items.filter(function (x) { return x.group === g; }), state.lines, function (v) { state.lines = v; draw(); }); };
      var on = items.filter(function (x) { return state.lines.indexOf(x.key) >= 0; }), people = on.filter(function (x) { return x.who && x.now; });
      box.replaceChildren(h('div', { class: 'pickrow' }, h('span', { class: 'muted small' }, 'People'), pick('people')), h('div', { class: 'pickrow' }, h('span', { class: 'muted small' }, 'Also'), pick('things')),
        lineChart({ starts: L.starts, stops: L.stops, bucket: L.bucket, series: on, foot: 'Totals up to each point, everything before the range included.' + (L.before ? ' + is what the range added.' : '') }),
        people.length ? h('p', { class: 'small' }, 'See the people: ', people.map(function (x, i) { return [i ? ', ' : '', peopleLinkText(x.label + ' (' + fmt(x.now) + ')', { who: x.who, to: o.range.to }, x.label)]; })) : '');
    };
    draw();
    return panel(heading('Growth: running totals', DEFS.growth), box);
  }
  function rollingPanel(o) {
    var L = o.lines, box = h('div'), items = [['dau', 'DAU'], ['wau', 'WAU'], ['mau', 'MAU']].map(function (r, i) { return { key: r[0], label: r[1], look: lineLook(i), values: L.rolling[r[0]], now: last(L.rolling[r[0]]) }; });
    var draw = function () { box.replaceChildren(linePicker(items, state.rolling, function (v) { state.rolling = v; draw(); }), lineChart({ starts: L.starts, stops: L.stops, bucket: L.bucket, series: items.filter(function (x) { return state.rolling.indexOf(x.key) >= 0; }), foot: 'Different people active in the 1, 7 or 30 days up to each point. Not a running total.' })); };
    draw();
    return panel(heading('Active people: DAU, WAU and MAU', DEFS.rolling), box);
  }
  function peopleLinkText(text, who, title, sort) { return h('button', { class: 'linkish', type: 'button', onclick: function () { openUsers(who, null, sort, title); } }, text); }
  function shiftDay(d, n) { var p = d.split('-').map(Number); return new Date(Date.UTC(p[0], p[1] - 1, p[2] + n)).toISOString().slice(0, 10); }
  function kpi(label, value, extra, sub, help) {
    var i = help ? infoButton(help) : null;
    return h('div', { class: 'qcard' }, h('div', { class: 'label' }, h('span', null, label), i && i.button), h('div', { class: 'value' }, value), extra, sub ? h('div', { class: 'sub' }, sub) : null, i && i.text);
  }
  function renderOverview(o) {
    var C = o.current, P = o.previous, S = o.standing, days = o.range.days;
    var span = o.range.key === 'all' ? 'Since the beginning' : 'In these ' + days + ' days';
    var was = function (f) { return P ? f(P) : undefined; };
    var A = C.adoption, rate = A.activated / Math.max(1, C.accounts_total), rateWas = P && P.accounts_total ? P.adoption.activated / P.accounts_total : null;
    var points = rateWas === null ? null : Math.round((rate - rateWas) * 1000) / 10;
    var R = { from: o.range.from, to: o.range.to }, inRange = function (who) { return { who: who, from: R.from, to: R.to }; }, now = o.range.to === o.today, spanText = o.range.from ? dates(R.from, R.to) : 'all time';
    var win = function (key, label, text) { return kpi(label, peopleLink(C.windows[key], { who: 'active_in', from: shiftDay(R.to, key === 'dau' ? 0 : key === 'wau' ? -6 : -29), to: R.to }, label), key === 'dau' ? null : change(C.windows[key], was(function (p) { return p.windows[key]; }), days + ' days earlier'), text, key === 'dau' ? DEFS.active_people : null); };
    var t = function (label, key, who) { return h('div', { class: 'tile' }, h('div', { class: 'label' }, label), h('div', { class: 'value' }, who ? peopleLink(C[key], inRange(who), label + ', ' + spanText) : fmt(C[key])), change(C[key], was(function (p) { return p[key]; }))); };
    var health = healthStatus(o.health), trouble = / bad/.test(' ' + health.className);
    var B = S.buyers, total = S.registered;
    var grown = function (key) { if (!P || !now) return ''; var d = A[key] - P.adoption[key]; return (d > 0 ? '+' : d < 0 ? '−' : '') + fmt(Math.abs(d)) + ' in ' + days + ' days'; };
    build(clear(content), null, [
      trouble ? health : null,
      h('div', { class: 'cards lead' },
        kpi('Activation rate', pct(A.activated, C.accounts_total), points === null ? null : h('div', { class: 'delta ' + (points > 0 ? 'up' : points < 0 ? 'down' : 'flat') }, points === 0 ? 'same as ' + days + ' days earlier' : (points > 0 ? '▲ ' : '▼ ') + Math.abs(points) + ' points in ' + days + ' days'),
          [peopleLink(A.activated, { who: 'activated_in', to: R.to }, 'Activated'), ' of ' + fmt(C.accounts_total) + ' accounts recorded a matchup' + (o.range.key === 'all' ? '' : ' · new accounts: ' + fmt(C.accounts_activated) + ' of ' + fmt(C.accounts))], DEFS.activation_rate + ' ' + DEFS.adoption),
        win('dau', 'DAU', now ? 'active today so far' : 'active on ' + day(R.to, true)), win('wau', 'WAU', 'active in the 7 days to ' + (now ? 'today' : day(R.to))), win('mau', 'MAU', 'active in the 30 days to ' + (now ? 'today' : day(R.to)))),
      h('section', { class: 'period', 'aria-label': span }, heading(span, DEFS.period + ' ' + DEFS.sessions),
        h('div', { class: 'tiles' }, t('New accounts', 'accounts', 'joined_in'), t('Newly activated', 'activated', 'activated_in'), t('Matchups', 'matchups'), t('Sessions', 'sessions'), t('People who recorded', 'recorders', 'recorded_in'), t('Guests added', 'guests'), t('Friendships', 'friends')),
        informational(o, inRange)),
      campaignPanel(o.lines.starts[0], o.lines.stops[o.lines.stops.length - 1], function () { renderOverview(o); }),
      growthPanel(o), rollingPanel(o),
      h('section', { class: 'totals', 'aria-label': 'In all' }, heading(now ? 'In all, up to now' : 'In all, up to ' + day(R.to, true)),
        h('div', { class: 'kv' }, [['Registered users', peopleLink(C.accounts_total, { who: 'joined_in', to: R.to }, 'Registered users')], ['Matchups', fmt(C.matchups_total)], ['Guests', fmt(C.guests_total)], ['Friendships', fmt(C.friends_total)],
          ['Paying customers', peopleLink(S.plans.paid, 'all', 'Paying customers', 'paid')], ['Complimentary Pro', peopleLink(S.plans.complimentary, 'all', 'Complimentary Pro', 'complimentary')], ['Verified revenue', h('button', { class: 'linkish count', type: 'button', onclick: function () { go('revenue'); } }, usd(S.revenue_usd))]].map(function (x) { return h('span', null, x[0] + ' ', h('b', null, x[1])); }))),
      chartPanel(o),
      h('div', { class: 'two' },
        panel(heading('Where the ' + fmt(total) + ' registered users stand', DEFS.adoption),
          S.adoption.map(function (a) {
            return h('div', { class: 'step' }, h('div', null, h('b', null, ADOPTION[a.key][0]), h('div', { class: 'muted small' }, ADOPTION[a.key][1])), h('div', { class: 'track' }, h('span', { class: 'fill', style: 'width:' + (total ? a.n / total * 100 : 0) + '%' })),
              h('div', { class: 'num' }, peopleLink(a.n, a.key, ADOPTION[a.key][0]), ' (' + pct(a.n, total, 0) + ')', h('div', { class: 'muted small' }, grown(a.key))));
          }),
          h('p', { class: 'muted small' }, 'The three add up to everybody' + (now ? '. ' : ', as things are today. '), peopleLink(S.played_only, 'played_only', 'Only in matchups others recorded', null, 'played'), ' people have only been in matchups that others recorded.')),
        panel(heading('Who is active, and who might buy', DEFS.super + ' ' + DEFS.buyers + ' ' + DEFS.paying),
          table(['Group', 'People', 'Active in 30 days'], [
            ['Activated accounts', peopleLink(S.adoption[0].n, 'activated', 'Activated'), peopleLink(S.adoption[0].recent, { who: 'activated', recent: true }, 'Activated, active in 30 days')],
            ['Super users (played in 10+)', peopleLink(S.super.n, 'super', 'Super users', null, 'played'), peopleLink(S.super.recent, { who: 'super', recent: true }, 'Super users active in 30 days', null, 'played')],
            ['Potential buyers', peopleLink(B.total, 'buyers', 'Potential buyers', null, 'limit'), peopleLink(B.recent, 'buyers_recent', 'Potential buyers active in 30 days', null, 'limit')],
            ['Paying customers', peopleLink(S.plans.paid, 'all', 'Paying customers', 'paid'), '']], { num: [1, 2], wrap: [0] }),
          buyersTable(B))),
      buyersPanel(B),
      panel(heading('The last weeks', DEFS.weekly),
        table(['Week of', 'Active', 'Came back', 'Recorded', 'Matchups', 'Sessions', 'New accounts', 'Activated', 'Guests', 'Friendships'], o.weeks.points.slice().reverse().map(function (w) {
          var of = function (n, who, name) { return peopleLink(n, { who: who, from: w.start, to: w.end }, name + ', week of ' + day(w.start)); };
          return [day(w.start) + (w.partial ? ' (so far)' : ''), of(w.active, 'active_in', 'Active'), of(w.returning, 'returning_in', 'Came back'), of(w.recorders, 'recorded_in', 'Recorded'), fmt(w.matchups), fmt(w.sessions), of(w.accounts, 'joined_in', 'New accounts'), of(w.activated, 'activated_in', 'Newly activated'), fmt(w.guests), fmt(w.friends)];
        }), { num: [1, 2, 3, 4, 5, 6, 7, 8, 9] })),
      section('months', 'Adoption by the month people joined', plural(S.months.length, 'month'), [sub3('Accounts by month', DEFS.months),
        table(['Joined', 'Accounts', 'Activated', 'Engaged', 'Super users'], S.months.map(function (m) { var of = function (n, adoption, name) { return peopleLink(n, { who: 'joined_in', from: m.month, to: shiftDay(shiftDay(m.month, 32).slice(0, 8) + '01', -1), adoption: adoption }, name + monthName(m.month)); };
          return [monthName(m.month), of(m.n, null, 'Joined in '), [of(m.activated, 'activated', 'Activated, joined in '), ' (' + pct(m.activated, m.n, 0) + ')'], of(m.engaged, 'engaged', 'Engaged, joined in '), of(m.super, 'super', 'Super users, joined in ')]; }), { num: [1, 2, 3, 4] })]),
      activityPanel(o),
      trouble ? null : health,
      h('footer', { class: 'page' }, 'Not counted anywhere here: ' + plural(S.left_out.accounts, 'account') + (o.scope === 'known' ? ' of yours or for tests' : ' of yours, for tests, or labelled as people you know') + ', and the ' + plural(S.left_out.matchups, 'matchup') + ' they recorded. Deleting an account or a matchup also takes it out of the past.')]);
  }
  function informational(o, inRange) {
    var C = o.current, I = o.lines.sign_ins, i = infoButton(DEFS.sign_ins);
    return h('div', { class: 'muted small info-line' }, 'For information, never part of DAU, WAU or MAU. ',
      C.opened === null ? 'App opens were not measured for this whole period' + (C.events_since ? ' (only since ' + day(C.events_since, true) + ')' : '')
        : ['Opened the app: ', peopleLink(C.opened, inRange('opened_in'), 'Opened the app'), C.events_since ? ' (counted since ' + day(C.events_since, true) + ', only on 2.1.0 or later)' : ''],
      I.people === null ? '. Sign-ins are only known for ranges that end today.' : ['. Signed in: ', peopleLink(I.people, inRange('signed_in_in'), 'Signed in', null, 'signed_in'), ' (their latest sign-in' + (I.since && (!o.range.from || o.range.from < I.since) ? ', known since ' + day(I.since, true) : '') + ').'], ' ', i.button, i.text);
  }
  /** The people nearest a limit, with how far along they are. The full list is one tap away. */
  function buyersPanel(B) {
    if (!B.total) return null;
    var box = h('div', null, h('p', { class: 'spin' }, 'Loading…')), mine = asked;
    api('users', { who: 'buyers', sort: 'limit', scope: state.known ? 'known' : 'organic' }).then(function (u) {
      if (mine !== asked) return;
      box.replaceChildren(table(['Person', 'Use of the free limits', 'Last active', 'Location'], u.rows.slice().sort(function (a, b) { return (b.last_active || '') < (a.last_active || '') ? -1 : 1; }).slice(0, 10).map(function (r) { return [personButton(r.id, r.username), limitText(r, u), r.last_active ? day(r.last_active, r.last_active.slice(0, 4) !== u.today.slice(0, 4)) : '—', place(r)]; }), { wrap: [1] }),
        u.total > 10 ? h('p', { class: 'small' }, peopleLinkText('All ' + fmt(u.total), 'buyers', 'Potential buyers', 'limit')) : '');
    }).catch(function (e) { if (mine === asked && e.message !== 'session ended') box.replaceChildren(emptyNote('Could not load them.')); });
    return panel(heading('Potential buyers, most recently active first', DEFS.buyers), box);
  }
  function monthName(d) { return MONTHS[Number(d.slice(5, 7)) - 1] + ' ' + d.slice(0, 4); }
  function buyersTable(B) {
    return table(['Free accounts near a limit', 'Approaching (8–9)', 'Reached (10+)'], [
      ['Matchups in one sport', peopleLink(B.history_near, 'history_near', 'Approaching the matchup limit', null, 'limit'), peopleLink(B.history_at, 'history_at', 'Reached the matchup limit', null, 'limit')],
      ['Active guests', peopleLink(B.guests_near, 'guests_near', 'Approaching the guest limit', null, 'limit'), peopleLink(B.guests_at, 'guests_at', 'Reached the guest limit', null, 'limit')]], { num: [1, 2], wrap: [0] });
  }

  // ---- Users --------------------------------------------------------------------------------------------------------------------
  function freshUsers() { return { search: '', who: 'all', plan: 'any', sort: 'last_active', desc: true, page: 0, more: state.users.more, from: null, to: null, sport: null, recent: false, place: '', adoption: null, title: '' }; }
  var WHO = [['Everybody', [['all', 'Everybody'], ['new', 'Joined in the last 30 days'], ['active', 'Active in the last 30 days']]],
    ['Adoption', [['activated', 'Activated'], ['engaged', 'Engaged'], ['registered', 'Registered only'], ['super', 'Super users']]],
    ['Potential buyers', [['buyers', 'All potential buyers'], ['buyers_recent', '… active in the last 30 days'], ['history_near', 'Matchups: approaching (8–9)'], ['history_at', 'Matchups: reached (10+)'], ['guests_near', 'Guests: approaching (8–9)'], ['guests_at', 'Guests: reached (10)'], ['offer', 'Saw the offer or was stopped, 30 days'], ['free_recent', 'Free, activated, active in 30 days']]],
    ['People you know', [['labelled', 'Labelled by you, and left out'], ['connected', 'Not labelled, but connected to you']]]];
  var LABELS = [['', 'Customer'], ['friend', 'Friend'], ['family', 'Family'], ['helper', 'Helper'], ['known', 'Known person'], ['test', 'Test account']], LABEL_NAMES = { friend: 'Friend', family: 'Family', helper: 'Helper', known: 'Known', test: 'Test', owner: 'You', 'test account': 'Test' };
  var PLAN_NAMES = { free: 'Free', complimentary: 'Complimentary', paid: 'Paying' };
  /** Every limit this person is near, with the exact count; otherwise the closest they are to each. */
  function limitText(r, o) {
    if (r.plan !== 'free') return h('span', { class: 'muted' }, 'No limits');
    var meter = function (n, of, text) { return h('div', { class: 'meter' + (n >= of ? ' full' : n >= of - 2 ? ' near' : '') }, h('span', { class: 'track', 'aria-hidden': 'true' }, h('span', { class: 'fill', style: 'width:' + Math.min(100, n / of * 100) + '%' })), h('span', null, fmt(n) + ' of ' + of + ' ' + text)); };
    var bars = (r.limit_sports || []).map(function (s) { return meter(s.n, o.window, 'in ' + s.sport); });
    if (!bars.length && r.history_games) bars.push(meter(r.history_games, o.window, 'in ' + r.history_sport));
    if (r.guests) bars.push(meter(r.guests, o.guest_limit, 'guests'));
    return bars.length ? h('div', { class: 'meters' }, bars) : h('span', { class: 'muted' }, '—');
  }
  /** As much of the place as something recorded. Marked when it is a guess from a connection or a phone setting. */
  function place(r) {
    if (r.place) return h('span', null, r.place, r.place_basis === 'store' ? null : h('span', { class: 'muted small', title: r.place_basis === 'device' ? 'The region their phone is set to' : 'From their internet connection when the old app last saw them' }, ' (approx.)'));
    if (r.country) return countryName(r.country);
    return h('span', { class: 'muted', title: r.timezone ? 'Only the time zone of their phone is known, ' + r.timezone.replace(/_/g, ' ') + ', and that is not turned into a place' : null }, 'Unknown');
  }
  /** The location line of a person's window: the place, how it is known, and where the old app saw them if that was another country. */
  function placeText(p) {
    var l = p.location; if (!l) return 'Unknown';
    var how = l.place_basis === 'store' ? 'the country they bought Pro in' : l.place_basis === 'device' ? 'the region their phone is set to; approximate' : 'from their internet connection, seen by the old app; approximate';
    return l.place + ' (' + how + ')' + (l.elsewhere ? '. The old app saw them in ' + l.elsewhere + '.' : '');
  }
  function labelSelect(r, done) {
    if (r.label === 'owner' || r.label === 'test account') return h('span', { class: 'muted' }, r.label === 'owner' ? 'Your own account' : 'Test account (fixed list)');
    return h('select', { class: 'label-pick', 'aria-label': 'What @' + r.username + ' is', onchange: function (e) {
      var el = e.target, was = r.label || '', v = el.value;
      el.disabled = true;
      api('label', { id: r.id, label: v || null }).then(function () { r.label = v || null; el.disabled = false; toast(v ? '@' + r.username + ' is now "' + LABEL_NAMES[v] + '" and left out of the numbers.' : '@' + r.username + ' counts as a customer.'); if (done) done(); })
        .catch(function (x) { el.disabled = false; el.value = was; if (x.message !== 'session ended') toast('Could not save that.'); });
    } }, LABELS.map(function (l) { return h('option', { value: l[0], selected: (r.label || '') === l[0] }, l[1]); }));
  }
  function userColumns(o) {
    var num = function (key, label, extra) { return { key: key, label: label, num: true, more: extra, cell: function (r) { return fmt(r[key]); } }; };
    var limit = { key: 'limit', label: 'Use of the free limits', wrap: true, cell: function (r) { return limitText(r, o); } };
    var near = /^(buyers|history|guests|offer)/.test(state.users.who), sorting = /^(labelled|connected)$/.test(state.users.who);
    return [{ key: 'name', label: 'Person', cell: function (r) { return h('div', { class: 'person-cell' }, personButton(r.id, r.username), r.label && !sorting ? h('span', { class: 'chip' }, LABEL_NAMES[r.label]) : null, r.name && r.name !== r.username ? h('div', { class: 'muted small' }, r.name) : null); } },
      sorting ? { label: 'This is', cell: function (r) { return labelSelect(r); } } : null,
      near ? limit : null,
      { key: 'country', label: 'Location', cell: place },
      { key: 'adoption', label: 'Adoption', cell: function (r) { return h('span', null, ADOPTION[r.adoption][0], r.super_user ? h('span', { class: 'chip' }, 'Super') : null); } },
      { key: 'last_active', label: 'Last active', cell: function (r) { return r.last_active ? day(r.last_active, r.last_active.slice(0, 4) !== o.today.slice(0, 4)) : '—'; } },
      num('recorded', 'Recorded'), num('played', 'Played in'), num('recorded_30', 'Recorded, 30 days'), num('recorded_7', 'Recorded, 7 days', true),
      { label: 'Plan', cell: function (r) { return PLAN_NAMES[r.plan]; } },
      near ? null : limit,
      { key: 'joined', label: 'Joined', more: true, cell: function (r) { return day(r.joined_at, true); } },
      { key: 'opened', label: 'Opened app', more: true, cell: function (r) { return r.opened_day ? day(r.opened_day) : '—'; } }, { key: 'signed_in', label: 'Signed in', more: true, cell: function (r) { return r.signed_in ? day(r.signed_in) : '—'; } },
      num('active_days', 'Active days', true), num('friends', 'Friends', true), num('guests', 'Guests', true),
      { key: 'sports', label: 'Sports recorded', more: true, wrap: true, cell: function (r) { return r.sport_names || '—'; } }
    ].filter(function (c) { return c && (!c.more || state.users.more); });
  }
  function renderUsers() {
    if (!state.users.who) state.users = freshUsers(); // the page was loaded on this tab
    var U = state.users, list = h('div', { id: 'users-list' }), timer = null;
    refreshBtn.disabled = false;
    var again = function () { U.page = 0; loadUsers(list); }, named = WHO.some(function (g) { return g[1].some(function (w) { return w[0] === U.who; }); });
    var narrowed = !named || U.recent || U.adoption, all = function () { state.users = freshUsers(); renderUsers(); };
    var search = h('input', { type: 'search', value: U.search, placeholder: 'Name, username, email or place', autocomplete: 'off', spellcheck: 'false', oninput: function (e) { U.search = e.target.value; clearTimeout(timer); timer = setTimeout(again, 300); } });
    build(clear(content), null, [
      h('div', { class: 'filters' }, h('label', { class: 'f' }, 'Search', search), select('Who', named ? WHO : [[U.who, U.title || 'Chosen people']].concat(WHO), U.who, function (v) { Object.assign(U, { who: v, from: null, to: null, sport: null, recent: false, adoption: null, title: '' }); renderUsers(); }),
        h('span', { id: 'place-filter' }),
        select('Plan', [['any', 'Any plan'], ['free', 'Free'], ['complimentary', 'Complimentary'], ['paid', 'Paying']], U.plan, function (v) { U.plan = v; again(); }),
        h('label', { class: 'check small' }, h('input', { type: 'checkbox', checked: U.more, onchange: function (e) { U.more = e.target.checked; loadUsers(list); } }), 'All columns')),
      narrowed ? h('div', { class: 'note plain' }, 'Showing: ' + (U.title || 'chosen people') + '. ', h('button', { class: 'linkish', type: 'button', onclick: all }, 'Show everybody')) : null,
      U.who === 'connected' ? h('p', { class: 'muted small' }, 'Friends of your own accounts, and people who said they heard of MixMatch from you. That is only a sign that you may know them: nobody is labelled until you say so here. ' + DEFS.label) : null,
      list]);
    return loadUsers(list);
  }
  function loadUsers(list) {
    var U = state.users, mine = ++asked;
    if (!list.firstChild) list.replaceChildren(h('p', { class: 'spin' }, 'Loading…'));
    list.setAttribute('aria-busy', 'true');
    return api('users', { search: U.search, who: U.who, plan: U.plan, sort: U.sort, desc: U.desc, page: U.page, from: U.from, to: U.to, sport: U.sport, recent: U.recent, adoption: U.adoption, place: U.place, scope: state.known ? 'known' : 'organic' }).then(function (o) {
      if (mine !== asked) return;
      list.removeAttribute('aria-busy');
      var slot = document.getElementById('place-filter'), places = (o.places || []).slice(0, 200);
      if (U.place && !places.some(function (x) { return x.place === U.place; })) places.unshift({ place: U.place, n: 0 });
      if (slot) slot.replaceChildren(select('Location', [['', 'Anywhere']].concat(places.map(function (x) { return [x.place, x.place + ' (' + fmt(x.n) + ')']; })), U.place, function (v) { U.place = v; U.page = 0; loadUsers(list); }));
      var first = o.offset + 1, last = o.offset + o.rows.length, help = infoButton(DEFS.adoption + ' ' + DEFS.buyers + ' ' + DEFS.plans + ' Recorded: matchups the person entered. Played in: every matchup they were in, whoever entered it. Last active: the last day with a product action. Location: ' + DEFS.location + ' ' + DEFS.sign_ins);
      var turn = function (by) { return function () { U.page += by; loadUsers(list).then(function () { content.scrollIntoView({ block: 'start' }); }); }; };
      build(clear(list), null, [
        h('div', { class: 'cmp' }, h('span', null, o.total ? fmt(first) + '–' + fmt(last) + ' of ' + plural(o.total, 'person', 'people') : 'Nobody matches this.'), help.button, help.text),
        o.rows.length ? h('div', { class: 'panel people' }, sortable(userColumns(o), o.rows, U.sort, U.desc, function (key) { U.desc = U.sort === key ? !U.desc : key !== 'name'; U.sort = key; U.page = 0; loadUsers(list); })) : null,
        o.total > o.rows.length ? h('div', { class: 'actions pages' }, h('button', { class: 'btn small', type: 'button', disabled: o.offset === 0, onclick: turn(-1) }, 'Previous'), h('button', { class: 'btn small', type: 'button', disabled: last >= o.total, onclick: turn(1) }, 'Next')) : null]);
    }).catch(function (e) {
      if (mine !== asked || e.message === 'session ended') return;
      list.removeAttribute('aria-busy');
      list.replaceChildren(h('div', { class: 'note' }, 'Could not load the people: ' + (e.message || 'unknown error') + '. '), h('button', { class: 'btn', type: 'button', onclick: function () { loadUsers(list); } }, 'Try again'));
    });
  }

  // ---- Sports -------------------------------------------------------------------------------------------------------------------
  var USE = { people: 'People who recorded', sessions: 'Sessions', matchups: 'Matchups' };
  var PLAYERS = [['players', 'All players'], ['registered', 'Registered'], ['guests', 'Guests'], ['recorded', 'Recorded it']];
  /** Two running totals for the same chosen sports: matchups, and the people in them. */
  function sportGrowth(o) {
    var L = o.lines, S = L.sports, box = h('div'), rest = false;
    if (!S.length) return panel(heading('Growth by sport'), emptyNote('No matchup yet.'));
    if (!state.sports) state.sports = S.slice(0, 4).map(function (s) { return s.key; });
    var item = function (metric) { return function (s) { var v = s.totals[metric], i = S.indexOf(s); return { key: s.key, label: s.name, look: lineLook(i), values: v, now: last(v), added: s.before ? last(v) - s.before[metric] : null }; }; };
    var draw = function () {
      var chosen = function (s) { return state.sports.indexOf(s.key) >= 0; }, on = S.filter(chosen), shown = S.filter(function (s, i) { return rest || i < 8 || chosen(s); });
      var change = function (v) { state.sports = v; draw(); }, unit = PLAYERS.filter(function (p) { return p[0] === state.players; })[0];
      box.replaceChildren(
        h('div', { class: 'pickrow' }, h('span', { class: 'muted small' }, 'Sports'), linePicker(shown.map(item(state.players)), state.sports, change)),
        h('div', { class: 'actions small' }, S.length > 8 ? h('button', { class: 'btn small', type: 'button', onclick: function () { rest = !rest; draw(); } }, rest ? 'Fewer sports' : 'All ' + S.length + ' sports') : null,
          h('button', { class: 'btn small', type: 'button', onclick: function () { change(S.map(function (s) { return s.key; })); } }, 'Choose all'), h('button', { class: 'btn small', type: 'button', onclick: function () { change([]); } }, 'Clear')),
        h('h4', null, 'Matchups by sport, running total'),
        on.length > 1 || !on.length ? null : h('p', { class: 'muted small' }, on[0].name + ': ' + fmt(item('matchups')(on[0]).now) + ' matchups'),
        lineChart({ starts: L.starts, stops: L.stops, bucket: L.bucket, series: on.map(item('matchups')), sports: on.map(function (s) { return s.key; }), foot: 'All matchups recorded up to each point.' }),
        h('div', { class: 'h3row split' }, h('h4', null, 'Players by sport, running total'), h('div', { class: 'seg', role: 'group', 'aria-label': 'Which players' }, PLAYERS.map(function (p) { return h('button', { type: 'button', 'data-players': p[0], 'aria-pressed': String(p[0] === state.players), onclick: function () { state.players = p[0]; draw(); } }, p[1]); }))),
        lineChart({ starts: L.starts, stops: L.stops, bucket: L.bucket, series: on.map(item(state.players)), sports: on.map(function (s) { return s.key; }), foot: { players: 'Different people who were ever in a completed matchup, with or without an account.', registered: 'Players who had an account at each point, whoever recorded the matchup.', guests: 'Players without an account at each point.', recorded: 'Accounts that entered a matchup of the sport themselves.' }[state.players] }),
        on.length ? h('div', null, h('p', { class: 'muted small' }, 'Numbers beside the sports: ' + unit[1].toLowerCase() + (L.sports[0].before ? '; + is what the range added.' : '.')),
          table(['Sport', 'Matchups', 'All players', 'Registered', 'Guests', 'Recorded it'], on.map(function (s) {
            var n = function (m) { return last(s.totals[m]); }, to = o.range.to;
            return [h('span', { class: 'nowrap' }, swatch(lineLook(S.indexOf(s))), ' ' + s.name), fmt(n('matchups')), fmt(n('players')), peopleLink(n('registered'), { who: 'sport_played', sport: s.key, to: to }, 'Played ' + s.name, null, 'played'),
              n('guests') ? countLink(n('guests'), function () { openGuests(s.key, s.name, to); }, 'Guests who played ' + s.name) : '0', peopleLink(n('recorded'), { who: 'sport_recorded', sport: s.key, to: to }, 'Recorded ' + s.name, null, 'recorded')];
          }), { num: [1, 2, 3, 4, 5] })) : '');
      [].slice.call(box.childNodes).forEach(function (c) { if (c.nodeType === 3 && c.data === 'null') c.remove(); });
    };
    draw();
    return panel(heading('Growth by sport', DEFS.sport_growth), box);
  }
  function openGuests(sport, name, to) {
    dialog('Guests who played ' + name, api('sport_guests', { sport: sport, to: to, scope: state.known ? 'known' : 'organic' }).then(function (g) {
      return [h('p', { class: 'muted small' }, plural(g.total, 'guest') + ' without an account, up to ' + day(to, true) + '. A guest who claimed an account is under Registered.' + (g.total > g.rows.length ? ' The first ' + fmt(g.rows.length) + ' are shown.' : '')),
        table(['Guest', 'Added by', 'Matchups', 'First'], g.rows.map(function (r) { return [r.name, personButton(r.owner, r.username), fmt(r.matchups), day(r.first_day, true)]; }), { num: [2], wrap: [0] })];
    }));
  }
  function renderSports(o) {
    var live = o.sports.filter(function (s) { return s.matchups_total || s.players_total || s.guests_total; }), wished = o.sports.filter(function (s) { return s.interested; }).sort(function (a, b) { return b.interested - a.interested; });
    if (!live.some(function (s) { return s.key === state.sport; })) state.sport = live.length ? live[0].key : null;
    var all = o.range.key === 'all', tableBox = h('div'), chartBox = h('div'), idle = all ? [] : live.filter(function (s) { return !s.people && !s.matchups && !s.prev.matchups; }), showIdle = false;
    var chart = function () {
      var s = live.filter(function (x) { return x.key === state.sport; })[0];
      if (!s) { chartBox.replaceChildren(emptyNote('No matchup yet.')); return; }
      chartBox.replaceChildren(h('div', { class: 'pick' }, select('Sport', live.map(function (x) { return [x.key, x.name]; }), state.sport, function (v) { state.sport = v; chart(); }), select('Show', Object.keys(USE).map(function (k) { return [k, USE[k]]; }), state.sportMetric, function (v) { state.sportMetric = v; chart(); })),
        trendChart({ span: spanOf(o.points, o.range.bucket, o.range.to), sports: [s.key], labels: o.points.map(function (p) { return seriesLabel(p, o.range.bucket); }), partial: partialIndex(o.points), series: [{ label: s.name + ', ' + USE[state.sportMetric].toLowerCase() + ' each ' + o.range.bucket, values: o.points.map(function (p) { return p.by[s.key] ? p.by[s.key][state.sportMetric] : 0; }) }] }));
    };
    var draw = function () {
      var k = state.sportSort, get = function (s) { return k === 'change' ? s.people - (s.prev ? s.prev.people : 0) : k === 'last_day' ? (s.last_day || '') : s[k]; };
      var link = function (n, who, s, text) { return peopleLink(n, { who: who, sport: s.key, from: who === 'sport_recorded' || who === 'sport_first' ? o.range.from : null, to: o.range.to }, text + ' ' + s.name, null, 'recorded'); };
      var rows = live.filter(function (s) { return showIdle || idle.indexOf(s) < 0; }).sort(function (a, b) { var x = get(a), y = get(b); return x < y ? 1 : x > y ? -1 : b.people_total - a.people_total; });
      tableBox.replaceChildren(sortable([
        { label: 'Sport', cell: function (s) { return h('span', null, h('button', { class: 'linkish who', type: 'button', onclick: function () { state.sport = s.key; chart(); chartBox.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }, s.name), s.custom ? h('span', { class: 'chip' }, 'Custom') : null); } },
        { key: 'people', label: 'Recorded by', num: true, cell: function (s) { return link(s.people, 'sport_recorded', s, 'Recorded'); } }, all ? null : { key: 'change', label: 'vs before', num: true, cell: function (s) { var d = s.people - s.prev.people; return h('span', { class: 'delta ' + (d > 0 ? 'up' : d < 0 ? 'down' : 'flat') }, (d > 0 ? '+' : d < 0 ? '−' : '') + fmt(Math.abs(d))); } },
        all ? null : { key: 'new_people', label: 'First time', num: true, cell: function (s) { return link(s.new_people, 'sport_first', s, 'First time recording'); } },
        { key: 'sessions', label: 'Sessions', num: true, cell: function (s) { return fmt(s.sessions); } }, { key: 'matchups', label: 'Matchups', num: true, cell: function (s) { return fmt(s.matchups); } },
        all ? null : { key: 'people_total', label: 'Recorded by, ever', num: true, cell: function (s) { return peopleLink(s.people_total, { who: 'sport_recorded', sport: s.key, to: o.range.to }, 'Recorded ' + s.name, null, 'recorded'); } }, all ? null : { key: 'matchups_total', label: 'Matchups ever', num: true, cell: function (s) { return fmt(s.matchups_total); } },
        { key: 'players_total', label: 'Registered players', num: true, cell: function (s) { return link(s.players_total, 'sport_played', s, 'Played'); } }, { key: 'guests_total', label: 'Guest players', num: true, cell: function (s) { return s.guests_total ? countLink(s.guests_total, function () { openGuests(s.key, s.name, o.range.to); }, 'Guests who played ' + s.name) : '0'; } }, { key: 'last_day', label: 'Last recorded', cell: function (s) { return day(s.last_day, true); } }].filter(Boolean), rows, k, true, function (key) { state.sportSort = key; draw(); }),
        idle.length ? h('button', { class: 'btn small', type: 'button', onclick: function () { showIdle = !showIdle; draw(); } }, showIdle ? 'Only sports in use' : 'Show ' + fmt(idle.length) + ' more, not recorded in this period or the one before') : '');
    };
    chart(); draw();
    var custom = o.custom.filter(function (c) { return c.matchups; });
    build(clear(content), null, [
      campaignPanel(o.lines.starts[0], o.lines.stops[o.lines.stops.length - 1], function () { renderSports(o); }),
      sportGrowth(o),
      panel(heading(all ? 'Every sport, since the beginning' : 'Sports in these ' + o.range.days + ' days', DEFS.sport_people + ' ' + DEFS.sessions), live.length ? tableBox : emptyNote('No matchup yet.')),
      panel(heading('One sport, each ' + o.range.bucket), chartBox),
      section('interest', 'What people said they play, and what they played', fmt(o.answered) + ' people answered', [sub3('Interest and use', DEFS.interests),
        table(['Sport', 'Said they play it', 'Of them, played it here'], wished.map(function (s) { return [s.name, peopleLink(s.interested, { who: 'sport_said', sport: s.key }, 'Said they play ' + s.name), [peopleLink(s.interested_did, { who: 'sport_said_played', sport: s.key, to: o.range.to }, 'Said they play ' + s.name + ' and did'), ' (' + pct(s.interested_did, s.interested, 0) + ')']]; }), { num: [1, 2] })]),
      section('custom', 'Custom sports', plural(o.custom.length, 'sport') + ' made · ' + fmt(custom.length) + ' used', [
        custom.length ? table(['Name', 'Made by', 'Matchups', 'Recorded by', 'Played by'], custom.map(function (c) { return [h('span', null, c.name, c.counted_as ? h('div', { class: 'muted small' }, 'counted as ' + c.counted_as) : null), c.owner ? personButton(c.owner, c.username) : '—', fmt(c.matchups), fmt(c.people), fmt(c.players)]; }), { num: [2, 3, 4], wrap: [0] }) : emptyNote('None has a matchup yet.'),
        o.custom.length > custom.length ? h('p', { class: 'muted small' }, 'Made and never used: ' + o.custom.filter(function (c) { return !c.matchups; }).map(function (c) { return c.name; }).join(', ') + '.') : null])]);
  }

  // ---- Revenue ------------------------------------------------------------------------------------------------------------------
  var STORES = { APP_STORE: 'App Store', PLAY_STORE: 'Google Play', STRIPE: 'Web', RC_BILLING: 'Web' };
  function renderRevenue(o) {
    var M = o.money, all = o.range.key === 'all', B = M.buyers;
    build(clear(content), null, [
      h('div', { class: 'cards' },
        kpi('Verified revenue, in all', usd(M.net_usd_total), null, 'since ' + day(M.since, true) + ', refunds taken off', DEFS.revenue),
        all ? null : kpi('In these ' + o.range.days + ' days', usd(M.net_usd), null, plural(M.charges, 'charge')),
        kpi('Paying customers', peopleLink(M.plans.paid.n, 'all', 'Paying customers', 'paid'), null, plural(M.buyers_total, 'person', 'people') + ' ever charged', DEFS.paying),
        kpi('Potential buyers', peopleLink(B.total, 'buyers', 'Potential buyers', null, 'limit'), null, fmt(B.recent) + ' active in the last 30 days', DEFS.buyers)),
      h('p', { class: 'muted small' }, 'Before that, the old app made ' + plural(M.earlier.charges, 'sale') + ' (' + usd(M.earlier.usd) + ', ' + M.earlier.months + ') that RevenueCat still shows. They are not in these numbers.'),
      h('div', { class: 'two' },
        panel(heading('Who has what', DEFS.plans), table(['Plan', 'People', 'Activated', 'Active in 30 days'], ['free', 'complimentary', 'paid'].map(function (k) { var p = M.plans[k]; return [PLAN_NAMES[k], peopleLink(p.n, 'all', PLAN_NAMES[k], k), peopleLink(p.activated, 'activated', PLAN_NAMES[k] + ', activated', k), peopleLink(p.recent, { who: 'all', recent: true }, PLAN_NAMES[k] + ', active in 30 days', k)]; }), { num: [1, 2, 3] })),
        panel(heading('Who might buy', DEFS.buyers), buyersTable(B), table(['Also worth a look', 'People'], [
          ['Potential buyers active in the last 30 days', peopleLink(B.recent, 'buyers_recent', 'Potential buyers active in 30 days', null, 'limit')],
          ['Saw the Pro offer or was stopped at 10 guests, last 30 days' + (o.pro.events_since ? ' (counted since ' + day(o.pro.events_since) + ')' : ''), peopleLink(B.offer_30, 'offer', 'Saw the offer')],
          ['Free, activated and active in the last 30 days', peopleLink(M.free_activated_recent, 'free_recent', 'Free, activated and active', null, 'limit')]], { num: [1], wrap: [0] }))),
      buyersPanel(B),
      panel(heading('Transactions'), M.transactions.length ? table(['When', 'Who', 'Amount', 'Store'], M.transactions.map(function (x) {
        return [when(x.at), x.mine ? 'Left-out account (yours, test or someone you know), not counted' : x.who ? personButton(x.who, x.username) : 'Unknown account', (x.kind === 'refund' ? 'Refund ' : '') + (x.usd === null ? '—' : usd(x.usd)), STORES[x.store] || 'Not named'];
      }), { num: [2], wrap: [1] }) : emptyNote('No production purchase yet.')),
      proSection(o, o.pro, null, o.purchases)]);
  }

  // ---- activity and one person ------------------------------------------------------------------------------------------------
  function ago(iso) {
    var m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : m < 10080 ? plural(Math.round(m / 1440), 'day') + ' ago' : when(iso);
  }
  function personButton(id, username) { return h('button', { class: 'linkish who', type: 'button', onclick: function () { openPerson(id, username); } }, '@' + username); }
  function feedText(i, linked) {
    var who = linked === i.who ? h('b', null, '@' + i.username) : personButton(i.who, i.username);
    var other = i.other ? (linked === i.other ? h('b', null, '@' + i.other_username) : personButton(i.other, i.other_username)) : 'someone';
    if (i.kind === 'joined') return [who, ' made an account'];
    if (i.kind === 'guests') return [who, ' added ' + plural(i.n, 'guest')];
    if (i.kind === 'sport') return [who, ' made the custom sport ' + i.sport];
    if (i.kind === 'league' || i.kind === 'mix') return [who, ' started the ' + (i.kind === 'mix' ? 'group ' : 'league ') + i.sport];
    if (i.kind === 'recorded') return [who, ' recorded ' + i.sport + (i.players > 1 ? ', ' + plural(i.players, 'player') : '')];
    if (i.kind === 'friends') return [who, ' and ', other, ' became friends'];
    if (i.kind === 'claimed') return [who, ' claimed the games ', other, ' had recorded with them'];
    if (i.kind === 'bought') return [who, ' bought Pro'];
    return [who, ' was refunded'];
  }
  function feedRow(i, linked) { return h('li', null, h('span', null, feedText(i, linked)), h('time', { class: 'muted small', datetime: i.at, title: when(i.at) }, ago(i.at))); }
  function feedList(feed, id) {
    if (!feed.items.length) return emptyNote('Nothing yet.');
    var list = h('ul', { class: 'feed' }, feed.items.map(function (i) { return feedRow(i, id); }));
    var next = feed.next;
    var more = h('button', { class: 'btn small', type: 'button', hidden: !next, onclick: function () {
      more.disabled = true;
      api('feed', { before: next, id: id, scope: state.known ? 'known' : 'organic' }).then(function (f) {
        f.items.forEach(function (i) { list.append(feedRow(i, id)); });
        next = f.next; more.hidden = !next; more.disabled = false;
      }).catch(function (e) { more.disabled = false; if (e.message !== 'session ended') toast('Could not load more.'); });
    } }, 'Show more');
    return h('div', null, list, more);
  }

  function didText(list) {
    var games = list.filter(function (d) { return d.kind === 'recorded'; }), say = { joined: function () { return 'made an account'; }, guests: function (d) { return 'added ' + plural(d.n, 'guest'); }, friends: function (d) { return 'made ' + plural(d.n, 'friend'); }, claimed: function () { return 'claimed earlier games'; },
      sport: function (d) { return 'made the custom sport ' + d.detail; }, league: function (d) { return 'started the league ' + d.detail; }, mix: function (d) { return 'started the group ' + d.detail; }, bought: function () { return 'bought Pro'; }, refunded: function () { return 'was refunded'; } };
    var parts = list.filter(function (d) { return d.kind !== 'recorded'; }).map(function (d) { return say[d.kind] ? say[d.kind](d) : d.kind; });
    if (games.length) parts.unshift('recorded ' + games.map(function (d) { return fmt(d.n) + ' ' + d.detail; }).join(', '));
    return parts.join(' · ');
  }
  function peopleRow(p) {
    var box = h('div', { hidden: true }), b = h('button', { class: 'linkish small', type: 'button', 'aria-expanded': 'false', onclick: function () {
      box.hidden = !box.hidden; b.setAttribute('aria-expanded', String(!box.hidden)); b.textContent = box.hidden ? 'Show each' : 'Hide';
      if (box.firstChild) return;
      box.append(h('p', { class: 'spin' }, 'Loading…'));
      api('feed', { before: new Date(new Date(p.at).getTime() + 1000).toISOString(), id: p.id, scope: state.known ? 'known' : 'organic' }).then(function (f) { box.replaceChildren(feedList(f, p.id)); }).catch(function (e) { if (e.message !== 'session ended') box.replaceChildren(emptyNote('Could not load it.')); });
    } }, 'Show each');
    return h('li', { class: 'by-person' }, h('div', { class: 'row' }, h('span', null, personButton(p.id, p.username), p.name && p.name !== p.username ? ' ' + p.name : '', p.label ? h('span', { class: 'chip' }, LABEL_NAMES[p.label]) : null, h('span', { class: 'small' }, ' · ', place(p))), h('time', { class: 'muted small', datetime: p.at, title: when(p.at) }, ago(p.at))), h('div', null, didText(p.did), ' ', b), box);
  }
  function activityPanel(o) {
    var box = h('div'), P = o.people, rows = P.people.slice(), page = 0;
    var byPerson = function () {
      if (!rows.length) return emptyNote('Nobody did anything in this period.');
      var list = h('ul', { class: 'feed' }, rows.map(peopleRow)), more = h('button', { class: 'btn small', type: 'button', hidden: rows.length >= P.total, onclick: function () {
        more.disabled = true;
        api('feed_people', asking({ page: page + 1 })).then(function (f) { page++; rows = rows.concat(f.people); f.people.forEach(function (p) { list.append(peopleRow(p)); }); more.hidden = rows.length >= f.total || !f.people.length; more.disabled = false; }).catch(function (e) { more.disabled = false; if (e.message !== 'session ended') toast('Could not load more.'); });
      } }, 'Show more');
      return h('div', null, h('p', { class: 'muted small' }, plural(P.total, 'person', 'people') + ' in this period, most recent first. Each line adds up what they did in it.'), list, more);
    };
    var seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'How to show the activity' }), draw = function () {
      seg.replaceChildren.apply(seg, [['people', 'By person'], ['time', 'In order']].map(function (v) { return h('button', { type: 'button', 'data-feed': v[0], 'aria-pressed': String(state.feed === v[0]), onclick: function () { state.feed = v[0]; draw(); } }, v[1]); }));
      box.replaceChildren(state.feed === 'people' ? byPerson() : feedList(o.feed));
    };
    draw();
    return panel(h('div', { class: 'h3row split' }, h('h3', null, 'Recent activity'), seg), h('p', { class: 'muted small' }, DEFS.feed), box);
  }

  var REGION = null;
  try { REGION = new Intl.DisplayNames(['en'], { type: 'region' }); } catch (e) { /* the code is shown instead */ }
  function countryName(code) { try { return (REGION && REGION.of(code)) || code; } catch (e) { return code; } }
  var AVATARS = API.replace('/functions/v1/owner-analytics', '/storage/v1/object/public/avatars/');
  var OFFERS = { paywall_shown: 'Saw the Pro offer', guest_limit_hit: 'Stopped at the guest limit', purchase: 'Purchase attempt', restore: 'Restore attempt' };
  var SURFACES = { guest_limit: 'at the guest limit', guest_slots: 'from the guest list', history: 'in the history', profile: 'on the profile',
    started: ': started', cancelled: ': cancelled', failed: ': failed', unconfirmed: ': not confirmed at once', restored: ': Pro back', none: ': nothing found' };
  function dialog(title, answer) {
    var old = document.getElementById('person');
    if (old) old.remove();
    var body = h('div', null, h('p', { class: 'spin' }, 'Loading…'));
    var box = h('dialog', { id: 'person', class: 'person', 'aria-label': title },
      h('div', { class: 'top' }, h('h2', null, title), h('button', { class: 'btn small', type: 'button', onclick: function () { box.close(); } }, 'Close')), body);
    box.addEventListener('close', function () { box.remove(); });
    box.addEventListener('click', function (e) { if (e.target === box) box.close(); });
    document.body.append(box);
    box.showModal();
    answer.then(function (kids) { build(clear(body), null, kids); })
      .catch(function (e) { if (e.message === 'session ended') { box.close(); return; } body.replaceChildren(h('p', { class: 'note' }, e.message || 'Could not load this.')); });
  }
  function openPerson(id, username) { dialog('@' + username, api('person', { id: id }).then(personBody)); }
  function personBody(p) {
    var ask = function (v) { return v || h('span', { class: 'muted' }, 'Not given'); };
    var picture = p.avatar_path && !/^https?:/.test(p.avatar_path) ? h('img', { class: 'avatar', src: AVATARS + p.avatar_path.replace(/^\/?(avatars\/)?/, '').split('/').map(encodeURIComponent).join('/'), alt: '', width: 56, height: 56, onerror: function (e) { e.target.remove(); } }) : null;
    var list = function (names) { return names.length ? names.join(', ') : null; };
    var rows = function (r) { return table(['', ''], r.filter(Boolean), { wrap: [1] }); };
    return [
      h('div', { class: 'id' }, picture, h('div', null, h('b', null, p.name || p.username), h('div', { class: 'muted small' }, p.email + (p.verified ? '' : ' (not verified)')),
        h('div', null, h('span', { class: 'chip' }, ADOPTION[p.adoption][0]), p.super_user ? h('span', { class: 'chip' }, 'Super user') : null, h('span', { class: 'chip' }, PLAN_NAMES[p.plan])))),
      h('div', { class: 'label-row' }, h('span', { class: 'muted small' }, 'This is'), labelSelect(p), p.label && p.label !== 'owner' ? h('span', { class: 'muted small' }, 'Left out of the numbers') : null),
      h('h3', null, 'What they did'),
      rows([['Joined', day(p.joined_at, true) + (p.old_app ? ' (old app)' : '')], ['Last active', p.last_active ? day(p.last_active, true) : 'Never did anything'],
        ['Matchups recorded', fmt(p.recorded) + (p.recorded ? ' (' + fmt(p.recorded_30) + ' in 30 days, ' + fmt(p.recorded_7) + ' in 7)' : '')], p.recorded ? ['… of those', fmt(p.recorded_playing) + ' they played in, ' + fmt(p.recorded - p.recorded_playing) + ' entered for others'] : null,
        ['Matchups played in', fmt(p.played) + (p.played ? ': ' + fmt(p.recorded_playing) + ' recorded by them, ' + fmt(p.played - p.recorded_playing) + ' by others' : '')],
        p.recorded_by.length ? ['Recorded by others', h('span', null, p.recorded_by.map(function (r, i) { return [i ? ', ' : '', r.id ? personButton(r.id, r.username) : 'a deleted account', ' ' + fmt(r.n)]; }))] : null,
        ['Active days', fmt(p.active_days)], ['Friends', fmt(p.friends)], ['Guests', fmt(p.guests)],
        ['Custom sports', list(p.custom_sports) || 'None'], ['Leagues and groups', list(p.groups.map(function (g) { return g.name + (g.mine ? ' (made it)' : ''); })) || 'None'],
        ['Last opened the app', p.opened_day ? day(p.opened_day, true) : 'Not seen' + (p.events_since ? ' since ' + day(p.events_since, true) + ' (needs a current app)' : '')], ['Last signed in', p.signed_in ? day(p.signed_in, true) : 'Not since the move of Dec 9, 2026']]),
      p.by_sport.length ? table(['Sport', 'Recorded', 'Played in', 'Days', 'Last played'], p.by_sport.map(function (s) { return [s.name, fmt(s.recorded), fmt(s.played), fmt(s.sessions), day(s.last_day, true)]; }), { num: [1, 2, 3] }) : null,
      p.months.some(function (m) { return m.days; }) ? trendChart({ title: 'By month', labels: p.months.map(function (m) { return monthName(m.month); }), partial: p.months.length - 1, series: [{ label: 'Matchups recorded', values: p.months.map(function (m) { return m.recorded; }) }, { label: 'Active days', values: p.months.map(function (m) { return m.days; }) }] }) : null,
      p.recent.length ? [h('h3', null, 'Latest matchups'), table(['Played', 'Sport', 'Players', 'Recorded by', 'Were they in it?'], p.recent.map(function (m) { return [day(m.played_day, true), m.sport, fmt(m.players), m.own ? 'Themselves' : m.by_id ? personButton(m.by_id, m.by_name) : 'A deleted account', m.played ? 'Yes' : 'No, entered for others']; }), { num: [2] })] : null,
      h('h3', null, 'What they told us'),
      rows([['Sports they said they play', ask(list(p.interests))], ['Age', ask(p.age)], ['Gender', ask(p.gender)], ['Location', placeText(p)], ['Time zone', p.timezone ? p.timezone.replace(/_/g, ' ') + ' (of their phone, not proof of where they live)' : 'Unknown'], ['Heard about it from', ask(p.source)]]),
      h('h3', null, 'Plan and limits'),
      rows([['Plan', PLAN_NAMES[p.plan] + (p.plan === 'complimentary' && p.grants.length ? ' (' + (p.grants.some(function (g) { return g.from_old_app; }) ? 'carried over from the old app' : 'a gift') + (p.grants[0].ends ? ', until ' + day(p.grants[0].ends, true) : '') + ')' : '')],
        ['Use of the free limits', limitText(p, p)],
        ['Purchases', p.purchases.length ? h('div', null, p.purchases.map(function (x) { return h('div', null, (x.kind === 'refund' ? 'Refund ' : '') + (x.usd === null ? 'amount unknown' : usd(x.usd)) + ', ' + day(x.at, true) + ', ' + (STORES[x.store] || 'store not named')); })) : 'None'],
        ['Pro offer', p.offers.length ? h('div', null, p.offers.map(function (e) { return h('div', null, day(e.day) + ': ' + (OFFERS[e.name] || e.name) + (SURFACES[e.surface] ? ' ' + SURFACES[e.surface] : '').replace(' :', ':') + (e.n > 1 ? ', ' + fmt(e.n) + ' times' : '')); })) : 'Nothing seen' + (p.events_since ? ' since ' + day(p.events_since, true) : '')]])];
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

  // ---- the audience ----------------------------------------------------------------------------------------------------------
  function audienceSection(A) {
    if (!A) return null;
    var known = A.accounts - A.country_unknown;
    var counts = function (list, unknown, unknownLabel) {
      return table(['', 'People'], list.map(function (x) { return [x.label, x.n === null ? 'fewer than 5' : fmt(x.n)]; }).concat([[unknownLabel, fmt(unknown)]]), { num: [1] });
    };
    return section('audience', 'Who they are', 'Country known for ' + fmt(known) + ' of ' + fmt(A.accounts), [
      sub3('Country (approximate)', DEFS.country),
      table(['Country', 'People', 'From a purchase', 'From phone settings', 'From the old app'], A.countries.map(function (c) { return [countryName(c.code), fmt(c.n), fmt(c.store), fmt(c.device), fmt(c.n - c.store - c.device)]; }).concat([['Unknown', fmt(A.country_unknown), '', '', '']]), { num: [1, 2, 3, 4] }),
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

  function minutesText(m) {
    m = Number(m);
    if (m < 1) return 'under a minute';
    if (m < 90) return plural(m, 'minute');
    if (m < 2880) return plural(Math.round(m / 60), 'hour');
    return plural(Math.round(m / 1440), 'day');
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
      sub3('Sign-up and the first week', DEFS.activation + ' ' + DEFS.verified),
      h('div', { class: 'two' }, funnel, cohort),
      firstGame(F),
      a.immature ? note(fmt(a.immature) + ' of the ' + fmt(a.accounts) + ' new accounts are under 7 days old; their first week is not finished, so the fractions leave them out.', true) : null,
    ]);
  }

  function messagesSection(messages) {
    if (!messages || !messages.length) return null;
    return section('messages', 'What came of the emails', plural(messages.reduce(function (n, m) { return n + m.sent; }, 0), 'email') + ' sent', [
      table(['Email', 'Sent', 'Recorded within 7 days', 'Within 30 days', 'Unsubscribed'], messages.map(function (m) {
        var name = { first_matchup: 'First matchup recap', inactivity: 'Reminder' + ({ result: ': results', poker: ': poker', discovery: ': other sports' }[m.variant] || ''), first_game: 'First game' }[m.kind] || m.kind;
        return [name, fmt(m.sent), fmt(m.recorded_7d), fmt(m.recorded_30d), fmt(m.unsubscribed)];
      }), { num: [1, 2, 3, 4], wrap: [0] }),
      h('p', { class: 'muted small' }, 'Everyone since each was switched on, not only this range. A matchup recorded afterwards is what counts; opens are not tracked.')]);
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
    return section('pro', 'The Pro offer, charges and refunds in detail', summary, [
      h('div', { class: 'tiles' },
        evTile({ label: 'Saw the Pro offer', value: PR.saw_offer, cur: PR.saw_offer, prev: PRp && PRp.saw_offer, sub: 'accounts', help: DEFS.offer }, ev),
        evTile({ label: 'Started a purchase', value: PR.started, cur: PR.started, prev: PRp && PRp.started, help: DEFS.offer }, ev),
        evTile({ label: 'Cancelled in the store', value: PR.cancelled, cur: PR.cancelled, prev: PRp && PRp.cancelled, help: DEFS.offer }, ev),
        evTile({ label: 'Store error', value: PR.failed, cur: PR.failed, prev: PRp && PRp.failed, help: DEFS.offer }, ev),
        tile({ label: 'Paid, ever', value: PR.paid_ever, sub: 'up to the end of the range', help: DEFS.paid }),
        tile({ label: 'Complimentary now', value: PR.complimentary_now, sub: 'live grants, never counted as paid', help: DEFS.complimentary })),
      h('div', { class: 'kv small muted' }, h('span', null, 'Left out of "paid": '), h('span', null, 'sandbox ', h('b', null, fmt(PR.sandbox))), h('span', null, 'refunded ', h('b', null, fmt(PR.refunded))), h('span', null, 'unclear ', h('b', null, fmt(PR.unclear)))),
      revenuePart(M),
      sub3('Purchase conversion', DEFS.pro_conv),
      c === null ? note('Not measured before 2.1.0 reaches people.', true) : c.shown ? table(['Accounts first shown the offer 30+ days ago', 'Count'], [['Paid for real within 30 days', xofy(c.paid, c.shown)]], { num: [1] }) : emptyNote('Nobody first shown the offer in this range is 30 days old yet.'),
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
        var wasEdit = !!editing; reset(); toast(wasEdit ? 'Saved.' : 'Entry added.'); return load(true);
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
      if (!dry) { load(true); csv = null; file.value = ''; }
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
          api('spend_delete', { id: e.id }).then(function () { toast('Entry deleted.'); return load(true); }).catch(function (er) { if (er.message !== 'session ended') window.alert(er.message); });
        } }, 'Delete'))];
    }), { num: [2], wrap: [3] }) : emptyNote('No entries yet.');
    var bt = batches.length ? table(['Imported', 'File', 'Channel', 'Rows', 'Days', 'Total', ''], batches.map(function (b) {
      var totals = Object.keys(b.totals || {}).map(function (c) { return money(b.totals[c], c); }).join(' + ');
      return [when(b.imported_at), b.filename || '', b.channel, fmt(b.rows), day(b.first_day) + ' – ' + day(b.last_day, true), totals, h('button', { class: 'btn small danger', type: 'button', onclick: function () {
        if (!window.confirm('Undo this import? Its ' + b.rows + ' rows are removed (rows a later import replaced are left alone).')) return;
        api('spend_undo', { batch: b.batch }).then(function (r) { toast('Import undone: ' + r.removed + ' rows removed.'); return load(true); }).catch(function (er) { if (er.message !== 'session ended') window.alert(er.message); });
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

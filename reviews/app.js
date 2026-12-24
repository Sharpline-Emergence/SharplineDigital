{
const C = window.REVIEWS_CONFIG, app = document.getElementById('app'), $ = i => document.getElementById(i);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const K = ['thanks', 'ask', 'remind'], NAME = {thanks: 'Thank-you', ask: 'Review request', remind: 'Reminder'}, STATE = {active: 'Active', grace: 'Payment late', read_only: 'Read-only'};
const plus = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const fmt = (d, y) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-CA', {timeZone: 'UTC', month: 'short', day: 'numeric', ...(y ? {year: 'numeric'} : {})});
const logo = '<div class="logo"><b>Sharpline</b>Digital<span>Reviews</span></div>';
let db, me, B, P, logins, tab = 'people', sel, step = 'ask', est = 'ask', filt = 'All', query = '', timer, dirty = false;

function toast(t) { $('toast').textContent = t; $('toast').hidden = false; clearTimeout(timer); timer = setTimeout(() => $('toast').hidden = true, 6000); }
async function rpc(name, args) { const {data, error} = await db.rpc(name, args); if (error) throw new Error(/violates check constraint "businesses_(\w+)_check/.test(error.message) ? FIX[RegExp.$1] || 'One of those values isn’t valid.' : /fetch/i.test(error.message) ? 'Couldn’t connect. Check your internet and try again.' : error.message); return data; }
const FIX = {name: 'The business name can’t be empty or contain < > or quotation marks.', reply_to: 'The reply-to email isn’t valid.', review_url: 'That isn’t a Google review link. Copy it from the business’s Google profile, under “Ask for reviews”.', thanks_days: 'Days must be from 1 to 30.', ask_days: 'Days must be from 1 to 30.', remind_days: 'Days must be from 1 to 30.'};
async function fn(body) { const {data: {session}} = await db.auth.getSession(); const r = await fetch(C.url + '/functions/v1/reviews', {method: 'POST', headers: {'Content-Type': 'application/json', apikey: C.publishableKey, Authorization: 'Bearer ' + session?.access_token}, body: JSON.stringify(body)}); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Something went wrong. Please try again.'); return j; }
// Runs an action once, with its button switched off, and shows any problem in plain words.
async function act(btn, f) { if (btn) btn.disabled = true; try { return await f(); } catch (e) { toast(e.message); } finally { if (btn?.isConnected) btn.disabled = false; } }

function login(note = '') {
  app.innerHTML = `<div class="head"><div class="wrap top">${logo}</div></div><main class="card"><h1>Sign in</h1><p>Enter your email and we’ll send you a sign-in link. There’s no password.</p><form id="f" class="form"><label>Email<input id="email" type="email" autocomplete="email" required></label><button class="go">Email me a link</button></form><p role="status" id="n">${esc(note)}</p><p class="soft">Trouble signing in? Call Sharpline Digital at 604-796-5557.</p></main>`;
  $('f').onsubmit = e => { e.preventDefault(); act(e.submitter, async () => {
    const {error} = await db.auth.signInWithOtp({email: $('email').value.trim(), options: {shouldCreateUser: false, emailRedirectTo: location.origin + location.pathname}});
    if (error && (error.status === 429 || /rate/i.test(error.message))) throw new Error('Too many tries. Please wait a minute.');
    if (error && !/signup|not allowed|not found/i.test(error.message)) throw new Error('The link couldn’t be sent. Please try again.');
    $('n').textContent = 'If that address has a login, a link is on its way. Check your junk folder too.';
  }); };
}
const signOut = async () => { await db.auth.signOut(); login(); };

async function home() {
  me = await rpc('my_businesses');
  if (!me.admin && me.businesses.length === 1) return open(me.businesses[0].id);
  B = null; const r = me.last_run;
  app.innerHTML = `<div class="head"><div class="wrap"><div class="top">${logo}<button id="out">Sign out</button></div><div class="hero"><h1>${me.admin ? 'Client accounts' : 'Your businesses'}</h1></div></div></div><main class="wrap">
  ${me.businesses.length ? `<table class="stack"><thead><tr><th>Business<th>Status<th>Paid through<th>Sending<th>Customers<th>Email problems</tr></thead><tbody>${me.businesses.map(b => '<tr>' + [['Business', `<button data-id="${b.id}">${esc(b.name)}</button>`], ['Status', `<span class="${b.state === 'active' ? '' : 'warn'}">${STATE[b.state]}${b.delete_ready ? ', due for deletion' : ''}</span>`], ['Paid through', b.paid_through ? fmt(b.paid_through, 1) : 'Included in plan'], ['Sending', b.sending_on ? 'On' : 'Off'], ['Customers', b.customers], ['Email problems', b.problems]].map(([l, h]) => `<td data-l="${l}"><div>${h}</div></td>`).join('') + '</tr>').join('')}</tbody></table>` : `<p>${me.admin ? 'No client accounts yet. Add the first one below.' : 'Your login isn’t connected to a business yet. Call Sharpline Digital at 604-796-5557.'}</p>`}
  ${me.admin ? `<form id="new" class="row gap2"><input id="nname" class="search" required maxlength="100" placeholder="Business name" aria-label="New business name"><button class="go">Add client</button></form><p class="gap ${r && (Date.now() - new Date(r.ran_at) > 26 * 36e5 || r.note) ? 'warn' : 'soft'}">${r ? `The email sender last ran ${new Date(r.ran_at).toLocaleString('en-CA', {dateStyle: 'medium', timeStyle: 'short'})}: ${r.sent} sent, ${r.failed} failed.${r.note ? ' ' + esc(r.note) : ''}` : 'The email sender hasn’t run yet.'}</p>` : ''}</main>`;
  $('out').onclick = signOut;
  app.querySelector('tbody')?.addEventListener('click', e => { const id = e.target.dataset.id; if (id) act(e.target, () => open(id)); });
  if (me.admin) $('new').onsubmit = e => { e.preventDefault(); act(e.submitter, async () => { const id = await rpc('admin_create_business', {new_name: $('nname').value}); tab = 'setup'; await open(id, true); toast('Client added. Fill in their details next.'); }); };
}
async function load(id) { const d = await rpc('get_business', {bid: id}); B = d.business; P = d.customers; logins = d.logins; if (!P.some(c => c.id === sel)) sel = P[0]?.id; }
async function open(id, keep) { await load(id); if (!keep) { tab = 'people'; filt = 'All'; query = ''; } draw(); }
const locked = () => B.state === 'read_only' && !me.admin;

const sentOn = (c, k) => c.sends[k]?.status === 'sent' ? c.sends[k].on : null;
const due = (c, k) => k === 'thanks' ? plus(c.job_date > c.added_on ? c.job_date : c.added_on, B.thanks_days) : k === 'ask' ? plus(sentOn(c, 'thanks') || due(c, 'thanks'), B.ask_days) : plus(sentOn(c, 'ask') || due(c, 'ask'), B.remind_days);
function cell(c, k) {
  const s = c.sends[k]; if (s?.status === 'sent') return ['', 'Sent ' + fmt(s.on)]; if (s?.status === 'dead') return ['warn', 'Couldn’t deliver'];
  if (k === 'remind' && c.clicked) return ['off', 'Not needed']; if (c.unsubscribed || K.some(x => c.sends[x]?.status === 'dead')) return ['off', 'Stopped']; if (c.paused) return ['off', 'Paused']; if (k === 'remind' && !B.reminder_on) return ['off', 'Off'];
  if (!B.sending_on || B.state === 'read_only') return ['off', 'On hold']; if (s?.status === 'failed') return ['warn', 'Will retry'];
  const d = due(c, k); return ['due', d <= B.today ? 'Next run' : 'Due ' + fmt(d)];
}
const result = c => c.unsubscribed ? ['off', 'Unsubscribed'] : c.clicked ? ['won', 'Opened link'] : c.paused ? ['off', 'Paused'] : sentOn(c, 'ask') ? ['', 'Asked'] : ['off', 'Not asked yet'];
const halted = c => c.unsubscribed || c.paused;
const F = {All: () => 1, 'Not asked yet': c => !sentOn(c, 'ask') && !halted(c), Asked: c => sentOn(c, 'ask') && !c.clicked && !halted(c), 'Opened link': c => c.clicked, Stopped: halted};
const fill = (t, c) => t.replace(/\{(first|business|job)\}/g, (_, k) => k === 'first' ? c.name.split(/\s+/)[0] : k === 'business' ? B.name : c.job.toLowerCase());
const mail = (c, k, t) => `<div class="mail"><div class="from">${esc(B.name)}<b>${esc(fill(t[k].s, c))}</b></div><div class="msg">${esc(fill(t[k].b, c))}${k === 'thanks' ? '' : '<br><span class="btn">Leave a Google review</span>'}</div><div class="foot">${esc([B.name, B.address || '(mailing address needed)', B.phone, B.reply_to || '(reply-to email needed)'].filter(Boolean).join(', '))}<br>Sent by Sharpline Digital on behalf of ${esc(B.name)}.<br><u>Unsubscribe</u></div></div>`;
const steps = (on, a) => K.map(k => `<button type="button" data-${a}="${k}" aria-pressed="${on === k}">${NAME[k]}</button>`).join('');

function draw() {
  dirty = false; const asked = P.filter(c => sentOn(c, 'ask')), n = P.reduce((a, c) => a + K.filter(k => sentOn(c, k)).length, 0), many = me.admin || me.businesses.length > 1;
  const need = [!B.reply_to && 'reply-to email', !B.address && 'mailing address', !B.review_url && 'Google review link'].filter(Boolean);
  const banner = B.state === 'read_only' ? 'This account is read-only because payment is overdue. No emails are going out. You can still view and download your customers. Call 604-796-5557 to restart.' : B.state === 'grace' ? `Payment was due ${fmt(B.paid_through)}. Sending stops after ${fmt(plus(B.paid_through, 7))}.` : need.length ? `Before emails can go out, add the ${need.join(', ')} in Setup.` : !B.sending_on ? 'Sending is off. Sharpline Digital turns it on when setup is finished.' : '';
  app.innerHTML = `<div class="head"><div class="wrap"><div class="top">${logo}<div class="row">${many ? '<button id="back">All businesses</button>' : ''}<button id="out">Sign out</button></div></div><div class="hero"><h1>${esc(B.name)}</h1><dl class="stats">${[['Customers', P.length], ['Emails sent', n], [`Opened the link, of ${asked.length} asked`, asked.filter(c => c.clicked).length], ...(B.reviews_now != null ? [['Google reviews' + (B.reviews_start != null ? `, up from ${B.reviews_start}` : ''), B.reviews_now]] : [])].map(([a, b]) => `<div><dt>${a}</dt><dd class="num">${b}</dd></div>`).join('')}</dl></div><nav aria-label="Sections">${[['people', 'Customers'], ['emails', 'Emails'], ['setup', 'Setup'], ...(me.admin ? [['account', 'Account']] : [])].map(([k, t]) => `<button data-t="${k}" aria-current="${k === tab}">${t}</button>`).join('')}</nav></div></div>
  ${banner ? `<div class="banner"><div class="wrap">${esc(banner)}</div></div>` : ''}<main class="wrap" id="view"></main>`;
  $('out').onclick = signOut; if (many) $('back').onclick = e => leave() && act(e.target, home);
  app.querySelector('nav').onclick = e => { if (e.target.dataset.t && leave()) { tab = e.target.dataset.t; draw(); } };
  ({people, emails, setup, account})[tab]();
}
const leave = () => !dirty || confirm('Leave without saving your changes?');

function people() {
  $('view').innerHTML = `<div class="two"><div><div class="row bar"><h2>Customers</h2><div class="row"><button id="csv">Download list</button><button id="paste">Paste a list</button><button class="go" id="add">Add customer</button></div></div><div class="row bar"><div class="row filters" id="filters"></div><input id="q" class="search" type="search" placeholder="Search name or job" aria-label="Search customers"></div><table class="stack"><thead><tr><th>Customer<th>Job date<th>Thank-you<th>Review request<th>Reminder<th>Result</tr></thead><tbody id="rows"></tbody></table><p class="soft gap">“Opened link” means the customer went to the Google review page. Google doesn’t say which customer left a review.</p></div><aside id="panel"></aside></div>
  <dialog id="dlg"></dialog>`;
  $('q').value = query; $('q').oninput = () => { query = $('q').value; rows(); };
  $('add').disabled = $('paste').disabled = locked();
  $('filters').onclick = e => { if (e.target.dataset.f) { filt = e.target.dataset.f; rows(); } };
  $('rows').onclick = e => { const id = e.target.dataset?.id; if (!id) return; sel = id; const c = P.find(c => c.id === id); step = [...K].reverse().find(k => sentOn(c, k)) || 'thanks'; rows(); panel(); if (innerWidth <= 1000) $('panel').scrollIntoView(); };
  $('panel').onclick = e => { const d = e.target.dataset, c = P.find(c => c.id === sel); if (d.step) { step = d.step; return panel(); }
    if (d.act === 'pause') act(e.target, async () => { await rpc('pause_customer', {cid: c.id, on_hold: !c.paused}); await load(B.id); draw(); });
    if (d.act === 'remove' && confirm(`Remove ${c.name}? Their details are deleted and can’t be recovered.`)) act(e.target, async () => { await rpc('remove_customer', {cid: c.id}); await load(B.id); draw(); toast(c.name + ' removed'); }); };
  $('csv').onclick = () => { const q = v => { v = String(v ?? ''); if (/^[=+\-@\t]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
    const t = [['Name', 'Email', 'Job date', 'Job', ...K.map(k => NAME[k] + ' sent'), 'Result'], ...P.map(c => [c.name, c.email, c.job_date, c.job, ...K.map(k => sentOn(c, k)), result(c)[1]])].map(r => r.map(q).join(',')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + t], {type: 'text/csv'})); a.download = B.name.replace(/[^\w -]/g, '') + ' customers.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
  $('add').onclick = addOne; $('paste').onclick = addList; rows(); panel();
}
function rows() {
  const l = P.filter(c => F[filt](c) && (c.name + ' ' + c.job).toLowerCase().includes(query.trim().toLowerCase())), L = ['Customer', 'Job date', ...K.map(k => NAME[k]), 'Result'];
  $('filters').innerHTML = Object.keys(F).map(f => `<button data-f="${f}" aria-pressed="${f === filt}">${f} ${P.filter(F[f]).length}</button>`).join('');
  $('rows').innerHTML = l.map(c => `<tr class="${c.id === sel ? 'on' : ''}">` + [['', `<button data-id="${c.id}">${esc(c.name)}</button><div class="off">${esc(c.job)}</div>`], ['', fmt(c.job_date, c.job_date < plus(B.today, -300))], ...K.map(k => cell(c, k)), result(c)].map(([k, h], i) => `<td data-l="${L[i]}"><div class="${k}">${h}</div></td>`).join('') + '</tr>').join('') || `<tr><td colspan="6">${P.length ? 'No customers match.' : 'No customers yet. Add the first one after their job is done.'}</td></tr>`;
}
function panel() {
  const c = P.find(c => c.id === sel); if (!c) { $('panel').innerHTML = '<h3>What the customer sees</h3><p class="gap">Choose a customer to see their emails.</p>'; return; }
  $('panel').innerHTML = `<h3>${esc(c.name)}</h3><p class="soft">${esc(c.email)}</p><div class="steps">${steps(step, 'step')}</div><p class="soft">${cell(c, step)[1]}</p>${mail(c, step, B.templates)}<div class="row gap"><button data-act="pause" ${c.unsubscribed || locked() ? 'disabled' : ''}>${c.paused ? 'Resume emails' : 'Pause emails'}</button><button data-act="remove">Remove</button></div>`;
}
const consent = '<label class="check"><input type="checkbox" id="ok" required>';
function addOne() {
  $('dlg').innerHTML = `<form class="form" id="fa"><h2>Add customer</h2><label>Name<input id="a1" required maxlength="80"></label><label>Email<input id="a2" type="email" required></label><label>Job date<input id="a3" type="date" required value="${B.today}" max="${B.today}"></label><label>Job<input id="a4" maxlength="60" placeholder="Driveway cleaning"></label>${consent}This person paid for this job and gave their email address to the business.</label><p class="warn" id="err" role="alert"></p><div class="row"><button class="go">Add customer</button><button type="button" id="x">Cancel</button></div></form>`;
  $('dlg').showModal(); $('x').onclick = () => $('dlg').close();
  $('fa').onsubmit = e => { e.preventDefault(); act(e.submitter, async () => { const r = await rpc('add_customers', {bid: B.id, consent: $('ok').checked, people: [{name: $('a1').value, email: $('a2').value, job_date: $('a3').value, job: $('a4').value}]}); if (r.refused.length) { $('err').textContent = 'Can’t add: ' + r.refused[0].why + '.'; return; } const n = $('a1').value; await load(B.id); draw(); toast(n + ' added'); }); };
}
function parse(t) { return t.split(/\r?\n/).filter(l => l.trim()).map(l => (l.includes('\t') ? l.split('\t') : l.match(/("([^"]|"")*"|[^,]*)(,|$)/g).map(x => x.replace(/,$/, ''))).map(x => x.trim().replace(/^"|"$/g, '').replace(/""/g, '"').trim())).filter(p => !/^\ufeff?name$/i.test(p[0])).map(([name, email, job_date, job]) => ({name, email, job_date: /^\d{4}-\d\d-\d\d$/.test(job_date || '') ? job_date : '', job})); }
function addList() {
  $('dlg').innerHTML = `<form class="form" id="fl"><h2>Paste a list</h2><label>One customer per line: name, email, job date (like ${B.today}), job<textarea id="list" class="tall" spellcheck="false" placeholder="Sam Sample, sam@example.com, ${B.today}, House wash"></textarea></label><label>Or choose a CSV file<br><input type="file" id="file" accept=".csv,.txt"></label>${consent}Everyone on this list paid for a job and gave their email address to the business.</label><div id="err" role="alert"></div><div class="row"><button class="go" id="go">Add customers</button><button type="button" id="x">Cancel</button></div></form>`;
  $('dlg').showModal(); $('x').onclick = () => $('dlg').close(); $('file').onchange = async e => { if (e.target.files[0]) $('list').value = await e.target.files[0].text(); };
  $('fl').onsubmit = e => { e.preventDefault(); act(e.submitter, async () => { const l = parse($('list').value); if (!l.length) { $('err').textContent = 'Add at least one line.'; return; }
    const r = {added: 0, refused: []}; for (let i = 0; i < l.length; i += 500) { const x = await rpc('add_customers', {bid: B.id, consent: $('ok').checked, people: l.slice(i, i + 500)}); r.added += x.added; r.refused.push(...x.refused.map(y => ({...y, row: y.row + i}))); }
    await load(B.id); const msg = `${r.added} added${r.refused.length ? `, ${r.refused.length} not added` : ''}`; draw(); toast(msg);
    if (r.refused.length) { $('dlg').innerHTML = `<h2>${msg}</h2><ul class="gap">${r.refused.map(x => `<li>Line ${x.row}, ${esc(x.name || 'no name')}: ${esc(x.why)}</li>`).join('')}</ul><p class="gap"><button class="go" id="x">Done</button></p>`; $('dlg').showModal(); $('x').onclick = () => $('dlg').close(); } }); };
}

function lint(x) { x = x.toLowerCase();
  if (/(5|five|4|four)[- ]?stars?|positive review|good review|great review|glowing/.test(x)) return 'Ask for an honest review, not a good one. Google doesn’t allow asking only for positive reviews.';
  if (/discount|coupon|gift|prize|% off|free |reward|draw\b/.test(x)) return 'This may read as a reward for a review. Google doesn’t allow reviews in exchange for anything of value.';
  if (/if (you[’']?re|you (are|were)|you[’']ve been) (happy|satisfied|pleased)|if you (loved|enjoyed|liked)/.test(x)) return 'This asks only happy customers. Google requires you to ask everyone the same way.'; return ''; }
function emails() {
  const T = structuredClone(B.templates), off = locked() ? 'disabled' : '';
  $('view').innerHTML = `<div class="two even"><form class="form" id="fe"><h2>Email wording</h2><p class="soft">Every customer gets the same three emails. Use {first}, {business} and {job} to fill in details.</p><div class="steps" id="es"></div><label>Subject<input id="s" maxlength="150" required ${off}></label><label>Message<textarea id="b" class="tall" maxlength="3000" required ${off}></textarea></label><p class="warn" id="lint" role="status"></p><div class="row"><button class="go" ${off}>Save wording</button>${me.admin ? '<button type="button" id="test">Email me a test of all three</button>' : ''}</div></form><aside><h3>Preview</h3><div id="pv"></div></aside></div>`;
  const pv = () => { $('pv').innerHTML = mail(P[0] || {name: 'Sam Sample', job: 'House wash'}, est, T); $('lint').textContent = lint(T[est].s + ' ' + T[est].b); };
  const show = () => { $('es').innerHTML = steps(est, 'e'); $('s').value = T[est].s; $('b').value = T[est].b; pv(); };
  $('es').onclick = e => { if (e.target.dataset.e) { est = e.target.dataset.e; show(); } };
  $('s').oninput = () => { T[est].s = $('s').value; dirty = true; pv(); }; $('b').oninput = () => { T[est].b = $('b').value; dirty = true; pv(); };
  $('fe').onsubmit = e => { e.preventDefault(); act(e.submitter, async () => { await rpc('save_settings', {bid: B.id, s: {templates: T}}); B.templates = T; dirty = false; toast('Wording saved'); }); };
  if (me.admin) $('test').onclick = e => { if (!B.reply_to || !B.address) return toast('Add the reply-to email and mailing address in Setup first.'); act(e.target, async () => { const r = await fn({action: 'test', templates: T, mail: {business: B.name, reply_to: B.reply_to, address: B.address, phone: B.phone}}); toast('Three test emails sent to ' + r.to + '. Their links don’t work, because no real customer is attached.'); }); };
  show();
}
function setup() {
  const off = locked() ? 'disabled' : '', i = (k, t, x = '', c = '') => `<label class="${c}">${t}<input id="${k}" value="${esc(B[k])}" ${x} ${off}></label>`;
  $('view').innerHTML = `<h2>Setup</h2><form id="fs" class="grid">${i('name', 'Business name, as customers know it', 'required maxlength="100"', 'full')}${i('review_url', 'Google review link (from the Google Business Profile, under “Ask for reviews”)', 'type="url" placeholder="https://g.page/r/…/review"', 'full')}${i('reply_to', 'Reply-to email', 'type="email"')}${i('phone', 'Phone', 'maxlength="40"')}${i('address', 'Mailing address (anti-spam law requires it)', 'maxlength="200"', 'full')}${i('thanks_days', 'Thank-you: days after the job', 'type="number" min="1" max="30" required')}${i('ask_days', 'Review request: days after the thank-you', 'type="number" min="1" max="30" required')}${i('remind_days', 'Reminder: days after the request', 'type="number" min="1" max="30" required')}<label class="check end"><input type="checkbox" id="reminder_on" ${B.reminder_on ? 'checked' : ''} ${off}>Send one reminder if the link wasn’t opened</label><div class="full"><button class="go" ${off}>Save setup</button></div></form><div class="gap2"><h3>Rules built in</h3><ul class="gap"><li>Everyone is asked the same way, with the same Google link.</li><li>Jobs over two years old can’t be added, and a missing date is refused.</li><li>Every email has the mailing address and an unsubscribe link. People who unsubscribe can’t be added again.</li><li>Nobody gets more than one reminder.</li></ul></div>`;
  $('fs').oninput = () => dirty = true;
  $('fs').onsubmit = e => { e.preventDefault(); act(e.submitter, async () => { const s = {reminder_on: $('reminder_on').checked}; for (const k of ['name', 'review_url', 'reply_to', 'phone', 'address', 'thanks_days', 'ask_days', 'remind_days']) s[k] = $(k).value; await rpc('save_settings', {bid: B.id, s}); await load(B.id); draw(); toast('Setup saved'); }); };
}
function account() {
  $('view').innerHTML = `<h2>Account</h2><p class="soft gap">Only you see this page.</p><form id="fc" class="grid"><label>Paid through (leave empty if it’s included in their plan)<input id="paid_through" type="date" value="${esc(B.paid_through)}"></label><div></div><label>Google reviews when they started<input id="reviews_start" type="number" min="0" value="${esc(B.reviews_start)}"></label><label>Google reviews now<input id="reviews_now" type="number" min="0" value="${esc(B.reviews_now)}"></label><label class="check full"><input type="checkbox" id="sending_on" ${B.sending_on ? 'checked' : ''}>Send emails for this business</label><label class="check full"><input type="checkbox" id="stopped" ${B.stopped ? 'checked' : ''}>Make this account read-only now, whatever the paid-through date</label><div class="full"><button class="go">Save account</button></div></form>
  <p class="soft gap">After the paid-through date, the client has 7 days’ grace. Then sending stops and the account becomes read-only until you change the date.</p>
  <div class="gap2"><h3>Logins</h3><p class="gap">${logins.length ? logins.map(esc).join(', ') : 'Nobody from this business can sign in yet.'}</p><form id="fi" class="row gap"><input id="le" class="search" type="email" required placeholder="Client’s email" aria-label="Client’s email"><button>Add login</button></form><p class="soft gap">They aren’t emailed. Send them this page’s address and they can sign in with a link.</p></div>
  <div class="gap2"><h3>Delete this account</h3><p class="gap">Deletes the business and all its customers for good. The client should download their list first. Scrambled unsubscribe records are kept.</p><form id="fd" class="row gap"><input id="dn" class="search" required placeholder="Type the business name" aria-label="Type the business name to confirm"><button class="warn">Delete for good</button></form></div>`;
  $('fc').oninput = () => dirty = true;
  $('fc').onsubmit = e => { e.preventDefault(); act(e.submitter, async () => { await rpc('admin_save', {bid: B.id, s: {paid_through: $('paid_through').value, reviews_start: $('reviews_start').value, reviews_now: $('reviews_now').value, sending_on: $('sending_on').checked, stopped: $('stopped').checked}}); await load(B.id); draw(); toast('Account saved'); }); };
  $('fi').onsubmit = e => { e.preventDefault(); act(e.submitter, async () => { await fn({action: 'add_login', business_id: B.id, email: $('le').value}); await load(B.id); draw(); toast('Login added'); }); };
  $('fd').onsubmit = e => { e.preventDefault(); act(e.submitter, async () => { await rpc('admin_delete_business', {bid: B.id, typed_name: $('dn').value}); dirty = false; await home(); toast('Account deleted'); }); };
}

addEventListener('beforeunload', e => { if (dirty) e.preventDefault(); });
(async () => {
  if (!C?.url || !C.publishableKey) { app.innerHTML = `<main class="card">${logo.replace('logo', 'logo')}<p>Setup isn’t finished: add the two Supabase values to config.js.</p></main>`; return; }
  const bad = new URLSearchParams(location.hash.slice(1)).get('error_description');
  db = supabase.createClient(C.url, C.publishableKey);
  const start = async () => { const {data: {session}} = await db.auth.getSession(); if (!session) return login(bad ? 'That link has expired or was already used. Request a new one.' : ''); try { await home(); } catch (e) { if (/jwt|expired/i.test(e.message)) return signOut(); app.innerHTML = `<main class="card"><p>${esc(e.message)}</p><button class="go" id="re">Try again</button></main>`; $('re').onclick = start; } };
  await start();
})();
}

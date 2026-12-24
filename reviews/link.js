// Handles the two links inside customer emails: "Leave a Google review" and "Unsubscribe".
{
const $ = i => document.getElementById(i), page = document.body.dataset.page, token = new URLSearchParams(location.search).get('t');
const call = async action => {
  const r = await fetch(window.REVIEWS_CONFIG.url + '/functions/v1/reviews', {method: 'POST', headers: {'Content-Type': 'application/json', apikey: window.REVIEWS_CONFIG.publishableKey}, body: JSON.stringify({action, token})});
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Something went wrong.');
  return r.json();
};
const fail = e => { $('h').textContent = 'That didn’t work'; $('p').textContent = (e.message === 'This link isn’t valid.' ? e.message + ' ' : 'Please try again in a minute. ') + 'You can also reply to the email you received.'; };
if (page === 'go') call('open').then(r => {
  if (!r.url) throw new Error('This link isn’t valid.');
  $('p').textContent = `Taking you to the Google review page for ${r.business}.`; $('a').href = r.url; $('a').hidden = false; location.replace(r.url);
}).catch(fail);
else call('info').then(r => {
  $('p').textContent = `Stop all emails like this from ${r.business || 'this business'}?`; $('b').hidden = false;
  $('b').onclick = async () => { $('b').disabled = true; try { await call('stop'); $('h').textContent = 'You’re unsubscribed'; $('p').textContent = `${r.business || 'This business'} won’t send you any more thank-you or review emails.`; $('b').hidden = true; } catch (e) { $('b').disabled = false; fail(e); } };
}).catch(fail);
}

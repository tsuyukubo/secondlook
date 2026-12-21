'use strict';
const SAMPLES = {
'scam-en': 'Dear customer, your parcel could not be delivered because the address was incomplete. Confirm your delivery details within 24 hours or the parcel will be returned: https://parcelpost-track.net/pay?id=8841',
'scam-ja': 'あなたのアカウントは一時停止されました。本人確認のため、今すぐパスワードを入力してください：http://northbank-secure-login.com/verify',
'family': 'Hi Mum, I lost my phone and this is my new number. I am stuck and need you to send money urgently, please do not call my old number.',
'legit': 'Your ParcelPost parcel is out for delivery today between 14:00 and 16:00. Track it in the app. No payment is needed on arrival.',
'otp': 'Your verification code is 482913. It expires in 10 minutes. Do not share this code with anyone, staff will never ask for it.',
};
const VERDICTS = {
'likely-scam': ['Likely a scam — do not tap the link', '#ff6b6b',
'The wording and/or link match known scam patterns strongly. Follow the safe steps below instead of replying.'],
'suspicious': ['Suspicious — pause before acting', '#ffb454',
'Several warning signs are present. Verify through a channel you already trust before doing anything the message asks.'],
'uncertain': ['Uncertain — verify another way', '#f5b544',
'Not enough signal either way. That is exactly when a second channel check matters most.'],
'likely-legit': ['Looks legitimate', '#4ade80',
'No strong scam patterns found. Still, never enter passwords or codes on a page a message sent you to.'],
};
const JA_VERDICTS = {
'likely-scam': '詐欺の可能性が高いです。リンクを開かないでください。',
'suspicious': '怪しいメッセージです。行動する前に別の方法で確認してください。',
'uncertain': '判断できません。公式アプリなど別の経路で確認してください。',
'likely-legit': '正規のメッセージに見えます。',
};
const $ = (id) => document.getElementById(id);
const LS_KEY = 'secondlook-feedback-v1';
const hasJa = (t) => /[぀-ヿ一-鿿]/.test(t);

let feedback = [];
try {
const parsed = JSON.parse(localStorage.getItem(LS_KEY) || '[]');
if (Array.isArray(parsed)) {
const seenTexts = new Set();
feedback = parsed.filter((f) => {
if (!f || typeof f.text !== 'string' || !f.text.trim() || f.text.length > 4000) return false;
if (f.label !== 'scam' && f.label !== 'legit') return false;
if (seenTexts.has(f.text)) return false;
seenTexts.add(f.text); return true;
}).slice(-200);
}
} catch (e) { feedback = [];}

function buildModel() {
const m = new NaiveBayes().train(CORPUS_TRAIN);
for (const f of feedback) m.trainOne(f.text, f.label);
return m;
}
let model = buildModel();
let lastText = '';

function esc(s) {
return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
}

/* Highlight top contributing tokens in the original message (single pass). */
function highlight(text, contributions, flaggedUrls) {
  const up = new Set(); const down = new Set();
  for (const c of contributions) {
    if (c.token.startsWith('__') || c.token.startsWith('url_')) continue;
    if (c.weight >= 0.6) up.add(c.token);
    else if (c.weight <= -0.6) down.add(c.token);
  }
  const isFlagged = (part) => {
    const bare = part.replace(/[)\]」】）)。]+$/u, '');
    return flaggedUrls.has(part) || flaggedUrls.has(bare) ||
      flaggedUrls.has('https://' + bare) || flaggedUrls.has('http://' + bare);
  };
  const parts = text.split(/(https?:\/\/[^\s]+|(?:[a-z][a-z0-9-]*\.)+(?:co\.jp|co\.uk|com\.au|co\.nz|com|net|org|xyz|top|click|site|online|info|buzz|work|loan|jp|io|ly|uk|app|dev|me|co|biz|de|fr|ca|au|nz|example)(?::\d+)?(?:\/[^\s]*)?|\d{1,3}(?:\.\d{1,3}){3}(?:\/[^\s]*)?)/gi);
  return parts.map((part) => {
    if (/^https?:\/\//i.test(part) || isFlagged(part)) {
      const m = part.match(/^(.*?)([)\]」】）)。]*)$/u);
      const core = m[1]; const tail = m[2];
      return (isFlagged(core) ? '<mark>' + esc(core) + '</mark>' : esc(core)) + esc(tail);
    }
    return part.split(/([A-Za-z][A-Za-z0-9']*|[぀-ヿ一-鿿]+)/g).map((seg) => {
      const low = seg.toLowerCase();
      if (up.has(low)) return '<mark>' + esc(seg) + '</mark>';
      if (down.has(low)) return '<span class="down">' + esc(seg) + '</span>';
      if (/^[぀-ヿ一-鿿]+$/.test(seg) && seg.length > 2) {
        let out = ''; let i = 0;
        while (i < seg.length) {
          const bi = seg.slice(i, i + 2);
          if (bi.length === 2 && up.has(bi)) { out += '<mark>' + esc(bi) + '</mark>'; i += 2; }
          else if (bi.length === 2 && down.has(bi)) { out += '<span class="down">' + esc(bi) + '</span>'; i += 2; }
          else { out += esc(seg[i]); i += 1; }
        }
        return out;
      }
      return esc(seg);
    }).join('');
  }).join('');
}

function renderTeachCount() {
$('teach-count').textContent = feedback.length
? 'You have taught it ' + feedback.length + ' correction' + (feedback.length === 1? '': 's') + ' so far.'
: '';
}

function check(opts) {
opts = opts || {};
const text = $('msg').value.trim();
const err = $('input-error');
if (text.length < 8) {
err.textContent = 'Paste a little more of the message first (at least a short sentence).';
err.hidden = false; $('result').hidden = true; return;
}
err.hidden = true;
lastText = text;
const a = analyze(model, text);
const verdict = VERDICTS[a.verdict];
const label = verdict[0]; const color = verdict[1]; const sub = verdict[2];
const pct = Math.min(99, Math.max(1, Math.round(a.probability * 100)));
$('prob').textContent = pct + '%';
$('gauge-fg').style.stroke = color;
$('gauge').setAttribute('aria-label', 'Scam risk ' + pct + ' percent. ' + label + '.');
$('verdict').textContent = label;
$('verdict').style.color = color;
$('verdict-sub').textContent = sub;
$('category').textContent = a.category
? 'Pattern: ' + a.category.label: 'Pattern: no specific scam family matched';
$('category').style.color = color;
$('verdict-ja').hidden =!hasJa(text);
if (hasJa(text)) $('verdict-ja').textContent = JA_VERDICTS[a.verdict];
$('result-status').textContent = 'Scam risk ' + pct + ' percent. ' + label + '.';
const flagged = new Set();
  for (const f of a.urlFindings) { flagged.add(f.url); flagged.add(f.url.replace(/^https:\/\//, '')); }
$('highlighted').innerHTML = highlight(text, a.contributions, flagged);
$('highlighted').lang = hasJa(text)? 'ja': 'en';
const allSignals = a.contributions.filter((c) => !c.token.startsWith('__') && Math.abs(c.weight) >= 0.6);
const top = allSignals.slice(0, 12);
const pretty = (tok) => (tok.startsWith('url_')? 'link word "' + tok.slice(4) + '"': tok);
$('top-signals').innerHTML = top.map((c) =>
'<li class="' + (c.weight >= 0? 'up': 'down') + '">' + (c.weight >= 0? '▲': '▼') + ' ' +
esc(pretty(c.token)) + ' (' + (c.weight >= 0? '+': '') + c.weight.toFixed(1) + ')</li>').join('')
+ (allSignals.length > top.length ? '<li>+' + (allSignals.length - top.length) + ' more signals</li>' : '')
|| '<li>No strongly weighted words found.</li>';
const urlBox = $('url-box');
if (a.urlFindings.length) {
urlBox.hidden = false;
$('url-findings').innerHTML = a.urlFindings.map((f) =>
'<li><strong>' + esc(f.title) + '</strong><code>' + esc(f.url) + '</code><br><span>' +
esc(f.detail) + '</span></li>').join('');
} else if (/https?:\/\//i.test(text) || extractUrls(text).length) {
urlBox.hidden = false;
$('url-findings').innerHTML =
'<li style="border-left-color:var(--safe)"><strong>No structural link tricks found</strong>' +
'<span>The link looks ordinary — but a clean-looking link can still lead to a fake page. ' +
'Prefer opening the official app yourself.</span></li>';
} else urlBox.hidden = true;
let steps;
if (a.verdict === 'likely-legit') {
steps = [
'No strong scam patterns found — but still open the official app yourself rather than tapping message links.',
'Never share passwords or one-time codes with anyone who contacted you first.',
'If anything feels off, verify through a channel you already trust.'];
} else if (a.category) steps = a.category.steps;
else {
steps = [
'Do not reply in a hurry — urgency is the scammer’s main tool.',
'Contact the organisation through a number or app you already trust.',
'Never share passwords or one-time codes with anyone who contacted you first.'];
}
if (hasJa(text) && a.verdict !== 'likely-legit') {
steps = ['メッセージ内のリンクは開かず、公式アプリや自分で入力した住所から確認してください。',
'パスワードや認証コードを、相手から来た連絡で教えることは絶対にありません。',
'お金やカード情報の入力を求められたら、まず家族や公式窓口に相談してください。'].concat(steps);
}
$('steps').innerHTML = steps.map((s) => '<li>' + esc(s) + '</li>').join('');
$('teach-feedback').textContent = '';
$('result').hidden = false;
renderTeachCount();
requestAnimationFrame(() => {
$('gauge-fg').style.strokeDashoffset = String(326.7 * (1 - pct / 100));
});
if (!opts.keepScroll) {
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
$('result').scrollIntoView({ behavior: reduce? 'auto': 'smooth', block: 'start'});
$('verdict').focus({ preventScroll: true });
}
if (window.lucide) lucide.createIcons();
}

function teach(label) {
const text = $('msg').value.trim() || lastText;
if (!text) return;
if (!feedback.some((f) => f.text === text && f.label === label)) {
feedback = feedback.filter((f) => f.text!== text);
feedback.push({ text: text, label: label});
feedback = feedback.slice(-200);
}
try { localStorage.setItem(LS_KEY, JSON.stringify(feedback));} catch (e) { /* storage unavailable */}
model = buildModel();
const before = $('prob').textContent;
check({ keepScroll: true});
$('teach-feedback').textContent =
'Thanks — retrained on this device (' + before + ' → ' + $('prob').textContent +
'). Your message was not uploaded anywhere.';
}

document.querySelectorAll('[data-sample]').forEach((btn) => {
btn.addEventListener('click', () => {
document.querySelectorAll('[data-sample]').forEach((b) => { b.classList.toggle('active', b === btn); b.setAttribute('aria-pressed', String(b === btn)); });
$('msg').value = SAMPLES[btn.dataset.sample];
check();
});
});
$('check').addEventListener('click', () => check());
$('clear').addEventListener('click', () => {
$('msg').value = ''; $('result').hidden = true; $('input-error').hidden = true;
$('result-status').textContent = ''; lastText = '';
document.querySelectorAll('[data-sample]').forEach((b) => { b.classList.remove('active'); b.setAttribute('aria-pressed', 'false'); });
$('msg').focus();
});
$('msg').addEventListener('input', () => {
$('result-status').textContent = ''; $('input-error').hidden = true;
document.querySelectorAll('[data-sample]').forEach((b) => { b.classList.remove('active'); b.setAttribute('aria-pressed', 'false'); });
});
$('msg').addEventListener('keydown', (e) => {
if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') check();
});
$('teach-scam').addEventListener('click', () => teach('scam'));
$('teach-legit').addEventListener('click', () => teach('legit'));
$('teach-reset').addEventListener('click', () => {
feedback = [];
try { localStorage.removeItem(LS_KEY);} catch (e) { /* ignore */}
model = buildModel(); renderTeachCount();
if (lastText) check({ keepScroll: true});
$('teach-feedback').textContent = 'Your training data was deleted from this device.';
});

/* Live held-out evaluation with the pristine (untaught) model. */
(function renderEval() {
const base = new NaiveBayes().train(CORPUS_TRAIN);
const ev = evaluate(base, CORPUS_TEST);
$('train-n').textContent = CORPUS_TRAIN.length;
$('test-n').textContent = CORPUS_TEST.length;
const pct = (x) => (x * 100).toFixed(1) + '%';
const baseline = evaluateBaseline(CORPUS_TEST);
const ja = CORPUS_TEST.filter((d) => hasJa(d.text));
const en = CORPUS_TEST.filter((d) =>!hasJa(d.text));
  $('eval-extra').textContent =
    'Ablation on the same set: keyword rules alone ' + pct(baseline.accuracy) +
    ', text model alone ' + pct(evaluateTextOnly(base, CORPUS_TEST).accuracy) +
    ', text + link-structure checks ' + pct(ev.accuracy) +
    ' (link checks mainly add named evidence and catch link-only tricks). By language: English ' +
    pct(evaluate(base, en).accuracy) + ' (' + en.length + ' messages), Japanese ' +
    pct(evaluate(base, ja).accuracy) + ' (' + ja.length + ' messages). ' +
    ev.tn + ' of ' + (ev.tn + ev.fp) + ' legitimate messages passed without a scam alarm.';
$('metrics').innerHTML = [
[pct(ev.accuracy), 'accuracy on ' + ev.n + ' held-out messages'],
[pct(ev.recall), 'of scams caught (' + ev.tp + '/' + (ev.tp + ev.fn) + ')'],
[pct(ev.precision), 'of scam alarms were real scams'],
[String(ev.fp), 'false alarms on legit messages'],
].map((pair) => '<div class="metric"><b>' + pair[0] + '</b><span>' + pair[1] + '</span></div>').join('');
})();

if (window.lucide) lucide.createIcons();

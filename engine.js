'use strict';
/* SecondLook engine — on-device scam-message classifier.
   Model: multinomial Naive Bayes over word tokens + CJK bigrams,
   combined with deterministic URL-structure features.
   Everything is plain, readable JS: no server, no API key, and the
   pasted message never leaves the page. */

const SHORTENERS = ['bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'is.gd', 'rb.gy', 'shorturl.at'];
const RISKY_TLDS = ['xyz', 'top', 'click', 'site', 'online', 'buzz', 'loan', 'work', 'zip', 'mov'];
const BRAND_WORDS = ['parcelpost', 'quickship', 'northbank', 'metrobank', 'streambox',
  'cloudmail', 'shopmart', 'paypocket', 'paypal', 'amazon', 'apple', 'microsoft',
  'google', 'netflix', 'yamato', 'sagawa', 'rakuten', 'usps', 'royalmail', 'dhl', 'fedex'];

const STOPWORDS = new Set(['the','be','to','of','and','a','in','is','it','you','your','yours',
  'for','on','are','as','with','his','they','i','at','this','that','from','or','an','by','we',
  'will','was','were','has','have','had','not','but','if','so','do','does','did','can','could',
  'should','would','there','their','them','then','than','into','over','after','before','about',
  'he','she','her','him','my','me','our','us','am','been','being','also','just']);

function tokenize(text) {
  // URLs are analysed structurally, separately; keep their words out of the text model.
  let noUrls = String(text).replace(/https?:\/\/[^\s<>"')\]]+/gi, ' ');
  for (const u of extractUrls(text)) {
    noUrls = noUrls.split(u.replace(/^https?:\/\//, '')).join(' ');
  }
  const lower = noUrls.toLowerCase();
  const tokens = [];
  // Latin / digit words
  for (const m of lower.matchAll(/[a-z][a-z0-9']{1,}/g)) if (!STOPWORDS.has(m[0])) tokens.push(m[0]);
  // CJK character bigrams (Japanese has no spaces)
  const cjk = lower.replace(/[^぀-ヿ一-鿿]/g, ' ');
  for (const run of cjk.split(/\s+/)) {
    for (let i = 0; i + 1 < run.length; i++) tokens.push(run.slice(i, i + 2));
  }
  // Structural tokens the model can also learn from
  const links = extractUrls(text);
  if (links.length) tokens.push('__has_url__');
  else tokens.push('__no_url__');
  // Words inside the link itself (verify/pay vs track/statements) are a real signal,
  // namespaced so they do not collide with body words.
  for (const u of links) {
    for (const m of u.toLowerCase().matchAll(/[a-z]{3,}/g)) {
      if (!['https','http','www','com','net','example'].includes(m[0])) tokens.push('url_' + m[0]);
    }
  }
  if (/[!！]{1,}/.test(text)) tokens.push('__exclaim__');
  if (/\b(urgent|immediately|now|today|final notice)\b/.test(lower) ||
      /(今すぐ|本日中|緊急|至急|期限)/.test(text)) tokens.push('__urgency__');
  return tokens;
}

class NaiveBayes {
  constructor() { this.reset(); }
  reset() {
    this.docCount = { scam: 0, legit: 0 };
    this.tokenCount = { scam: new Map(), legit: new Map() };
    this.totalTokens = { scam: 0, legit: 0 };
    this.vocab = new Set();
  }
  trainOne(text, label) {
    this.docCount[label]++;
    for (const t of tokenize(text)) {
      this.vocab.add(t);
      this.tokenCount[label].set(t, (this.tokenCount[label].get(t) || 0) + 1);
      this.totalTokens[label]++;
    }
  }
  train(docs) { for (const d of docs) this.trainOne(d.text, d.label); return this; }
  /* Per-token log-odds contribution (scam vs legit), Laplace-smoothed. */
  tokenLogOdds(token) {
    const v = Math.max(this.vocab.size, 1);
    const cs = (this.tokenCount.scam.get(token) || 0) + 1;
    const cl = (this.tokenCount.legit.get(token) || 0) + 1;
    return Math.log(cs / (this.totalTokens.scam + v)) -
           Math.log(cl / (this.totalTokens.legit + v));
  }
  /* Returns {logOdds, contributions:[{token, weight, count}]} */
  score(text) {
    const prior = Math.log((this.docCount.scam + 1) / (this.docCount.legit + 1));
    const counts = new Map();
    for (const t of tokenize(text)) counts.set(t, (counts.get(t) || 0) + 1);
    let logOdds = prior;
    const contributions = [];
    for (const [token, count] of counts) {
      if (!this.vocab.has(token) && !token.startsWith('__')) continue;
      // Diminishing returns for repetition so keyword stuffing cannot dominate.
      let weight = this.tokenLogOdds(token) * (1 + Math.log(count));
      // Link presence alone is weak evidence; do not let the prior dominate.
      if (token === '__has_url__' || token === '__no_url__') weight *= 0.35;
      logOdds += weight;
      contributions.push({ token, weight, count });
    }
    contributions.sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight));
    // Anti-dilution: cap each side's total so padding a scam with many
    // legit-sounding phrases (or vice versa) cannot wash out the signal.
    let pos = 0, neg = 0;
    for (const c of contributions) { if (c.weight > 0) pos += c.weight; else neg += c.weight; }
    const POS_CAP = 14, NEG_CAP = -7;
    logOdds = prior + Math.min(pos, POS_CAP) + Math.max(neg, NEG_CAP);
    return { logOdds, contributions };
  }
}

/* Deterministic URL-structure analysis. Each finding carries a weight in
   log-odds units and a plain-language explanation for the user. */
const TWO_LEVEL_SUFFIXES = new Set(['co.jp','ne.jp','or.jp','ac.jp','go.jp','co.uk','org.uk',
  'com.au','net.au','co.nz','com.br','co.kr','com.tw','com.hk','co.in','com.sg','gov.uk','ac.uk','com.cn','net.cn','org.cn','co.za','com.mx','com.ar','co.id','com.ph','com.vn']);

function extractUrls(text) {
  const found = new Set();
  const clean = (u) => u.replace(/[」】）)。、]+$/u, '');
  for (const m of String(text).matchAll(/https?:\/\/(?:\[[0-9a-fA-F:]+\](?::\d+)?(?:\/[^\s<>"')\]」】）)。]*)?|[^\s<>"')\]」】）)。]+)/gi)) {
    found.add(clean(m[0]));
  }
  // Bare domains without a scheme are common in real SMS scams.
  for (const m of String(text).matchAll(/(?<![\w@.\-])(?:[a-z][a-z0-9-]*\.)+(?:co\.jp|co\.uk|com\.au|co\.nz|com|net|org|xyz|top|click|site|online|info|buzz|work|loan|jp|io|ly|uk|app|dev|me|co|biz|de|fr|ca|au|nz|kr|tw|hk|sg|in|br|mx|example)(?::\d+)?(?:\/[^\s<>"')\]」】）)。]*)?/gi)) {
    const bare = clean(m[0]);
    if (![...found].some(u => u.includes(bare))) found.add('https://' + bare);
  }
  for (const m of String(text).matchAll(/(?<![\w@.\-])\d{1,3}(?:\.\d{1,3}){3}(?::\d+(?:\/[^\s<>\"')\]」】）)。]*)?|\/[^\s<>\"')\]」】）)。]+)/g)) {
    if (![...found].some(u => u.includes(m[0]))) found.add('https://' + clean(m[0]));
  }
  return [...found];
}

function analyzeUrls(text) {
  const findings = [];
  const seen = new Set();
  for (const raw of extractUrls(text)) {
    let u;
    try { u = new URL(raw); } catch {
      const key = raw + '|malformed';
      if (!seen.has(key)) { seen.add(key); findings.push({ url: raw, weight: 1.0,
        title: 'Malformed link host',
        detail: 'The link host is not a normal domain name, which legitimate senders do not use.' }); }
      continue;
    }
    const host = u.hostname.toLowerCase().replace(/\.$/, '');
    const labels = host.split('.');
    const tld = labels[labels.length - 1];
    // Registrable domain: last 2 labels, or 3 under a two-level public
    // suffix such as co.jp / co.uk (www.yamato.co.jp is NOT a subdomain trick).
    const suffixLen = TWO_LEVEL_SUFFIXES.has(labels.slice(-2).join('.')) ? 2 : 1;
    const regIdx = labels.length - suffixLen - 1; // index of registrable label
    const subLabels = labels.slice(0, Math.max(regIdx, 0));
    const regLabel = labels[regIdx] || '';
    const hostValid = host.includes(':') || /^\d{1,3}(\.\d{1,3}){3}$/.test(host) ||
      (!host.includes('_') && labels.length >= 2 &&
      labels.every(l => /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(l)) && /^[a-z]{2,}$/.test(tld));
    const add = (weight, title, detail) => {
      const key = host + '|' + title;
      if (seen.has(key)) return;
      seen.add(key);
      findings.push({ url: raw, weight, title, detail });
    };

    if (!hostValid && !host.includes(':')) add(1.0, 'Malformed link host',
      'The link host is not a normal domain name, which legitimate senders do not use.');
    if (u.protocol === 'http:') add(0.9, 'Not encrypted (http)',
      'The link uses plain http. Legitimate banks and delivery firms use https.');
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(':')) add(2.2, 'Raw IP address as host',
      'Real services use a domain name, not a bare IP address.');
    if (host.includes('xn--')) add(2.0, 'Punycode domain',
      'The domain uses punycode (xn--), often used to imitate a real brand name with look-alike letters.');
    if (SHORTENERS.some(sh => host === sh || host.endsWith('.' + sh))) add(1.4, 'Link shortener',
      'A shortener hides the real destination. Legitimate notices rarely hide where a link goes.');
    if (RISKY_TLDS.includes(tld)) add(1.1, `Unusual domain ending (.${tld})`,
      'Cheap, disposable domain endings are a favourite for throwaway scam sites.');
    const isIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(':');
    if (!isIp && subLabels.length >= 2) add(0.9, 'Many subdomains',
      'Long chains of subdomains are used to bury the real domain where you will not notice it.');
    const SUB_BRANDS = BRAND_WORDS;
    const AFFIX0 = ['secure','login','verify','account','support','help','my','get','go','official','online','check','update','billing','pay','track','delivery','id'];
    const brandLike = (label, b) => label === b || label.startsWith(b + '-') || label.endsWith('-' + b) ||
      (label.startsWith(b) && AFFIX0.some(a => label.slice(b.length).startsWith(a))) ||
      (label.endsWith(b) && AFFIX0.some(a => label.slice(0, -b.length).endsWith(a)));
    const SUB_NAMES = SUB_BRANDS.concat(['microsoftonline','amazonaws','googleapis','googleapi','kuronekoyamato']);
    const brandInSub = SUB_NAMES.find(b =>
      subLabels.some(l => brandLike(l, b)) && !brandLike(regLabel, b));
    if (brandInSub) add(2.0, `Brand name "${brandInSub}" in a subdomain`,
      'The trusted-looking name is only a subdomain; the real site is the part just before the ending.');
    const ALLOWLIST = ['microsoftonline', 'amazonaws', 'googleapis', 'kuronekoyamato', 'pineapple', 'appleid', 'sagawa-exp'];
    const AFFIX = ['secure','login','verify','account','support','help','my','get','go','official','online','check','update','billing','pay','track','delivery'];
    const brandHyphen = ALLOWLIST.includes(regLabel) ? null :
      (ALLOWLIST.some(a => brandLike(regLabel, a) || brandLike(regLabel, 'googleapi')) ? 'brand service' :
      BRAND_WORDS.find(b => regLabel !== b && brandLike(regLabel, b)));
    if (brandHyphen && !brandInSub) add(1.5, `Look-alike domain containing "${brandHyphen}"`,
      'Scammers register domains like brand-secure-login to borrow trust. Check the exact spelling.');
    if (u.username) add(1.8, '"@" inside the link',
      'Everything before the @ is ignored by the browser — a classic way to disguise the real destination.');
    if (u.port) add(0.8, 'Non-standard port', 'Ordinary customer links do not specify a port number.');
  }
  return findings;
}

const CATEGORIES = [
  { id: 'delivery', label: 'Delivery / parcel', icon: 'package',
    keys: ['parcel', 'delivery', 'package', 'customs', 'redelivery', '荷物', '配達', '不在', '返送'],
    steps: ['Do not pay any "redelivery" or "customs" fee from a message link.',
            'Check tracking only in the carrier\u2019s official app or by typing its address yourself.',
            'Real carriers do not ask for card details to redeliver a parcel.'] },
  { id: 'bank', label: 'Bank / payment', icon: 'landmark',
    keys: ['bank', 'account', 'card', 'payment', 'frozen', 'billing', '口座', '銀行', 'カード', '凍結'],
    steps: ['Do not sign in from the message link.',
            'Open your bank\u2019s official app yourself, or call the number on the back of your card.',
            'A real bank will never ask for your password or full card number by message.'] },
  { id: 'account', label: 'Account security', icon: 'shield-alert',
    keys: ['suspended', 'verify', 'sign in', 'password', 'passwords', 'login', 'アカウント', 'パスワード', '本人確認', '停止'],
    steps: ['Do not enter your password or verification code on a page the message sent you to.',
            'Go to the service yourself (app or typed address) and check for real alerts there.',
            'Turn on two-factor authentication if it is not already on.'] },
  { id: 'prize', label: 'Prize / refund', icon: 'gift',
    keys: ['won', 'prize', 'lottery', 'refund', 'gift card', '当選', '還付', 'ポイント'],
    steps: ['You cannot win a contest you never entered.',
            'Never pay a "processing fee" to receive a prize or refund.',
            'Check refunds only through the official tax / shop channels you already use.'] },
  { id: 'job', label: 'Job / investment', icon: 'trending-up',
    keys: ['earn', 'income', 'investment', 'crypto', 'work from home', '暗号資産', '月収', '副業'],
    steps: ['Guaranteed high returns with no risk do not exist.',
            'Never send money to "unlock" earnings or a job.',
            'Search the company name plus "scam" before replying.'] },
  { id: 'family', label: 'Family emergency', icon: 'phone-call',
    keys: ['mum', 'mom', 'dad', 'lost my phone', 'new number', 'stolen', '母', '父', '携帯'],
    steps: ['Call the person on the number you already know — not the one in the message.',
            'Agree a family code word for real emergencies.',
            'Urgency plus a new number plus money is the classic pattern.'] },
  { id: 'bill', label: 'Bill / utility', icon: 'receipt',
    keys: ['bill', 'overdue', 'disconnected', 'electricity', '未払い', '料金', '法的措置'],
    steps: ['Check the bill in the provider\u2019s official app or a paper bill.',
            'Utilities do not demand instant payment through a message link to stop disconnection.',
            'Threats of immediate legal action are pressure tactics.'] },
];

function guessCategory(text) {
  const lower = String(text).toLowerCase();
  let best = null, bestScore = 0;
  for (const c of CATEGORIES) {
    let s = 0;
    for (const k of c.keys) {
      if (/^[a-z ]+$/.test(k)) { if (new RegExp('\\b' + k + '\\b').test(lower)) s++; }
      else if (lower.includes(k)) s++;
    }
    if (s > bestScore) { bestScore = s; best = c; }
  }
  return bestScore > 0 ? best : null;
}

/* Full analysis: NB text model + URL structure -> calibrated probability. */
function analyze(model, text) {
  const { logOdds: textLogOdds, contributions } = model.score(text);
  const urlFindings = analyzeUrls(text);
  let urlLogOdds = Math.min(4.5, urlFindings.reduce((a, f) => a + f.weight, 0));
  const parsedUrls = extractUrls(text).filter(u => { try { new URL(u); return true; } catch { return false; } });
  if (parsedUrls.length && urlFindings.length === 0) urlLogOdds -= 0.5; // clean https link
  // Scale down: NB log-odds are overconfident; 0.55 keeps probabilities honest.
  const total = 0.55 * textLogOdds + urlLogOdds;
  const probability = Math.min(0.995, Math.max(0.005, 1 / (1 + Math.exp(-total))));
  const verdict = probability >= 0.75 ? 'likely-scam'
    : probability >= 0.45 ? 'suspicious'
    : probability >= 0.25 ? 'uncertain' : 'likely-legit';
  return { probability, verdict, textLogOdds, urlLogOdds, contributions,
           urlFindings, category: guessCategory(text) };
}

function evaluate(model, docs) {
  let tp = 0, fp = 0, tn = 0, fn = 0;
  for (const d of docs) {
    const pred = analyze(model, d.text).probability >= 0.5 ? 'scam' : 'legit';
    if (pred === 'scam' && d.label === 'scam') tp++;
    else if (pred === 'scam') fp++;
    else if (d.label === 'scam') fn++;
    else tn++;
  }
  const n = docs.length;
  return { n, tp, fp, tn, fn,
    accuracy: (tp + tn) / n,
    precision: tp + fp ? tp / (tp + fp) : 0,
    recall: tp + fn ? tp / (tp + fn) : 0 };
}

/* Keyword-rules baseline: what a hand-written rule list would score.
   Shown next to the ML numbers so the model's added value is measurable. */
const BASELINE_KEYS = ['urgent','verify','password','suspended','prize','won','claim',
  'immediately','confirm','account','パスワード','停止','当選','今すぐ','確認'];
function evaluateBaseline(docs) {
  let tp = 0, fp = 0, tn = 0, fn = 0;
  for (const d of docs) {
    const lower = d.text.toLowerCase();
    const hits = BASELINE_KEYS.filter(k => lower.includes(k)).length;
    const pred = hits >= 2 ? 'scam' : 'legit';
    if (pred === 'scam' && d.label === 'scam') tp++;
    else if (pred === 'scam') fp++;
    else if (d.label === 'scam') fn++;
    else tn++;
  }
  return { n: docs.length, tp, fp, tn, fn, accuracy: (tp + tn) / docs.length };
}

/* Ablation: text model only, no URL-structure features. */
function evaluateTextOnly(model, docs) {
  let tp = 0, fp = 0, tn = 0, fn = 0;
  for (const d of docs) {
    const { logOdds } = model.score(d.text);
    const prob = 1 / (1 + Math.exp(-0.55 * logOdds));
    const pred = prob >= 0.5 ? 'scam' : 'legit';
    if (pred === 'scam' && d.label === 'scam') tp++;
    else if (pred === 'scam') fp++;
    else if (d.label === 'scam') fn++;
    else tn++;
  }
  return { n: docs.length, tp, fp, tn, fn, accuracy: (tp + tn) / docs.length };
}

if (typeof module !== 'undefined') {
  module.exports = { tokenize, NaiveBayes, analyzeUrls, extractUrls, guessCategory,
                     analyze, evaluate, evaluateBaseline, evaluateTextOnly, CATEGORIES };
}

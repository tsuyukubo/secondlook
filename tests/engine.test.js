'use strict';
const assert = require('node:assert');
const { CORPUS_TRAIN, CORPUS_TEST} = require('../data.js');
const E = require('../engine.js');

let passed = 0;
const t = (name, fn) => { fn(); passed++; console.log('ok -', name);};

const model = new E.NaiveBayes().train(CORPUS_TRAIN);

t('tokenize: english words + urgency marker', () => {
const toks = E.tokenize('URGENT: verify your account now');
assert(toks.includes('urgent') && toks.includes('verify') && toks.includes('__urgency__'));
});
t('tokenize: japanese bigrams', () => {
const toks = E.tokenize('アカウントが停止されました');
assert(toks.includes('アカ') && toks.includes('停止'));
});
t('parcel scam scores high', () => {
const a = E.analyze(model, 'Dear customer, your parcel could not be delivered. Confirm within 24 hours: https://parcelpost-track.net/pay');
assert(a.probability > 0.9, a.probability);
assert.strictEqual(a.category.id, 'delivery');
});
t('japanese bank scam scores high', () => {
const a = E.analyze(model, 'アカウントは一時停止されました。今すぐパスワードを入力してください：http://northbank-secure-login.com/verify');
assert(a.probability > 0.9, a.probability);
});
t('family emergency scam (no link) scores suspicious+', () => {
const a = E.analyze(model, 'Hi Mum, I lost my phone, this is my new number. Please send money urgently.');
assert(a.probability > 0.55, a.probability);
assert.strictEqual(a.category.id, 'family');
});
t('legit delivery note scores low', () => {
const a = E.analyze(model, 'Your parcel is out for delivery today between 14:00 and 16:00. Track it in the app. No payment needed.');
assert(a.probability < 0.4, a.probability);
});
t('legit OTP message is not flagged as scam', () => {
const a = E.analyze(model, 'Your verification code is 482913. It expires in 10 minutes. Do not share this code with anyone.');
assert(a.probability < 0.5, a.probability);
});
t('friendly chat scores low', () => {
const a = E.analyze(model, 'Hi Alex, are we still meeting for lunch at 12:30 near the station?');
assert(a.probability < 0.3, a.probability);
});
t('url: shortener flagged', () => {
const f = E.analyzeUrls('go https://bit.ly/pp-redeliver now');
assert(f.some(x => /shortener/i.test(x.title)));
});
t('url: brand in subdomain flagged', () => {
const f = E.analyzeUrls('login https://northbank.secure-check.xyz/login');
assert(f.some(x => /subdomain/i.test(x.title)));
});
t('url: look-alike hyphen domain flagged', () => {
const f = E.analyzeUrls('login http://northbank-secure-login.com/verify');
assert(f.some(x => /look-alike/i.test(x.title)));
assert(f.some(x => /http/i.test(x.title)));
});
t('url: raw IP flagged', () => {
const f = E.analyzeUrls('pay http://192.168.10.5/pay');
assert(f.some(x => /IP/.test(x.title)));
});
t('url: clean official link has no findings', () => {
assert.strictEqual(E.analyzeUrls('see https://www.northbank.example/statements').length, 0);
});
t('contributions explain the score (top token is scammy)', () => {
const a = E.analyze(model, 'Congratulations! You have won a gift card. Claim your prize now: https://shopmart-prize-claim.click/win');
assert(a.contributions.length > 0 && a.contributions[0].weight > 0);
});
t('feedback retraining moves the score', () => {
const m2 = new E.NaiveBayes().train(CORPUS_TRAIN);
const msg = 'Your library book is due back on Monday.';
const before = E.analyze(m2, msg).probability;
for (let i = 0; i < 5; i++) m2.trainOne(msg, 'scam');
assert(E.analyze(m2, msg).probability > before);
});
t('held-out evaluation meets the published bar', () => {
const ev = E.evaluate(model, CORPUS_TEST);
console.log(' held-out:', JSON.stringify(ev));
assert(ev.accuracy >= 0.9, ev.accuracy);
assert(ev.recall >= 0.95, ev.recall);
});
t('corpus is balanced enough', () => {
const scam = CORPUS_TRAIN.filter(d => d.label === 'scam').length;
assert(Math.abs(scam - (CORPUS_TRAIN.length - scam)) <= 12);
});

t('co.jp official link is not a subdomain trick', () => {
  const a = E.analyze(model, '【ヤマト運輸】お荷物をお届け予定です。追跡はこちら https://www.yamato.co.jp/track');
  assert(a.probability < 0.5, a.probability);
  assert(!a.urlFindings.some(f => /subdomain/i.test(f.title)));
});
t('@ in path is not flagged, @ in authority is', () => {
  assert(!E.analyzeUrls('see https://example.com/user@host/page').some(f => f.title.includes('@')));
  assert(E.analyzeUrls('go https://example.com@evil-site.xyz/').some(f => f.title.includes('@')));
});
t('www.shortener and bare-domain scam link are analysed', () => {
  assert(E.analyzeUrls('x https://www.bit.ly/abc').some(f => /shortener/i.test(f.title)));
  assert(E.analyzeUrls('pay at parcelpost-track.net/pay').length > 0);
});
t('repeated same link does not stack findings', () => {
  const f = E.analyzeUrls('https://bit.ly/a https://bit.ly/a https://bit.ly/a');
  assert.strictEqual(f.filter(x => /shortener/i.test(x.title)).length, 1);
});
t('dilution padding cannot wash out a scam core', () => {
  const pad = 'thank you for visiting our library reading room opening hours monday tuesday wednesday book club meeting lunch station umbrella birthday homework textbook chapter exercises '.repeat(2);
  const a = E.analyze(model, 'verify password account suspended ' + pad);
  assert(a.probability > 0.45, a.probability);
});
t('category guesser uses word boundaries', () => {
  assert.strictEqual(E.guessCategory('I learn wonderful cardboard crafts'), null);
});
t('ML beats keyword baseline on held-out set', () => {
  assert(E.evaluate(model, CORPUS_TEST).accuracy > E.evaluateBaseline(CORPUS_TEST).accuracy + 0.15);
});

console.log(`\n${passed} tests passed`);

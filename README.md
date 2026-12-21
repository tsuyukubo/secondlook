# SecondLook

**Before you tap, take a second look.**

Scam texts work by borrowing urgency: your parcel is held, your account is
frozen, your child lost their phone. SecondLook is a pause button. Paste the
suspicious message and a small machine-learning model — trained and running
entirely in your browser — weighs the wording and the link, shows you exactly
which words and link tricks drove the verdict, and tells you the safe next step.

Built for **ForgeHacks December 2026** (AI + Cybersecurity track) during the
hackathon window (20–27 Dec 2026). No build step, no server, no API keys:
open `index.html` and everything runs locally. Pasted messages never leave
the page.

## What it does

1. **Check** — paste a message in English or Japanese (or tap a sample).
   You get a scam-risk score, a plain-language verdict, and the scam family
   it most resembles (delivery, bank, account security, prize/refund,
   job/investment, family emergency, bill/utility).
2. **See the evidence** — the words that pushed the score up are highlighted
   in the message itself, with their numeric weights. Link tricks are named
   individually: shorteners, look-alike domains, brand names buried in
   subdomains, punycode, raw IP hosts, plain-http links, `@` disguises.
3. **Act safely** — category-specific next steps ("call the number you
   already know", "open the official app yourself", …), Japanese guidance
   when the message is Japanese, and an "Already tapped or paid?" recovery
   checklist for the worst moment.
4. **Teach it** — mark a message as scam or legit and the model retrains
   on your device (`localStorage` only, deletable in one tap).

## The model

- Multinomial **Naive Bayes** over English word tokens, Japanese character
  bigrams, urgency/link markers, and namespaced link words (`url_verify`
  vs `url_track`), with stopwords removed, repetition damping, and per-side
  contribution caps so keyword stuffing or dilution padding cannot dominate.
- Deterministic **URL-structure features** add log-odds on top; the combined
  score is squashed and capped away from 0%/100% absolutes.
- Training corpus: 239 synthetic messages written from public scam patterns
  (no real people's messages), generated reproducibly by
  `tools/gen_corpus.py`.

## Measured, not promised

The page scores itself live on 102 held-out messages written in *different
phrasing* from the training templates:

- **98.0% accuracy** · **100% of scams caught** (48/48) ·
  **96.0% precision** · 2 false alarms (52 of 54 legitimate messages passed)
- A hand-written keyword-rules baseline scores **67.6%** on the same set —
  the learned model is doing real work, not just matching a word list.
- By language: English 98.8% (81 messages), Japanese 95.2% (21 messages).
  Train and test link pools are disjoint, so scam domains cannot be memorised.

Honest limits: the corpus is synthetic and written for this project, so
these numbers measure generalisation to unseen phrasing — real-world
performance remains untested. SecondLook is a pause button, not a guarantee — when in doubt, contact
the organisation through a channel you already trust.

## Run / test

```sh
open index.html            # or serve the folder with any static server
node tests/engine.test.js  # 24 engine tests
python3 tools/gen_corpus.py  # regenerate data.js (fixed seed)
```

## AI disclosure

This project was built with the help of Muse (Meta's AI assistant) as an AI
coding tool, as permitted by the ForgeHacks rules: ideation support, code,
corpus generation, tests, demo recording, and documentation. The model,
evaluation, and design decisions are described above and in the code.

## Licence

MIT. Icons: [Lucide](https://lucide.dev) (ISC, see `vendor/LICENSE-lucide.txt`).

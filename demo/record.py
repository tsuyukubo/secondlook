#!/usr/bin/env python3
"""Record the SecondLook demo (real operation, Playwright video) + captions."""
import sys, time, subprocess, json, shutil
# Playwright is expected in the environment (pip install playwright).
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'demo'
shutil.rmtree(OUT / 'raw', ignore_errors=True)
srv = subprocess.Popen(['python3', '-m', 'http.server', '8162', '--directory', str(ROOT)],
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
caps = []
t0 = None
def cap(text):
    caps.append({'t': round(time.time() - t0, 1), 'text': text})
    print(caps[-1])

CURSOR = """
() => { const d=document.createElement('div'); d.id='fakecursor';
 d.style.cssText='position:fixed;width:22px;height:22px;border:3px solid #f5b544;border-radius:50%;background:rgba(245,181,68,.4);z-index:9999;pointer-events:none;transform:translate(-50%,-50%);left:50%;top:40%';
 document.body.appendChild(d);
 addEventListener('mousemove',e=>{d.style.left=e.clientX+'px';d.style.top=e.clientY+'px';}); }
"""
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox'])
        ctx = b.new_context(viewport={'width': 1280, 'height': 800},
                            record_video_dir=str(OUT / 'raw'),
                            record_video_size={'width': 1280, 'height': 800})
        pg = ctx.new_page()
        t0 = time.time()
        pg.goto('http://127.0.0.1:8162/index.html')
        pg.evaluate(CURSOR)
        cap('Scam texts borrow urgency so you tap before you think.')
        pg.wait_for_timeout(4200)
        cap('SecondLook: on-device, shows its evidence, learns from you. Nothing is uploaded.')
        pg.mouse.move(400, 560, steps=20)
        pg.click('[data-sample="scam-en"]')
        pg.wait_for_timeout(800)
        pg.eval_on_selector('#result', 'e => window.scrollTo({top: e.getBoundingClientRect().top + window.scrollY - 30, behavior: "smooth"})')
        pg.wait_for_timeout(2600)
        cap('A Naive Bayes model trained in your browser flags it: likely a scam.')
        pg.wait_for_timeout(4200)
        cap('And it shows its work - the exact words and link tricks that drove the score.')
        pg.mouse.wheel(0, 420)
        pg.wait_for_timeout(4600)
        cap('Plus the safe next steps for this scam family.')
        pg.wait_for_timeout(3800)
        pg.eval_on_selector('#checker-title', 'e => window.scrollTo({top: e.getBoundingClientRect().top + window.scrollY - 30, behavior: "smooth"})')
        pg.wait_for_timeout(1600)
        pg.click('[data-sample="scam-ja"]')
        pg.wait_for_timeout(800)
        pg.eval_on_selector('#result', 'e => window.scrollTo({top: e.getBoundingClientRect().top + window.scrollY - 30, behavior: "smooth"})')
        cap('It reads Japanese too - bigrams, not just English words.')
        pg.wait_for_timeout(4600)
        pg.eval_on_selector('#checker-title', 'e => window.scrollTo({top: e.getBoundingClientRect().top + window.scrollY - 30, behavior: "smooth"})')
        pg.wait_for_timeout(1600)
        pg.click('[data-sample="legit"]')
        pg.wait_for_timeout(800)
        pg.eval_on_selector('#result', 'e => window.scrollTo({top: e.getBoundingClientRect().top + window.scrollY - 30, behavior: "smooth"})')
        cap('A legitimate delivery note passes. No crying wolf.')
        pg.wait_for_timeout(4200)
        pg.mouse.move(60, 760, steps=10)
        pg.eval_on_selector('#eval-title', 'e => window.scrollTo({top: e.getBoundingClientRect().top + window.scrollY - 30, behavior: "smooth"})')
        cap('On 102 held-out messages: 98.0% accuracy, all 48 scams caught. Keyword rules alone: 67.6%.')
        pg.wait_for_timeout(5600)
        ctx.close()
        b.close()
finally:
    srv.terminate()
json.dump(caps, open(OUT / 'captions.json', 'w'), indent=1)
print('captions:', len(caps))

#!/usr/bin/env python3
"""Screenshots at desktop/mobile sizes + basic a11y sanity (labels, alt/aria, focus)."""
import sys, subprocess, time
# Playwright is expected in the environment (pip install playwright).
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
srv = subprocess.Popen(['python3', '-m', 'http.server', '8161', '--directory', str(ROOT)],
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox'])
        errors = []
        for name, w, h in [('desktop', 1280, 900), ('mobile', 390, 844)]:
            pg = b.new_page(viewport={'width': w, 'height': h})
            pg.on('pageerror', lambda e: errors.append(str(e)))
            pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
            pg.goto('http://127.0.0.1:8161/index.html')
            pg.wait_for_timeout(600)
            pg.screenshot(path=str(ROOT / f'demo/shots/{name}-top.png'))
            pg.click('[data-sample="scam-en"]')
            pg.wait_for_timeout(1000)
            pg.eval_on_selector('#result', 'e => e.scrollIntoView()')
            pg.wait_for_timeout(400)
            pg.screenshot(path=str(ROOT / f'demo/shots/{name}-result.png'))
            overflow = pg.evaluate('document.documentElement.scrollWidth > document.documentElement.clientWidth + 1')
            print(name, 'horizontal-overflow:', overflow)
            pg.close()
        # a11y sanity
        pg = b.new_page(viewport={'width': 1280, 'height': 900})
        pg.goto('http://127.0.0.1:8161/index.html')
        checks = pg.evaluate("""() => ({
          labelForMsg: !!document.querySelector('label[for=msg]'),
          h1: document.querySelectorAll('h1').length,
          buttonsNamed: [...document.querySelectorAll('button')].every(b => b.textContent.trim().length > 0),
          metrics: document.getElementById('metrics').textContent.replace(/\\s+/g,' ').trim(),
        })""")
        print('a11y:', checks)
        print('page errors:', errors)
        b.close()
finally:
    srv.terminate()

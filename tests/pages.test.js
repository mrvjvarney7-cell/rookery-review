import { test, assert } from './harness.js';
import { BOARD_THEMES } from '../js/look/themes.js';
import { BACKDROPS } from '../js/look/backdrops.js';
import { SETTING_DEFAULTS } from '../js/look/settings.js';
import { CLASS_LABELS, CLASS_COLORS, icon } from '../js/look/icons.js';
import { SESSION_KEY } from '../js/ui/session.js';
import { CLASSES, CLASS_PHRASE, SUMMARY_CLASSES, CLASS_MEANING } from '../js/review/classes.js';

const PAGES = ['index.html', 'credits.html', 'privacy.html', 'terms.html', 'engine.html'];
const load = async (page) => new DOMParser().parseFromString(
  await (await fetch(new URL(`../${page}`, import.meta.url), { cache: 'reload' })).text(), 'text/html');

test('pages: images have alt text, fields and buttons have names, own links work', async () => {
  for (const page of PAGES) {
    const doc = await load(page);
    assert(doc.documentElement.lang === 'en' && doc.title, `${page}: language and title`);
    for (const img of doc.querySelectorAll('img')) assert(img.hasAttribute('alt'), `${page}: image without alt`);
    for (const f of doc.querySelectorAll('input, select, textarea')) {
      assert(f.getAttribute('aria-label') || f.closest('label') || doc.querySelector(`label[for="${f.id}"]`), `${page}: ${f.id} has no label`);
    }
    for (const b of doc.querySelectorAll('button')) assert(b.getAttribute('aria-label') || b.textContent.trim(), `${page}: ${b.id} has no name`);
    for (const a of doc.querySelectorAll('a[href]')) {
      const href = a.getAttribute('href');
      if (/^https?:|^#/.test(href)) continue;
      const r = await fetch(new URL(`../${href}`, import.meta.url), { method: 'HEAD' });
      assert(r.ok, `${page}: broken link ${href}`);
    }
  }
}, { timeout: 30000 });

test('pages: the privacy page names what the site saves', async () => {
  const text = (await load('privacy.html')).body.textContent;
  for (const key of ['rookery-review-theme', 'rookery-review-sound', SESSION_KEY]) assert(text.includes(key), key);
  assert(Object.keys(SETTING_DEFAULTS).join() === 'board,set,app,backdrop,reactions,sound,voice,speaker,shortcuts', 'a new setting: update privacy.html');
  assert(Object.keys(BOARD_THEMES).length > 0);
});

test('look: every background is drawn, and nothing is fetched for it', async () => {
  assert(BACKDROPS[SETTING_DEFAULTS.backdrop].css === 'none', 'plain unless chosen');
  for (const [key, { name, css }] of Object.entries(BACKDROPS)) {
    assert(name && (key === 'plain' || CSS.supports('background', css)), key);
    for (const [, url] of css.matchAll(/url\("([^"]+)"\)/g)) {
      assert(url.startsWith('data:image/svg+xml,'), key);
      const img = new Image();
      img.src = url;
      await img.decode();
    }
  }
});

test('look: the default board exists, and every move class has a label, phrase and its own badge', () => {
  assert(BOARD_THEMES[SETTING_DEFAULTS.board], 'default board');
  for (const c of CLASSES) assert(CLASS_LABELS[c] && CLASS_PHRASE[c] && icon(c).includes(CLASS_COLORS[c]), c);
  for (const c of SUMMARY_CLASSES) assert(CLASS_MEANING[c], `${c}: no meaning for the key`);
  assert(new Set(CLASSES.map((c) => icon(c))).size === CLASSES.length, 'badges differ');
});

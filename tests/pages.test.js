import { test, assert } from './harness.js';
import { BOARD_THEMES } from '../js/look/themes.js';
import { SETTING_DEFAULTS } from '../js/look/settings.js';

const PAGES = ['index.html', 'credits.html', 'privacy.html', 'terms.html'];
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
  for (const key of ['rookery-review-theme', 'rookery-review-sound']) assert(text.includes(key), key);
  assert(Object.keys(SETTING_DEFAULTS).join() === 'board,set,app,reactions,sound,shortcuts', 'a new setting: update privacy.html');
  assert(Object.keys(BOARD_THEMES).length > 0);
});

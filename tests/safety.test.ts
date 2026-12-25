import { test } from 'node:test';
import assert from 'node:assert/strict';
import { safeLink } from '../src/lib/links';
import { limit, pageRules, safeRecipe } from '../server/safety';
import { isPublicIp, publicLookup } from '../server/web';
import { findPageRecipe, htmlToText, pageHead } from '../server/recipePage';
import type { Recipe } from '../src/types';

test('only normal web links are kept', () => {
  assert.equal(safeLink(' https://example.com/a '), 'https://example.com/a');
  for (const bad of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', ' java\nscript:alert(1)', 'data:text/html,hi', '//evil.example', undefined, 5]) assert.equal(safeLink(bad), '');
});

test('a saved recipe loses dangerous links and photos, and keeps everything else', () => {
  const ok = { id: 'a', title: 'Adobo', link: 'https://youtu.be/x', photos: ['/api/photos/1', 'https://i.example/a.jpg', 'data:image/png;base64,AA=='], sources: [{ kind: 'page', label: 'x', url: 'https://x.example' }], notes: 'hi' } as unknown as Recipe;
  assert.deepEqual(safeRecipe(ok), ok);
  const r = safeRecipe({ ...ok, link: 'javascript:1', photos: ['data:image/svg+xml;base64,AA==', 'javascript:1', '//evil.example/a.png'], sources: [{ kind: 'page', label: 'x', url: 'javascript:1' }] });
  assert.deepEqual([r.link, r.photos, r.sources, r.notes], ['', [], [{ kind: 'page', label: 'x' }], 'hi']);
});

test('a limit stops at its number, for each name separately', () => {
  const l = limit(2, 1);
  l.add('a');
  assert.equal(l.full('a'), false);
  l.add('a');
  assert.deepEqual([l.full('a'), l.full('b')], [true, false]);
  l.clear('a');
  assert.equal(l.full('a'), false);
});

test('the page may only run its own scripts', () => {
  const rules = pageRules('<script>one()</script><script type="module" src="/a.js"></script>');
  assert.match(rules, /script-src 'self' 'sha256-[\w+/=]+';/);
  assert.doesNotMatch(rules, /unsafe/);
  assert.equal(pageRules('<script>\r\none()\r\n</script>'), pageRules('<script>\none()\n</script>'));
});

test('private addresses are refused, however they are written', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::', '::1', '::ffff:127.0.0.1', '::7f00:1', 'fc00::1', 'fe80::1', 'fec0::1', 'ff02::1', '64:ff9b::7f00:1', '2002:7f00:1::', '2001:0:1::', 'x']) assert.equal(isPublicIp(ip), false, ip);
  for (const ip of ['93.184.216.34', '2606:4700::1111', '2a00:1450:4001::1']) assert.equal(isPublicIp(ip), true, ip);
});

test('the address is checked again when connecting', async () => {
  const err = await new Promise((done) => publicLookup('localhost', { all: true }, (e) => done(e)));
  assert.match(String(err), /Not a public web address/);
});

test('a trick page can’t freeze the server', () => {
  const big = (s: string) => s.repeat(Math.ceil(3_000_000 / s.length));
  for (const bit of ['<', '<!--', '<nav>', '<nav ', '<p ', '<a ', '<br', '</', '<script', '<script type="application/ld+json">', '<script type="application/ld+json"', '<title', '<meta ', '<meta property="og:image" ', '&', '&#x', '&a', ' ', '-', '<svg></nav>']) {
    const page = big(bit);
    const t = performance.now();
    htmlToText(page);
    findPageRecipe(page);
    pageHead(page);
    const ms = performance.now() - t;
    assert.ok(ms < 3000, `${bit} took ${Math.round(ms)} ms`);
  }
});

test('page title and picture', () => {
  const head = pageHead('<head><title data-x="1">Fish &amp; chips | Site</title><meta charset="utf-8"><meta property="og:image" content="https://x.example/a.jpg?a=1&amp;b=2"></head>');
  assert.deepEqual(head, { title: 'Fish & chips | Site', image: 'https://x.example/a.jpg?a=1&b=2' });
});

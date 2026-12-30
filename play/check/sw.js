// The offline check's helper: the game's own helper, word for word (tools/build-looks.js puts it under this), against a pretend site that play/check.html steers by message.
const MODE = 'ghost-ruler-checkmode', realFetch = self.fetch.bind(self), T = new TextEncoder();
const mode = async () => { const r = await (await caches.open(MODE)).match('https://mode.test/'); return r ? r.json() : { stamp: 'aaaaaaaaaa', up: 1 }; };
const pretend = (s, note) => `<!doctype html><meta charset="utf-8"><meta name="keep52" content="../logo.webp?check"><body style="font:16px sans-serif;background:#120e33;color:#fff"><img src="../logo.webp?check" width="60"><p>Version ${s}</p><script>window.__BUILD="${s}";/*${'.'.repeat(200000)}*/</script>\n<!--whole ${s}-->\n`;
self.fetch = async (u, o) => {
  const at = typeof u === 'string' ? u : u.url, m = await mode(); if (!m.up) throw new TypeError('no signal (pretend)');
  if (/build\.txt/.test(at)) { if (m.slow) await new Promise(r => setTimeout(r, 6000)); return new Response(m.stamp); }
  if (/\/check\/(index\.html)?(\?|$)/.test(at)) { const t = pretend(m.stamp), h = { headers: { 'content-type': 'text/html; charset=utf-8' } }; if (m.cut) return new Response(t.slice(0, 90000), h); if (m.breaks) { let n = 0; return new Response(new ReadableStream({ pull(c) { if (n++) c.error(new TypeError('broke off (pretend)')); else c.enqueue(T.encode(t.slice(0, 90000))); } }), h); } return new Response(t, h); }
  return realFetch(u, o);
};
self.addEventListener('message', e => { if (e.data && e.data.mode) e.waitUntil((async () => { await (await caches.open(MODE)).put('https://mode.test/', new Response(JSON.stringify(e.data.mode))); if (e.data.heal) await (await caches.open('ghost-ruler-check-1')).delete(new URL('kept-broke', self.registration.scope).href); e.ports[0].postMessage(1); })()); });
// Ghost Ruler with no signal (Dec 30): the page's helper (a service worker). It keeps ONE whole, checked copy of the game on the phone and does as little as it can.
// tools/build-looks.js makes two of it: play/sw.js for the friends' page and versions/ghost-ruler-looks.sw.js for the test page. Each looks after its own page and leaves every other
// address on the site alone. HOW IT DECIDES (tools/test-offline52.mjs plays all of it):
//   opening the page   it asks which version is the newest (a file of ten letters, 2.5 seconds at most).
//                        the one that's kept, or no answer (no signal): the kept copy opens
//                        a newer one: that one comes from the network, on its way the page reads it as always, and a second copy is kept once it's whole
//                        a newer one that doesn't come, or came broken a moment ago: the kept copy opens
//   keeping            the whole text first, then its marks (version at the front, the same version in the very last line), then every picture and letter shape it needs; only
//                      then does it take the old copy's place, in one step. Anything missing: the old copy stays
//   a way out          the page itself checks too (src/s1/fresh.js), and can send this helper away (offline52.js). play/offline.txt set to "off" sends it away on every phone
/* global __ME */
const ME = {"name":"check","page":"./","at":["./","./index.html"],"build":"../versions/ghost-ruler-looks.build.txt"}, BOX = `ghost-ruler-${ME.name}-1`, MINE = new RegExp(`^ghost-ruler-${ME.name}-`), here = p => new URL(p, self.registration.scope).href;
const KEPT = here('kept-page'), BROKE = here('kept-broke'), WAIT = 2500, SLOW = 8000, SORE = 120000;
const box = () => caches.open(BOX), stampOf = r => r.headers.get('x-stamp');
const within = (p, ms) => new Promise((ok, no) => { const t = setTimeout(() => no(new Error('too slow')), ms); p.then(v => { clearTimeout(t); ok(v); }, e => { clearTimeout(t); no(e); }); });

async function newest() {
  if (self.navigator && self.navigator.onLine === false) return null;
  try { const r = await within(fetch(here(ME.build) + '?t=' + Date.now(), { cache: 'no-store' }), WAIT); if (!r.ok) return null; const s = (await within(r.text(), WAIT)).trim(); return /^[0-9a-f]{10}$/.test(s) ? s : null; } catch { return null; }
}
// the version of a whole page, or null when it's cut off, or isn't the game at all (a hotel's sign-in page)
function whole(text) { const a = /window\.__BUILD="([0-9a-f]{10})"/.exec(text), b = /<!--whole ([0-9a-f]{10})-->\s*$/.exec(text); return a && b && a[1] === b[1] ? a[1] : null; }
const needs = text => { const m = /<meta name="keep52" content="([^"]*)">/.exec(text); return m ? m[1].split(' ').filter(Boolean).map(u => new URL(u, here(ME.page)).href) : []; };

async function keep(res, want) {
  const text = await res.text(), stamp = whole(text), b = await box(); if (!stamp || (want && stamp !== want)) throw new Error(stamp ? 'another version than asked for' : 'not whole');
  const list = needs(text); for (const u of list) if (!(await b.match(u))) { const r = await fetch(u, { cache: 'no-store' }); if (!r.ok) throw new Error('missing: ' + u); await b.put(u, r); }
  await b.put(KEPT, new Response(text, { headers: { 'content-type': 'text/html; charset=utf-8', 'x-stamp': stamp } })); // the one step
  for (const q of await b.keys()) if (q.url !== KEPT && !list.includes(q.url)) await b.delete(q); // what only the last version needed
  return stamp;
}
const sore = async stamp => { try { await (await box()).put(BROKE, new Response(stamp, { headers: { 'x-at': String(Date.now()) } })); } catch { /* full: it is tried again at the next opening */ } };

async function open(e) {
  let kept = null, b = null; try { b = await box(); kept = await b.match(KEPT); } catch { /* the phone's storage is shut */ }
  if (!kept) return fetch(e.request); // nothing to fall back on: as without a helper
  if (new URL(e.request.url).searchParams.has('kept')) return kept; // the page asks for it: the new one broke off on its way
  const want = await newest(); if (!want || want === stampOf(kept)) return kept;
  const bad = await b.match(BROKE); if (bad && (await bad.text()) === want && Date.now() - Number(bad.headers.get('x-at')) < SORE) return kept;
  try {
    const r = await within(fetch(here(ME.page) + '?v=' + want, { cache: 'no-store' }), SLOW); if (!r.ok) return kept;
    e.waitUntil(keep(r.clone(), want).catch(() => sore(want))); return r;
  } catch { return kept; }
}

self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil((async () => { const kept = await (await box()).match(KEPT), want = kept ? await newest() : null; if (kept && (!want || want === stampOf(kept))) return; try { await keep(await fetch(here(ME.page), want ? { cache: 'no-store' } : {})); } catch (x) { if (!kept) throw x; } })()); });
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (MINE.test(k) && k !== BOX) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url); if (q.method !== 'GET' || u.origin !== self.location.origin) return;
  if (q.mode === 'navigate') { if (ME.at.some(p => here(p) === u.origin + u.pathname)) e.respondWith(open(e)); return; }
  if (u.search && /\/play\//.test(u.pathname)) e.respondWith((async () => { try { const r = await (await box()).match(u.href); if (r) return r; } catch { /* from the network then */ } return fetch(q); })()); // a picture or a letter shape: its address has its own fingerprint, so a kept one is never old
});
self.addEventListener('message', e => { if (e.data && e.data.ask === 'kept' && e.ports[0]) e.waitUntil((async () => { let s = null; try { const r = await (await box()).match(KEPT); s = r && stampOf(r); } catch { /* shut */ } e.ports[0].postMessage({ kept: s }); })()); });

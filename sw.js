// Entre Lágrimas: funciona sem internet depois da primeira visita.
// Ao mudar algo no app, aumente a versão abaixo para os aparelhos baixarem a nova.
const V = 'el-v12';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest',
  'fonts/fraunces.woff2', 'fonts/nunito-sans.woff2',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
  // SOS (Impacto): sempre disponível, mesmo offline
  'audio/1-acolher.mp3', 'audio/2-sentir.mp3', 'audio/3-organizar.mp3', 'audio/4-orar.mp3',
  'audio/inspire.mp3', 'audio/segure.mp3', 'audio/solte.mp3', 'audio/fundo.mp3'
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== V + '-media').map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== location.origin) return;
  if (u.pathname.endsWith('.mp4')) return; // vídeos: direto da rede
  if (r.headers.has('range') && u.pathname.includes('/audio/')) { e.respondWith(audioRange(r)); return; }
  if (r.headers.has('range')) return;
  if (r.mode === 'navigate') {
    // página: tenta a rede (para pegar atualizações), senão usa a cópia guardada
    e.respondWith(fetch(r).then(res => { const c = res.clone(); caches.open(V).then(x => x.put('index.html', c)); return res; })
      .catch(() => caches.match('index.html')));
    return;
  }
  if (u.pathname.includes('/audio/') || /\.(jpg|png|woff2)$/.test(u.pathname)) {
    // áudios e imagens: guarda depois do primeiro uso
    e.respondWith(caches.match(r).then(hit => hit || fetch(r).then(res => {
      if (res.ok && res.status === 200) { const c = res.clone(); caches.open(V + '-media').then(x => x.put(r, c)); }
      return res;
    })));
    return;
  }
  e.respondWith(caches.match(r).then(hit => hit || fetch(r)));
});

// O navegador pede áudio em pedaços (Range). Servimos do que está guardado; se ainda não estiver, baixa inteiro e guarda.
async function audioRange(r) {
  const key = new Request(r.url);
  let full = await caches.match(key);
  if (!full) {
    try {
      const res = await fetch(key);
      if (!res.ok || res.status !== 200) return fetch(r);
      await (await caches.open(V + '-media')).put(key, res.clone());
      full = res;
    } catch (err) { return Response.error(); }
  }
  const buf = await full.arrayBuffer();
  const m = /bytes=(\d*)-(\d*)/.exec(r.headers.get('range') || '');
  const size = buf.byteLength;
  let a = m && m[1] ? +m[1] : 0, b = m && m[2] ? +m[2] : size - 1;
  if (b >= size) b = size - 1;
  return new Response(buf.slice(a, b + 1), { status: 206, headers: {
    'Content-Type': full.headers.get('Content-Type') || 'audio/mpeg',
    'Content-Range': `bytes ${a}-${b}/${size}`, 'Content-Length': String(b - a + 1), 'Accept-Ranges': 'bytes' } });
}

// Entre Lágrimas: funciona sem internet depois da primeira visita.
// Ao mudar algo no app, aumente a versão abaixo para os aparelhos baixarem a nova.
const V = 'el-v13';
// Vídeos, áudios, imagens e Bíblia: não muda com a versão, para ninguém ter de baixar tudo de novo.
// Se trocar o conteúdo de um desses arquivos, dê a ele um nome novo.
const M = 'el-midia-1';
const BIBLIA = 'gn ex lv nm dt js jz rt 1sm 2sm 1rs 2rs 1cr 2cr ed ne et jo sl pv ec ct is jr lm ez dn os jl am ob jn mq na hc sf ag zc ml mt mc lc joao at rm 1co 2co gl ef fp cl 1ts 2ts 1tm 2tm tt fm hb tg 1pe 2pe 1jo 2jo 3jo jd ap'.split(' ').map(b => 'biblia/' + b + '.json');
const SHELL = [
  './', 'index.html', 'manifest.webmanifest',
  'fonts/fraunces.woff2', 'fonts/nunito-sans.woff2', 'fonts/literata.woff2',
  'img/manha.jpg', 'img/tarde.jpg', 'img/ocaso.jpg', 'img/noite.jpg',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
  // SOS (Impacto): sempre disponível, mesmo offline
  'audio/1-acolher.mp3', 'audio/2-sentir.mp3', 'audio/3-organizar.mp3', 'audio/4-orar.mp3',
  'audio/inspire.mp3', 'audio/segure.mp3', 'audio/solte.mp3', 'audio/fundo.mp3'
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
  // a Bíblia vem junto; se algum livro falhar, ele é guardado quando a pessoa abrir
  e.waitUntil(caches.open(M).then(c => Promise.allSettled(BIBLIA.map(async b => { if (!await c.match(b)) await c.add(b); }))));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== M).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== location.origin) return;
  if (u.pathname.endsWith('.mp4')) { e.respondWith(video(r)); return; }
  if (r.headers.has('range') && u.pathname.includes('/audio/')) { e.respondWith(audioRange(r)); return; }
  if (r.headers.has('range')) return;
  if (r.mode === 'navigate') {
    // página: tenta a rede (para pegar atualizações), senão usa a cópia guardada
    e.respondWith(fetch(r).then(res => { const c = res.clone(); caches.open(V).then(x => x.put('index.html', c)); return res; })
      .catch(() => caches.match('index.html')));
    return;
  }
  if (u.pathname.includes('/audio/') || u.pathname.includes('/biblia/') || /\.(jpg|png|woff2)$/.test(u.pathname)) {
    // áudios e imagens: guarda depois do primeiro uso
    e.respondWith(caches.match(r).then(hit => hit || fetch(r).then(res => {
      if (res.ok && res.status === 200) { const c = res.clone(); caches.open(M).then(x => x.put(r, c)); }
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
      await (await caches.open(M)).put(key, res.clone());
      full = res;
    } catch (err) { return Response.error(); }
  }
  return pedaco(r, full);
}
// vídeo: da cópia baixada em "Usar sem internet"; sem ela, direto da rede
async function video(r) {
  const full = await caches.match(new Request(r.url));
  return full ? pedaco(r, full) : fetch(r);
}
async function pedaco(r, full) {
  if (!r.headers.has('range')) return full;
  const b = await full.blob(), size = b.size, m = /bytes=(\d*)-(\d*)/.exec(r.headers.get('range'));
  const type = full.headers.get('Content-Type') || (r.url.endsWith('.mp4') ? 'video/mp4' : 'audio/mpeg');
  let a = m && m[1] ? +m[1] : 0, z = m && m[2] ? +m[2] : size - 1;
  if (m && !m[1] && m[2]) { a = Math.max(0, size - m[2]); z = size - 1; } // "últimos N bytes"
  if (z >= size) z = size - 1;
  return new Response(b.slice(a, z + 1, type), { status: 206, headers: {
    'Content-Type': type, 'Content-Range': `bytes ${a}-${z}/${size}`, 'Content-Length': String(z - a + 1), 'Accept-Ranges': 'bytes' } });
}

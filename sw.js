// BASE FORTE · guarda os arquivos do app para abrir rápido e funcionar com internet fraca.
const V = 'bf-v1';
const ARQ = ['./', 'index.html', 'real.js', 'config.js', 'foods.json', 'logo.png', 'icon-192.png', 'manifest.webmanifest'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(ARQ)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || /supabase\.co$/.test(u.hostname) || u.pathname.includes('/functions/')) return;
  // arquivos do app: rede primeiro (sempre a versão nova), cache se estiver sem internet
  e.respondWith(fetch(e.request).then(r => { if (r.ok && (u.origin === location.origin || /jsdelivr|cdnjs/.test(u.hostname))) { const c = r.clone(); caches.open(V).then(ca => ca.put(e.request, c)); } return r; }).catch(() => caches.match(e.request).then(r => r || caches.match('index.html'))));
});

/* Balcão · service worker
   Serve para duas coisas: o celular poder instalar o Balcão como app (ícone na tela inicial)
   e abrir uma tela mesmo sem internet.
   Sempre busca a versão mais nova na rede. A cópia guardada só é usada quando a rede falha,
   então cada publicação na Vercel aparece na hora, como antes.
   Só cuida dos arquivos do próprio site: login, Supabase e bibliotecas passam direto. */
const CACHE = "balcao-v1";
const BASE = ["./", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BASE)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method !== "GET" || new URL(r.url).origin !== self.location.origin) return;
  const chave = r.mode === "navigate" ? "./" : r;
  e.respondWith(
    fetch(r).then((res) => {
      if (res.ok && res.type === "basic"){ const copia = res.clone(); caches.open(CACHE).then((c) => c.put(chave, copia)).catch(() => {}); }
      return res;
    }).catch(() => caches.match(chave, {ignoreSearch:true}).then((c) => c || Response.error()))
  );
});

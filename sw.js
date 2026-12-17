// Guarda os arquivos do app para abrir sem internet.
const CACHE = 'app-plantoes-v21';
const ARQUIVOS = [
  './', './index.html', './manifest.webmanifest', './css/app.css',
  './js/app.js', './js/ui.js', './js/util.js', './js/store.js', './js/calculos.js', './js/regras.js', './js/recorrencia.js', './js/feriados.js', './js/exportar.js', './js/config.js', './js/sincronia.js', './js/nuvem.js',
  './js/views/calendario.js', './js/views/dia.js', './js/views/plantao.js', './js/views/recebimentos.js', './js/views/calotes.js',
  './js/views/servicos.js', './js/views/servico.js', './js/views/ajustes.js', './js/views/inicio.js',
  './fonts/inter-latin-400-normal.woff2', './fonts/inter-latin-500-normal.woff2', './fonts/inter-latin-600-normal.woff2', './fonts/inter-latin-700-normal.woff2',
  './fonts/jetbrains-mono-latin-400-normal.woff2', './fonts/jetbrains-mono-latin-500-normal.woff2', './fonts/jetbrains-mono-latin-600-normal.woff2', './fonts/jetbrains-mono-latin-700-normal.woff2',
  './icons/icone.svg', './icons/icone-192.png', './icons/icone-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// Rede primeiro (para pegar atualizações); sem internet, usa a cópia guardada.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })
      .then((r) => {
        // Só guarda respostas boas. Se o site sair do ar (404, 5xx), usa a cópia guardada.
        if (!r.ok) return caches.match(e.request).then((g) => g || r);
        const copia = r.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copia));
        return r;
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('./index.html'))),
  );
});

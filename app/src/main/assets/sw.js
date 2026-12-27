// Guarda o aplicativo no iPhone para abrir sem internet. A troca de versão espera o toque em "Atualizar".
const VERSAO = "0";
const NOME = "checklist-" + VERSAO;
const ARQ = ["index.html", "app.css", "versao.js", "config.js", "dados.js", "app.js", "manifest.webmanifest", "icone.png"];
self.addEventListener("install", e => e.waitUntil(caches.open(NOME).then(async c => {
  await c.addAll(ARQ.map(a => new Request(a, { cache: "reload" })));
  await c.add("brasao.png").catch(() => {});
})));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("checklist-") && k !== NOME).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("message", e => { if (e.data === "trocar") self.skipWaiting(); });
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url), base = new URL("./", self.location).pathname;
  if (e.request.method !== "GET" || u.origin !== self.location.origin || u.search || !u.pathname.startsWith(base)) return;
  const nome = u.pathname.slice(base.length) || "index.html";
  e.respondWith(caches.open(NOME).then(c => c.match(nome)).then(r => r || fetch(e.request)));
});

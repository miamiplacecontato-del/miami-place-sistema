// Guarda a "casca" do app para abrir rápido e mesmo sem internet. Dados (/api) nunca ficam aqui.
const SHELL = "gs-shell-v548";
const ARQUIVOS = "gs-arquivos";
const FILES = ["/", "/shim.js", "/manifest.webmanifest", "/icon-180.png", "/icon-192.png", "/icon-512.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("gs-shell-") && k !== SHELL).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.pathname.startsWith("/api/")) return;
  const isFont = u.hostname === "fonts.googleapis.com" || u.hostname === "fonts.gstatic.com";
  if (u.origin !== location.origin && !isFont) return;
  // Arquivos com versão no endereço (conteúdo dos Estudos: ?v=1) e fontes não mudam: guardados no iPhone e
  // baixados uma vez só. Ficam numa caixa separada, que não é apagada quando o app atualiza.
  if (isFont || u.searchParams.has("v")) {
    e.respondWith(caches.open(ARQUIVOS).then(c => c.match(e.request).then(m => m || fetch(e.request).then(r => {
      if (r.ok || r.type === "opaque") c.put(e.request, r.clone());
      return r;
    }))));
    return;
  }
  // Rede primeiro (pega a versão nova quando eu atualizo o app); sem internet, usa a cópia guardada.
  e.respondWith(
    fetch(e.request).then(r => {
      if (r.ok || r.type === "opaque") { const copy = r.clone(); caches.open(SHELL).then(c => c.put(e.request, copy)); }
      return r;
    }).catch(() => caches.match(e.request).then(m => m || (e.request.mode === "navigate" ? caches.match("/") : Response.error())))
  );
});

// Aviso de venda: chega do servidor mesmo com o app fechado (toca o som padrão do iPhone).
// Se o app estiver aberto, ele também recebe a mensagem e toca o toque escolhido na tela Notificações.
self.addEventListener("push", e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { title: "Gerência", body: e.data ? e.data.text() : "" }; }
  e.waitUntil((async () => {
    const abertos = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    abertos.forEach(c => c.postMessage({ tipo: "aviso", aviso: d }));
    await self.registration.showNotification(d.title || "Nova venda", { body: d.body || "", tag: d.tag, renotify: true, icon: "/icon-192.png", badge: "/icon-192.png", data: { url: d.url || "/" } });
  })());
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "/";
  e.waitUntil((async () => {
    const abertos = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of abertos) { if ("focus" in c) { await c.focus(); if ("navigate" in c) c.navigate(url).catch(() => {}); return; } }
    if (self.clients.openWindow) await self.clients.openWindow(url);
  })());
});

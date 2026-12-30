// Keep authenticated content out of persistent caches on shared devices.
self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate" || event.request.method !== "GET")
    return;
  event.respondWith(
    fetch(event.request).catch(
      () =>
        new Response(
          '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline · Covo</title><main style="max-width:28rem;margin:20vh auto;padding:24px;font:18px system-ui;color:#243b31"><h1 style="font: bold 48px Georgia">You’re offline.</h1><p>Reconnect to load your private plans.</p><a style="color:#b43f1e" href="">Try again</a></main>',
          {
            headers: {
              "Content-Type": "text/html; charset=utf-8",
              "Cache-Control": "no-store",
            },
          },
        ),
    ),
  );
});

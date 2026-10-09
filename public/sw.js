self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = {};
  }
  event.waitUntil(self.registration.showNotification(payload.title || "SIPEKA Campus", {
    body: payload.body || "Ada pembaruan layanan kampus.",
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    tag: payload.tag || "sipeka-update",
    data: { url: typeof payload.url === "string" && payload.url.startsWith("/") ? payload.url : "/app/notifications" },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetPath = event.notification.data?.url || "/app/notifications";
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if ("focus" in client) {
        await client.focus();
        if ("navigate" in client) await client.navigate(targetPath);
        return;
      }
    }
    if (self.clients.openWindow) await self.clients.openWindow(targetPath);
  })());
});

/* global clients */
self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(clients.claim());
});

self.addEventListener("push", (event) => {
  let payload;
  try {
    payload = event.data?.json();
  } catch {
    // A generic visible notification also satisfies iOS's user-visible requirement.
  }
  event.waitUntil(self.registration.showNotification(payload?.title || "VDO Barber", {
    body: payload?.body || "Ouvrez votre espace administrateur.",
    icon: "/images/vdo-app-192.png",
    tag: payload?.tag,
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const target = new URL("/admin", self.location.origin).href;
    const windows = await clients.matchAll({ type: "window", includeUncontrolled: true });
    const exact = windows.find((client) => client.url === target);
    if (exact) return exact.focus();
    const admin = windows.find((client) => new URL(client.url).origin === self.location.origin &&
      new URL(client.url).pathname.startsWith("/admin/"));
    if (admin) {
      const navigated = await admin.navigate(target).catch(() => null);
      if (navigated) return navigated.focus();
    }
    return clients.openWindow(target);
  })());
});

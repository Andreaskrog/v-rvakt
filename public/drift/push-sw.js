'use strict';
// No fetch handler: this worker never caches authenticated pages or API data.
const views = new Set(['varsler', 'bestillinger', 'soknader']);
self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data?.json() || {}; } catch {}
  const view = views.has(data.view) ? data.view : 'varsler';
  event.waitUntil(self.registration.showNotification('Værvakt Drift', {
    body: typeof data.body === 'string' ? data.body.slice(0, 180) : 'Du har et nytt varsel i Drift.',
    icon: '/drift-icon-192.png',
    data: { view }
  }));
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const view = event.notification.data?.view;
  const url = new URL('/drift?visning=' + (views.has(view) ? view : 'varsler'), self.location.origin);
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({type:'window', includeUncontrolled:true});
    for (const client of windows) {
      const current = new URL(client.url);
      if (current.origin === url.origin && current.pathname === '/drift') {
        const tab = current.href === url.href ? client : await client.navigate(url.href).catch(() => null);
        if (tab) return tab.focus();
      }
    }
    return self.clients.openWindow(url.href);
  })());
});

// MyStTheme: the file vault of plugin 0.1.6 was taken out (it did not make starts faster on a phone
// and hid files the person changed by hand). A device that still has it gets this worker: it removes
// what was kept and unregisters itself; the page reloads its files from the server as before.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        for (const name of await caches.keys()) if (name.startsWith('mst-files') || name.startsWith('mst-meta')) await caches.delete(name);
        await self.registration.unregister();
    })());
});

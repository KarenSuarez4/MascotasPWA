

//APP-SHELL 

const CACHE_INMUTABLE = 'cache-inmutable';
const CACHE_STATIC = 'cache-static';
const CACHE_DYNAMIC = 'cache-dynamic';

function limpiarCache(cacheName, numeroItems, reintentos = 0) {
    if (reintentos > 5) {
        console.warn(`Límite de reintentos alcanzado al limpiar ${cacheName}`);
        return;
    }
    caches.open(cacheName).then(cache => {
        cache.keys().then(keys => {
            if (keys.length > numeroItems) {
                cache.delete(keys[0])
                    .then(() => limpiarCache(cacheName, numeroItems, reintentos + 1))
                    .catch(err => console.error(`Error al eliminar de ${cacheName}:`, err));
            }
        }).catch(err => console.error(`Error al listar claves de ${cacheName}:`, err));
    }).catch(err => console.error(`Error al abrir ${cacheName}:`, err));
}


const CACHES_VALIDOS = [CACHE_INMUTABLE, CACHE_STATIC, CACHE_DYNAMIC];

self.addEventListener('install', (e) => {
    const cacheStatic = caches.open(CACHE_STATIC).then(cache => {
        return cache.addAll([
            '/',
            '/index.html',
            '/js/app.js',
            '/favicon.ico',
            '/not-found.html',
            '/img/not-found.png',
            '/img/logo.jpg',
        ]);
    });
    const cacheInmutable = caches.open(CACHE_INMUTABLE).then(cache => {
        return cache.addAll([
            'https://cdn.jsdelivr.net/npm/bootstrap@5.3.8/dist/css/bootstrap.min.css',
            'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.0/css/all.min.css',
            'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
            'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
            'https://cdn.jsdelivr.net/npm/pouchdb@9.0.0/dist/pouchdb.min.js',
        ]);
    });
    e.waitUntil(Promise.all([cacheStatic, cacheInmutable]));
    self.skipWaiting();
});

self.addEventListener('activate', (e) => {
    e.waitUntil(
        caches.keys().then(keys =>
            Promise.all(keys
                .filter(k => !CACHES_VALIDOS.includes(k))
                .map(k => caches.delete(k))
            )
        )
    );
    self.clients.claim();
});

self.addEventListener('fetch', (e) => {
    const respuesta = caches.match(e.request).then((cachedResponse) => {
        if (cachedResponse) return cachedResponse;
        return fetch(e.request).then((networkResponse) => {
            // Solo cachear si el esquema es http o https y el método es GET
            if ((e.request.url.startsWith('http://') || e.request.url.startsWith('https://')) && e.request.method === 'GET') {
                const cloneParaCache = networkResponse.clone();
                caches.open(CACHE_DYNAMIC).then((cache) => {
                    cache.put(e.request, cloneParaCache);
                    limpiarCache(CACHE_DYNAMIC, 50);
                });
            }
            return networkResponse;
        });
    }).catch(() => {
        if (e.request.headers.get('accept') && e.request.headers.get('accept').includes('text/html')) {
            return caches.match('/not-found.html').catch(() => new Response('Página no encontrada', { status: 404 }));
        }
        if (e.request.headers.get('accept') && e.request.headers.get('accept').includes('image')) {
            return caches.match('/img/not-found.png').catch(() => new Response('Imagen no encontrada', { status: 404 }));
        }
        return new Response('Recurso no disponible', { status: 503 });
    });

    e.respondWith(respuesta);
});

self.addEventListener('push', (e) => {
    console.log('Push recibido:', e.data ? e.data.text() : 'No payload');
    if (!e.data) return;
    try {
        const data = JSON.parse(e.data.text());
        const title = data.titulo || 'Notificación';
        const options = {
            body: data.cuerpo || 'Tienes una nueva notificación.',
            icon: data.icon || '/img/logo.jpg',
            badge: data.badge || '/favicon.ico',
            vibrate: [100, 50, 100 , 50, 100],
            data: {
                url: data.url || 'https://google.com',
                id: data.usuario || Date.now()
            }
        };
        e.waitUntil(self.registration.showNotification(title, options));
    } catch (err) {
        console.error('Error al parsear datos de push:', err);
    }
});

self.addEventListener('notificationclose', (e) => {
    console.log('Notificación cerrada');
});

self.addEventListener('notificationclick', (e) => {
    e.notification.close();
    const notificacion = e.notification;
    const accion = e.action;
    console.log('Notificación clicada:', notificacion, 'Acción:', accion);
    e.waitUntil(
        clients.openWindow(e.notification.data?.url || '/')
    );
});


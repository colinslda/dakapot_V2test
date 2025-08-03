/*
 * Service Worker pour DaCapo.
 *
 * Ce fichier met en cache les ressources essentielles afin de
 * permettre une consultation hors connexion et un chargement plus
 * rapide après la première visite. Lors de la mise à jour de la
 * version, pensez à incrémenter le nom du cache.
 */

const CACHE_NAME = 'dacapo-cache-v1';

const URLS_TO_CACHE = [
  '/',
  '/index.html',
  '/styles.css',
  '/app.js',
  '/firebase-config.js',
  '/manifest.json',
  '/icons/icon-72.png',
  '/icons/icon-96.png',
  '/icons/icon-128.png',
  '/icons/icon-144.png',
  '/icons/icon-150.png',
  '/icons/icon-180.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(URLS_TO_CACHE);
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName !== CACHE_NAME) {
            return caches.delete(cacheName);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  // Ne pas intercepter les requêtes non GET
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.match(event.request).then((response) => {
      // Renvoie la réponse depuis le cache si disponible
      if (response) {
        return response;
      }
      // Sinon, effectue la requête réseau et met en cache la réponse
      return fetch(event.request)
        .then((networkResponse) => {
          // Vérifie si la réponse est valide
          if (!networkResponse || networkResponse.status !== 200 || networkResponse.type !== 'basic') {
            return networkResponse;
          }
          // Clone la réponse pour le cache
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseToCache);
          });
          return networkResponse;
        })
        .catch(() => {
          // Si la requête échoue (hors connexion), renvoie l'index
          return caches.match('/index.html');
        });
    })
  );
});
// Static assets only. API responses, quote responses, and documents are never cached.
const CACHE = 'leprechaun-static-v1'
const STATIC_EXT = /\.(?:js|css|png|jpe?g|webp|gif|svg|ico|woff2?|ttf)$/i

function cacheable(url) {
  if (url.origin !== self.location.origin) return false
  const path = url.pathname
  if (path.startsWith('/api/')) return false
  if (path.includes('/quote')) return false
  if (path.startsWith('/memoless')) return false
  if (path === '/sw.js') return false
  if (STATIC_EXT.test(path)) return true
  if (path.startsWith('/_next/static/')) return true
  if (path === '/manifest.webmanifest' || path === '/favicon.ico') return true
  return false
}

self.addEventListener('install', function () {
  self.skipWaiting()
})

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches
      .keys()
      .then(function (keys) {
        return Promise.all(
          keys
            .filter(function (key) {
              return key !== CACHE
            })
            .map(function (key) {
              return caches.delete(key)
            })
        )
      })
      .then(function () {
        return self.clients.claim()
      })
  )
})

self.addEventListener('fetch', function (event) {
  if (event.request.method !== 'GET') return
  var url
  try {
    url = new URL(event.request.url)
  } catch (error) {
    return
  }
  if (!cacheable(url)) return

  event.respondWith(
    caches.open(CACHE).then(function (cache) {
      return cache.match(event.request).then(function (hit) {
        var network = fetch(event.request).then(function (response) {
          if (response && response.ok && response.type === 'basic') cache.put(event.request, response.clone())
          return response
        })
        return hit || network
      })
    })
  )
})

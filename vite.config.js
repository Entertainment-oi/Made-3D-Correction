import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_ICON_FILES = [
  'icon.svg',
  'apple-touch-icon.png',
  'pwa-192x192.png',
  'pwa-512x512.png',
  'pwa-maskable-512x512.png',
];

const PUBLIC_WELL_KNOWN_FILES = ['.well-known/assetlinks.json'];
const PUBLIC_EXTRA_FILES = [
  'assets/aistudio/Proyecto_2.made3d_05aeed93.json',
  'assets/waterfall_bake.m3dfluid.gz',
  'assets/waterfall_loop.m3dfluid.gz',
];

function getIconMimeType(filename) {
  if (filename.endsWith('.svg')) return 'image/svg+xml; charset=utf-8';
  if (filename.endsWith('.png')) return 'image/png';
  if (filename.endsWith('.json')) return 'application/json; charset=utf-8';
  return 'application/octet-stream';
}

export default defineConfig(() => {
  // Identificador único de este build: la página y el Service Worker lo usan para actualizar la PWA en cada deploy.
  const commitShort = String(process.env.GITHUB_SHA || '').trim().slice(0, 7);
  const buildId = commitShort ? `${commitShort}-${Date.now().toString(36)}` : Date.now().toString(36);
  const manifestCacheName = `made3d-manifest-cache-${buildId}`;
  const pagesCacheName = `made3d-pages-cache-${buildId}`;
  const assetsCacheName = `made3d-assets-cache-${buildId}`;
  return {
    base: './',
    publicDir: false,
    define: {
      __MADE3D_BUILD_ID__: JSON.stringify(buildId),
    },
    plugins: [
      {
        name: 'made3d-build-version',
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            if ((req.method !== 'GET' && req.method !== 'HEAD') || !req.url) {
              next();
              return;
            }
            const [pathname] = req.url.split('?');
            if (!pathname || !pathname.endsWith('/version.json')) {
              next();
              return;
            }
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-store');
            if (req.method === 'HEAD') {
              res.end();
              return;
            }
            const builtAt = new Date().toISOString();
            res.end(JSON.stringify({ id: buildId, commit: commitShort, builtAt }));
          });
        },
        generateBundle() {
          const builtAt = new Date().toISOString();
          this.emitFile({
            type: 'asset',
            fileName: 'version.json',
            source: JSON.stringify({ id: buildId, commit: commitShort, builtAt }),
          });
          this.emitFile({
            type: 'asset',
            fileName: 'sw-notifications.js',
            source: `// Made3D PWA build: ${buildId} (${builtAt})
const __MADE3D_ACTIVE_CACHES__ = new Set([
  ${JSON.stringify(manifestCacheName)},
  ${JSON.stringify(pagesCacheName)},
  ${JSON.stringify(assetsCacheName)},
]);

self.addEventListener('message', (event) => {
  if (event && event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => {
            if (__MADE3D_ACTIVE_CACHES__.has(key)) return false;
            return (
              key.startsWith('made3d-studio-') ||
              key.startsWith('made3d-pages-cache') ||
              key.startsWith('made3d-assets-cache') ||
              key.startsWith('made3d-manifest-cache')
            );
          })
          .map((key) => caches.delete(key))
      );
    } catch (_) {}
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification && event.notification.close && event.notification.close();
  const targetUrl = new URL((event.notification && event.notification.data && event.notification.data.url) || './index.html', self.location.href).href;
  event.waitUntil((async () => {
    try {
      const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of list) {
        if (client && 'focus' in client) {
          await client.focus();
          return;
        }
      }
      if (self.clients.openWindow) {
        await self.clients.openWindow(targetUrl);
      }
    } catch (_) {}
  })());
});
`,
          });
        },
      },
      {
        name: 'made3d-public-icons',
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            if ((req.method !== 'GET' && req.method !== 'HEAD') || !req.url) {
              next();
              return;
            }
            const [pathname] = req.url.split('?');
            const cleanPath = String(pathname || '').replace(/^\/+/, '');
            const relName = cleanPath.startsWith('public/')
              ? cleanPath.slice('public/'.length)
              : cleanPath;
            if (
              !PUBLIC_ICON_FILES.includes(relName) &&
              !PUBLIC_WELL_KNOWN_FILES.includes(relName) &&
              !PUBLIC_EXTRA_FILES.includes(relName)
            ) {
              next();
              return;
            }
            const filePath = path.resolve(__dirname, 'public', relName);
            if (!fs.existsSync(filePath)) {
              next();
              return;
            }
            res.statusCode = 200;
            res.setHeader('Content-Type', getIconMimeType(relName));
            res.setHeader('Cache-Control', 'no-cache');
            if (req.method === 'HEAD') {
              res.end();
              return;
            }
            res.end(fs.readFileSync(filePath));
          });
        },
        generateBundle() {
          for (const iconName of PUBLIC_ICON_FILES) {
            const filePath = path.resolve(__dirname, 'public', iconName);
            if (!fs.existsSync(filePath)) continue;
            this.emitFile({
              type: 'asset',
              fileName: `public/${iconName}`,
              source: fs.readFileSync(filePath),
            });
          }
          for (const wkName of PUBLIC_WELL_KNOWN_FILES) {
            const filePath = path.resolve(__dirname, 'public', wkName);
            if (!fs.existsSync(filePath)) continue;
            const source = fs.readFileSync(filePath);
            this.emitFile({
              type: 'asset',
              fileName: wkName,
              source,
            });
            this.emitFile({
              type: 'asset',
              fileName: `public/${wkName}`,
              source,
            });
          }
          for (const extraName of PUBLIC_EXTRA_FILES) {
            const filePath = path.resolve(__dirname, 'public', extraName);
            if (!fs.existsSync(filePath)) continue;
            const source = fs.readFileSync(filePath);
            this.emitFile({
              type: 'asset',
              fileName: extraName,
              source,
            });
            this.emitFile({
              type: 'asset',
              fileName: `public/${extraName}`,
              source,
            });
          }
        },
      },
      {
        name: 'made3d-dev-css-mime-guard',
        apply: 'serve',
        configureServer(server) {
          server.middlewares.use((req, _res, next) => {
            if ((req.method === 'GET' || req.method === 'HEAD') && req.url) {
              const [pathname, rawQuery = ''] = req.url.split('?');
              if (
                pathname &&
                pathname.toLowerCase().endsWith('.css') &&
                !pathname.includes('/@') &&
                req.headers['sec-fetch-dest'] !== 'script' &&
                !/(?:^|&)import(?:=|&|$)/.test(rawQuery)
              ) {
                const accept = String(req.headers.accept || '');
                if (!accept.includes('text/css')) {
                  req.headers.accept = accept ? `text/css,${accept}` : 'text/css,*/*;q=0.1';
                }
              }
            }
            next();
          });
        },
      },
      {
        name: 'made3d-vite-manifest-dedupe',
        apply: 'build',
        enforce: 'pre',
        transformIndexHtml: {
          order: 'pre',
          handler(html) {
            return html.replace(/^\s*<link\s+rel=["']manifest["'][^>]*>\s*\r?\n?/gim, '');
          },
        },
      },
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: false,
        filename: 'sw.js',
        manifestFilename: 'manifest.json',
        includeAssets: [],
        manifest: {
          id: './',
          name: 'Made3D Studio Beta',
          short_name: 'Made3D Beta',
          description:
            'Estudio 3D interactivo WebGL2 y WebGPU con modelado, esculpido, animación y exportación.',
          theme_color: '#0d0e12',
          background_color: '#0d0e12',
          display: 'fullscreen',
          display_override: ['fullscreen', 'standalone'],
          orientation: 'landscape',
          start_url: './',
          scope: './',
          lang: 'es',
          icons: [
            {
              src: 'public/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: 'public/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: 'public/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          importScripts: ['./sw-notifications.js'],
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2,wasm}'],
          globIgnores: ['sw.js', 'sw-notifications.js', 'workbox-*.js', 'public/pwa-*.png'],
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
          navigateFallback: 'index.html',
          navigateFallbackDenylist: [
            /\.(?:js|css|wasm|png|svg|ico|json|map|txt|gz|m3dfluid)$/i,
            /(?:^|\/)(?:studio|settings)\.html(?:$|[?#])/i,
            /\/__/,
          ],
          skipWaiting: true,
          clientsClaim: true,
          ignoreURLParametersMatching: [
            /^project$/,
            /^preload$/,
            /^made3d_preload$/,
            /^layoutEditor$/,
            /^section$/,
            /^pref$/,
            /^editorMode$/,
            /^profileId$/,
            /^new$/,
            /^utm_/,
            /^fbclid$/,
            /^gclid$/,
            /^source$/,
            /^ref$/,
          ],
          cleanupOutdatedCaches: true,
          runtimeCaching: [
            {
              // version.json y app-files.json siempre desde la red: sirven para detectar versiones nuevas.
              urlPattern: ({ url, sameOrigin }) =>
                sameOrigin && (url.pathname.endsWith('/version.json') || url.pathname.endsWith('/app-files.json')),
              handler: 'NetworkOnly',
            },
            {
              urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.endsWith('/manifest.json'),
              handler: 'NetworkFirst',
              options: {
                cacheName: manifestCacheName,
                networkTimeoutSeconds: 3,
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: ({ request, sameOrigin }) =>
                sameOrigin && request.mode === 'navigate',
              handler: 'NetworkFirst',
              options: {
                cacheName: pagesCacheName,
                networkTimeoutSeconds: 3,
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: ({ request, sameOrigin }) =>
                sameOrigin && request.mode !== 'navigate',
              handler: 'NetworkFirst',
              options: {
                cacheName: assetsCacheName,
                networkTimeoutSeconds: 3,
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
          type: 'module',
          navigateFallback: undefined,
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      rollupOptions: {
        input: {
          main: path.resolve(__dirname, 'index.html'),
          studio: path.resolve(__dirname, 'studio.html'),
          settings: path.resolve(__dirname, 'settings.html'),
        },
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});

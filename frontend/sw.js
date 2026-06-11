/**
 * Flumind Service Worker
 * 实现 PWA 离线缓存功能
 * 
 * 策略：网络优先，失败时使用缓存
 */

const CACHE_NAME = 'flumind-cn-v1';

// 需要缓存的静态资源
const STATIC_ASSETS = [
    '/',
    '/index.html',
    '/style.css',
    '/app.js',
    '/brand-config.js',
    '/api-client.js',
    '/manifest.json',
    '/icons/icon-192.png',
    '/icons/icon-512.png'
];

// 安装事件：缓存静态资源
self.addEventListener('install', (event) => {
    console.log('[SW] 安装中...');
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => {
                console.log('[SW] 缓存静态资源');
                return cache.addAll(STATIC_ASSETS);
            })
            .then(() => {
                // 跳过等待，立即激活
                return self.skipWaiting();
            })
            .catch((error) => {
                console.error('[SW] 缓存失败:', error);
            })
    );
});

// 激活事件：清理旧缓存
self.addEventListener('activate', (event) => {
    console.log('[SW] 激活中...');
    event.waitUntil(
        caches.keys()
            .then((cacheNames) => {
                return Promise.all(
                    cacheNames
                        .filter((name) => name !== CACHE_NAME)
                        .map((name) => {
                            console.log('[SW] 删除旧缓存:', name);
                            return caches.delete(name);
                        })
                );
            })
            .then(() => {
                // 立即控制所有页面
                return self.clients.claim();
            })
    );
});

// 请求拦截：网络优先策略
self.addEventListener('fetch', (event) => {
    // 只处理 GET 请求
    if (event.request.method !== 'GET') {
        return;
    }
    
    // 跳过 API 请求（不缓存动态数据）
    if (event.request.url.includes('/api/')) {
        return;
    }
    
    // 跳过 Chrome 扩展请求
    if (event.request.url.startsWith('chrome-extension://')) {
        return;
    }
    
    event.respondWith(
        // 网络优先策略
        fetch(event.request)
            .then((response) => {
                // 检查响应是否有效
                if (!response || response.status !== 200 || response.type !== 'basic') {
                    return response;
                }
                
                // 克隆响应（响应只能使用一次）
                const responseToCache = response.clone();
                
                // 异步更新缓存
                caches.open(CACHE_NAME)
                    .then((cache) => {
                        cache.put(event.request, responseToCache);
                    });
                
                return response;
            })
            .catch(() => {
                // 网络失败，尝试从缓存获取
                return caches.match(event.request)
                    .then((cachedResponse) => {
                        if (cachedResponse) {
                            return cachedResponse;
                        }
                        
                        // 如果是导航请求，返回首页
                        if (event.request.mode === 'navigate') {
                            return caches.match('/index.html');
                        }
                        
                        // 返回离线提示（可选）
                        return new Response('Offline - Unable to load resource', {
                            status: 503,
                            statusText: 'Service Unavailable'
                        });
                    });
            })
    );
});

// v2.10.0: 완료 역류(syncSentTodos)·유튜브 Gemini 직접 분석 추가. CACHE_NAME도 앱 버전과 함께 올립니다.
// (이전에는 모든 요청이 캐시 우선이라, sw.js가 바뀌지 않으면 설치형 PWA가 옛 index.html에 묶일 수 있었습니다.)
const CACHE_NAME = 'triage-forge-v2.10.0';
const urlsToCache = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE_NAME)
      .then(c => c.addAll(urlsToCache))
      .catch(() => {})
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// HTML 문서·내비게이션 요청인지 판별 (index.html, ./ , ?쿼리 포함)
function isHtmlRequest(req) {
  if (req.mode === 'navigate') return true;
  const accept = req.headers.get('accept') || '';
  if (accept.includes('text/html')) return true;
  try {
    return /\.html?$/i.test(new URL(req.url).pathname);
  } catch (e) {
    return false;
  }
}

self.addEventListener('fetch', e => {
  const req = e.request;

  // GET 이외(POST/DELETE 등)는 서비스워커가 가로채지 않고 그대로 통과시킵니다.
  // (Todoist 프록시·Gemini 등 API 호출을 캐시가 방해하지 않도록)
  if (req.method !== 'GET') return;

  // 외부 도메인 요청도 캐시하지 않고 그대로 통과시킵니다.
  let sameOrigin = false;
  try { sameOrigin = new URL(req.url).origin === self.location.origin; } catch (err) { sameOrigin = false; }
  if (!sameOrigin) return;

  // 1) HTML·내비게이션: 네트워크 우선 → 성공 시 캐시 갱신, 실패 시 캐시 폴백
  if (isHtmlRequest(req)) {
    e.respondWith(
      fetch(req)
        .then(res => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then(c => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() =>
          caches.match(req)
            .then(r => r || caches.match('./index.html'))
            .then(r => r || caches.match('./'))
        )
    );
    return;
  }

  // 2) 그 밖의 정적 자원(아이콘·manifest): 캐시 우선 → 없으면 네트워크 후 캐시
  e.respondWith(
    caches.match(req).then(r =>
      r ||
      fetch(req).then(res => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then(c => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
    )
  );
});

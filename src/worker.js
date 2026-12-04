const VERSION = "v5";
const REPO_RAW = "https://raw.githubusercontent.com/githubharveyhk/pet-my-cat/fa95428abac0db54d8eacfe7e2e73d6933c9c691/public/";
const FILES = {
  "/": { file: "index.html", type: "text/html; charset=utf-8", cache: "public, max-age=300" },
  "/index.html": { file: "index.html", type: "text/html; charset=utf-8", cache: "public, max-age=300" },
  "/style.css": { file: "style.css", type: "text/css; charset=utf-8", cache: "public, max-age=3600" },
  "/app.js": { file: "app.js", type: "application/javascript; charset=utf-8", cache: "public, max-age=3600" },
  "/assets/room-rug.jpg": { file: "assets/room-rug.jpg", type: "image/jpeg", cache: "public, max-age=31536000, immutable" },
  "/assets/hand-open.png": { file: "assets/hand-open.png", type: "image/png", cache: "public, max-age=31536000, immutable" },
  "/assets/cat1-body.png": { file: "assets/cat1-body.png", type: "image/png", cache: "public, max-age=31536000, immutable" },
  "/assets/cat1-tail.png": { file: "assets/cat1-tail.png", type: "image/png", cache: "public, max-age=31536000, immutable" },
  "/assets/cat2-body.png": { file: "assets/cat2-body.png", type: "image/png", cache: "public, max-age=31536000, immutable" },
  "/assets/cat2-tail.png": { file: "assets/cat2-tail.png", type: "image/png", cache: "public, max-age=31536000, immutable" },
  "/assets/cat3-portrait.png": { file: "assets/cat3-portrait.png", type: "image/png", cache: "public, max-age=31536000, immutable" },
  "/assets/thumb-1.jpg": { file: "assets/thumb-1.jpg", type: "image/jpeg", cache: "public, max-age=31536000, immutable" },
  "/assets/thumb-2.jpg": { file: "assets/thumb-2.jpg", type: "image/jpeg", cache: "public, max-age=31536000, immutable" },
  "/assets/thumb-3.jpg": { file: "assets/thumb-3.jpg", type: "image/jpeg", cache: "public, max-age=31536000, immutable" }
};

export default {
  async fetch(request, env, ctx) {
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method Not Allowed", { status: 405 });
    }
    const url = new URL(request.url);
    const entry = FILES[url.pathname];
    if (!entry) {
      return new Response("Not Found", { status: 404 });
    }

    const cache = caches.default;
    const cacheKey = new Request(url.origin + "/" + VERSION + "/" + entry.file, { method: "GET" });
    let cached = await cache.match(cacheKey);
    if (cached) {
      return request.method === "HEAD" ? new Response(null, { status: cached.status, headers: cached.headers }) : cached;
    }

    const kvKey = VERSION + ":" + entry.file;
    let body = env.ASSETS_KV ? await env.ASSETS_KV.get(kvKey, "arrayBuffer") : null;
    if (!body) {
      const upstream = await fetch(REPO_RAW + entry.file);
      if (!upstream.ok) {
        return new Response("Asset unavailable", { status: 502 });
      }
      body = await upstream.arrayBuffer();
      if (env.ASSETS_KV) {
        ctx.waitUntil(env.ASSETS_KV.put(kvKey, body));
      }
    }

    const headers = {
      "Content-Type": entry.type,
      "Cache-Control": entry.cache,
      "X-Content-Type-Options": "nosniff"
    };
    const resp = new Response(body, { status: 200, headers });
    ctx.waitUntil(cache.put(cacheKey, resp.clone()));
    return request.method === "HEAD" ? new Response(null, { status: 200, headers }) : resp;
  }
};

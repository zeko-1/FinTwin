import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { test } from "node:test";
import { probeUptime } from "./check-uptime.mjs";

const origin = "http://127.0.0.1:3031";
function normalResponse(url) {
  if (url.pathname === "/")
    return new Response(null, {
      status: 307,
      headers: { location: "/ar/welcome" },
    });
  if (url.pathname === "/ar/welcome")
    return new Response("<html></html>", {
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  if (url.pathname === "/api/health") return Response.json({ status: "ok" });
  return Response.json({ error: "auth_required" }, { status: 401 });
}

test("checks health, main redirects, and both Twin routes without credentials or data", async () => {
  const visited = [];
  const results = await probeUptime(origin, {
    async fetcher(url, init) {
      visited.push(url.pathname);
      assert.equal(url.origin, origin);
      assert.equal(init.redirect, "manual");
      assert.equal(init.credentials, "omit");
      assert.ok(init.signal instanceof AbortSignal);
      assert.equal(init.headers?.cookie, undefined);
      assert.equal(init.headers?.authorization, undefined);
      if (url.pathname.startsWith("/api/twin/")) {
        assert.equal(init.method, "POST");
        assert.equal(init.body, "{}");
      } else {
        assert.equal(init.method, undefined);
        assert.equal(init.body, undefined);
      }
      return normalResponse(url);
    },
  });
  assert.deepEqual(visited.sort(), [
    "/",
    "/api/health",
    "/api/twin/explain",
    "/api/twin/parse",
    "/ar/welcome",
  ]);
  assert.deepEqual(
    results.map(({ status, ok }) => [status, ok]),
    [
      [200, true],
      [200, true],
      [401, true],
      [401, true],
    ],
  );
});

test("continues to monitor the previous sign-in entry during a rollout", async () => {
  const locations = { "/": "/ar", "/ar": "/ar/login" };
  const results = await probeUptime(origin, {
    async fetcher(url) {
      if (locations[url.pathname])
        return new Response(null, {
          status: 307,
          headers: { location: locations[url.pathname] },
        });
      if (url.pathname === "/ar/login")
        return new Response("<html></html>", {
          headers: { "content-type": "text/html; charset=utf-8" },
        });
      return normalResponse(url);
    },
  });
  assert.equal(results.find(({ route }) => route === "/").ok, true);
});

test("does not follow an external or unapproved redirect", async () => {
  for (const location of [
    "https://untrusted.example.invalid/ar/welcome",
    "/ar/settings",
    "/ar/welcome?data=private",
  ]) {
    const called = [];
    const results = await probeUptime(origin, {
      async fetcher(url) {
        called.push(url.href);
        return url.pathname === "/"
          ? new Response(null, { status: 302, headers: { location } })
          : normalResponse(url);
      },
    });
    assert.equal(results.find(({ route }) => route === "/").ok, false);
    assert.deepEqual(
      called.sort(),
      ["/", "/api/health", "/api/twin/explain", "/api/twin/parse"].map(
        (path) => origin + path,
      ),
    );
  }
});

test("rejects bad origins, credentials and non-HTTPS hosted checks before fetching", async () => {
  let requests = 0;
  const options = {
    async fetcher() {
      requests++;
    },
  };
  for (const invalid of [
    undefined,
    "http://public.example.invalid",
    "https://user:pass@host.example.invalid",
    "https://example.invalid/path",
    "https://example.invalid/?q=data",
    "https://example.invalid/#frag",
  ])
    await assert.rejects(probeUptime(invalid, options));
  await assert.rejects(probeUptime(origin, { ...options, httpsOnly: true }));
  assert.equal(requests, 0);
});

test("detects wrong status, wrong payload and unexpected response metadata", async () => {
  const results = await probeUptime(origin, {
    async fetcher(url) {
      switch (url.pathname) {
        case "/api/health":
          return Response.json({ status: "ok", extra: "forbidden" });
        case "/api/twin/parse":
          return Response.json({ error: "unavailable" }, { status: 401 });
        case "/api/twin/explain":
          return new Response("not JSON", {
            status: 401,
            headers: { "content-type": "text/plain" },
          });
        default:
          return normalResponse(url);
      }
    },
  });
  assert.deepEqual(
    results.map(({ ok }) => ok),
    [false, true, false, false],
  );
});

test("uses real anonymous HTTP requests against an isolated loopback fixture", async () => {
  const requests = [];
  const server = createServer(async (request, response) => {
    let body = "";
    for await (const chunk of request) body += chunk;
    requests.push({
      path: request.url,
      cookie: request.headers.cookie,
      method: request.method,
      body,
    });
    if (request.url === "/")
      response.setHeader("Set-Cookie", "test=fixture; Path=/; HttpOnly");
    const fixture = normalResponse(new URL(request.url, origin));
    response.writeHead(fixture.status, Object.fromEntries(fixture.headers));
    response.end(await fixture.text());
  });
  try {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    const results = await probeUptime(`http://127.0.0.1:${address.port}`);
    assert.equal(
      results.every(({ ok }) => ok),
      true,
    );
    assert.equal(requests.length, 5);
    assert.ok(requests.every(({ cookie }) => cookie === undefined));
    assert.equal(
      requests.filter(({ method, body }) => method === "POST" && body === "{}")
        .length,
      2,
    );
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});

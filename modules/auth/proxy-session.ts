import { NextResponse, type NextRequest } from "next/server";
import {
  makeAuthClient,
  sessionCookieName,
  type AuthCookieUpdate,
} from "./client";
import { authConfig, authPaths, parseAuthLocale } from "./config";
import {
  authCallback,
  demoCookieName,
  demoCookieValue,
  demoWorkspacePath,
  emailCookieName,
  privateCookie,
  serverAuthCookie,
} from "./flow-policy";
import { getVerifiedUser } from "./identity";

const loopbackHosts = new Set(["127.0.0.1", "localhost", "[::1]"]);

function requestOrigin(request: NextRequest) {
  const host = request.headers.get("host");
  if (!host) return null;
  const candidate = URL.parse(`${request.nextUrl.protocol}//${host}`);
  if (
    !candidate ||
    candidate.host !== host ||
    candidate.href !== `${candidate.origin}/` ||
    !["http:", "https:"].includes(candidate.protocol)
  )
    return null;
  return candidate;
}

export async function applyAuthProxy(
  request: NextRequest,
  requestHeaders: Headers,
) {
  const path = request.nextUrl.pathname;
  const locale = parseAuthLocale(path.split("/")[1]);
  const plain = () =>
    NextResponse.next({ request: { headers: requestHeaders } });
  if (!locale) return plain();
  const routes = authPaths(locale);
  const isLogin = path === routes.login || path === `${routes.login}/`;
  const isInvite = path === routes.invite || path === `${routes.invite}/`;
  const signedInRoute = [
    routes.onboarding,
    routes.data,
    routes.dashboard,
    routes.lab,
    routes.settings,
  ].some((route) => path === route || path === `${route}/`);
  const workspace = demoWorkspacePath(path);
  if (!isLogin && !isInvite && !workspace && !signedInRoute) return plain();
  const demo = request.cookies.get(demoCookieName)?.value === demoCookieValue;
  if (workspace && demo) return plain();

  const config = authConfig();
  const supplied = requestOrigin(request);
  const redirectOrigin =
    supplied &&
    loopbackHosts.has(supplied.hostname) &&
    loopbackHosts.has(request.nextUrl.hostname)
      ? supplied.origin
      : config?.appOrigin;
  const changes: AuthCookieUpdate[] = [];
  const cacheHeaders = new Headers();
  const client =
    config &&
    makeAuthClient(config, {
      getAll: () => request.cookies.getAll(),
      setAll: (cookies, headers) => {
        for (const cookie of cookies) {
          request.cookies.set(cookie.name, cookie.value);
          changes.push(cookie);
        }
        if (cookies.length)
          requestHeaders.set("cookie", request.cookies.toString());
        for (const [key, value] of Object.entries(headers))
          cacheHeaders.set(key, value);
      },
    });
  const finish = (response: NextResponse) => {
    for (const { name, value, options } of changes)
      response.cookies.set(name, value, options);
    cacheHeaders.forEach((value, key) => response.headers.set(key, value));
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  };
  const goToLogin = (status?: "auth-error") => {
    if (!redirectOrigin) {
      // An unconfigured host can still use demo mode. The server page checks
      // the demo cookie independently and redirects it to its own login page.
      return workspace || signedInRoute
        ? plain()
        : new NextResponse(null, { status: 400 });
    }
    const destination = new URL(routes.login, redirectOrigin);
    if (status) destination.searchParams.set("status", status);
    return NextResponse.redirect(destination, 303);
  };

  const callback =
    isLogin && request.method === "GET"
      ? authCallback(request.nextUrl.searchParams)
      : null;
  if (callback) {
    if (
      !config ||
      !client ||
      supplied?.origin !== config.appOrigin ||
      callback.kind === "invalid"
    )
      return finish(goToLogin("auth-error"));
    if (callback.kind === "email") {
      const response = goToLogin();
      response.cookies.set(emailCookieName, callback.tokenHash, {
        ...privateCookie(new URL(config.appOrigin).protocol === "https:"),
        maxAge: 300,
      });
      return finish(response);
    }
    try {
      const { error, data } = await client.auth.exchangeCodeForSession(
        callback.code,
      );
      const response = goToLogin(
        error || !data.session ? "auth-error" : undefined,
      );
      if (!error && data.session) {
        const attributes = privateCookie(
          new URL(config.appOrigin).protocol === "https:",
        );
        response.cookies.set(demoCookieName, "", { ...attributes, maxAge: 0 });
        response.cookies.set(emailCookieName, "", { ...attributes, maxAge: 0 });
      }
      return finish(response);
    } catch {
      return finish(goToLogin("auth-error"));
    }
  }

  // Decisions stays demo-only for now. Data, Dashboard and Lab can use the
  // signed-in company after the pages re-check consent and membership.
  if (workspace && !signedInRoute) return finish(goToLogin());
  const user =
    client &&
    request.cookies
      .getAll()
      .some(({ name }) => serverAuthCookie(name, sessionCookieName))
      ? await getVerifiedUser(client)
      : null;
  if (signedInRoute && !user) return finish(goToLogin());
  return finish(plain());
}

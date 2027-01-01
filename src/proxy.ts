import { NextResponse, type NextRequest } from "next/server";

/** Only the public and admin sites may call the API from a browser. */
function allowedOrigin(origin: string, host: string) {
  if (!URL.canParse(origin)) return false;
  if (new URL(origin).host === host) return true;
  const app = process.env.APP_URL;
  if (!app) return false;
  const admin = app.replace("://", "://admin.").replace("admin.www.", "admin.");
  return origin === app || origin === admin;
}

function api(req: NextRequest, host: string, isApi: boolean) {
  const { pathname, search } = req.nextUrl;
  const apiHost = host.startsWith("api.");
  // With a dedicated API host, the other hosts stop serving /api (health stays for probes)
  if (!apiHost && process.env.NEXT_PUBLIC_API_URL && pathname !== "/api/health") {
    return new NextResponse(null, { status: 404 });
  }

  const origin = req.headers.get("origin");
  const allowed = !!origin && allowedOrigin(origin, host);
  const safe = ["GET", "HEAD", "OPTIONS"].includes(req.method);
  // The payment gateway posts from its own origin; those routes verify with it directly
  const gatewayCallback = /^(\/api)?\/payments\/sslcommerz\//.test(pathname);
  if (origin && !allowed && !safe && !gatewayCallback) return new NextResponse(null, { status: 403 });

  let res: NextResponse;
  if (req.method === "OPTIONS") res = new NextResponse(null, { status: 204 });
  else if (isApi) res = NextResponse.next();
  else if (pathname === "/") {
    // The API host's own landing page
    res = new NextResponse(
      '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Ticketopia - API</title></head><body><h1>Ticketopia - API</h1><p><a href="/health">Health</a> | <a href="/openapi">API description</a></p></body></html>',
      { headers: { "Content-Type": "text/html; charset=utf-8" } }
    );
  } else res = NextResponse.rewrite(new URL(`/api${pathname}${search}`, req.url));

  if (allowed) {
    res.headers.set("Access-Control-Allow-Origin", origin);
    res.headers.set("Access-Control-Allow-Credentials", "true");
    res.headers.set("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
    res.headers.set("Access-Control-Allow-Headers", "Content-Type");
    res.headers.set("Vary", "Origin");
  }
  return res;
}

/** admin.<domain>/x serves /admin/x, api.<domain>/x serves /api/x. */
export function proxy(req: NextRequest) {
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "";
  const { pathname, search } = req.nextUrl;
  const rewrite = (path: string) => NextResponse.rewrite(new URL(path + search, req.url));
  const isApi = pathname === "/api" || pathname.startsWith("/api/");
  if (isApi || host.startsWith("api.")) return api(req, host, isApi);

  if (host.startsWith("admin.")) {
    if (pathname === "/") return NextResponse.redirect(`${req.nextUrl.protocol}//${host}/dashboard`);
    return rewrite(`/admin${pathname}`);
  }
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    const path = pathname.slice("/admin".length) || "/dashboard";
    return NextResponse.redirect(`${req.nextUrl.protocol}//admin.${host.replace(/^www\./, "")}${path}${search}`);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/((?!_next/|.*\\..*).*)"] };

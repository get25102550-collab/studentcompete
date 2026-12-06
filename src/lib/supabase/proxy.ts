import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import type { Database } from "@/lib/database.types";

const PUBLIC_PREFIXES = ["/", "/login", "/signup", "/register", "/forgot-password", "/reset-password", "/auth", "/p/", "/legal", "/admin/login", "/explore", "/about", "/api/cron", "/api/track", "/api/institutions", "/api/email", "/email"];

/** Signed-in areas. Anonymous visitors are sent to log in only here; any other unknown path gets the 404 page instead of a login wall. */
const APP_PREFIXES = [
  "/dashboard", "/assessments", "/camps", "/competitions", "/growth", "/learn", "/learning-path", "/notifications",
  "/portfolio", "/profile", "/referrals", "/search", "/settings", "/skills", "/teams", "/admin", "/onboarding", "/api",
];

function isAppPath(pathname: string) {
  return APP_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + "/"));
}

export function isPublic(pathname: string) {
  if (pathname === "/") return true;
  return PUBLIC_PREFIXES.some((p) => p !== "/" && (pathname === p || pathname.startsWith(p.endsWith("/") ? p : p + "/")));
}

/** Refreshes the Supabase session cookie and redirects anonymous users away from app pages. */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    // Not configured yet (e.g. first deploy): keep the landing and legal pages, explain everything else.
    const { pathname } = request.nextUrl;
    if (pathname === "/" || pathname === "/setup" || pathname.startsWith("/legal")) return response;
    const setup = request.nextUrl.clone();
    setup.pathname = "/setup";
    setup.search = "";
    return NextResponse.rewrite(setup);
  }

  const supabase = createServerClient<Database>(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // Do not run code between createServerClient and getClaims().
  // getClaims() verifies the JWT signature locally (cached JWKS) when the project
  // uses asymmetric signing keys, so most navigations skip a round trip to the
  // Auth server. It still refreshes an expired session. Pages verify again with
  // getUser() in the data access layer.
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims?.sub ? data.claims : null;

  // A redirect is a new response: carry over any session cookies getClaims()
  // just refreshed, or the browser keeps the old (now rotated) refresh token
  // and the next request can find the user signed out.
  const redirect = (dest: URL) => {
    const res = NextResponse.redirect(dest);
    response.cookies.getAll().forEach((c) => res.cookies.set(c));
    return res;
  };

  const { pathname, search } = request.nextUrl;
  // Competition browsing is open to visitors: logged-out visitors get the public
  // view, signed-in users the full one (readiness, bookmarks, teams).
  const comp = pathname.match(/^\/competitions(\/[0-9a-f-]{36})?\/?$/i);
  const pub = pathname.match(/^\/explore(\/[0-9a-f-]{36})?\/?$/i);
  if ((!user && comp) || (user && pub)) {
    const dest = request.nextUrl.clone();
    dest.pathname = `${user ? "/competitions" : "/explore"}${(comp ?? pub)![1] ?? ""}`;
    return redirect(dest);
  }
  // Academic camps work the same way: /camps signed in, /explore/camps for visitors.
  const camp = pathname.match(/^\/camps(\/[0-9a-f-]{36})?\/?$/i);
  const pubCamp = pathname.match(/^\/explore\/camps(\/[0-9a-f-]{36})?\/?$/i);
  if ((!user && camp) || (user && pubCamp)) {
    const dest = request.nextUrl.clone();
    dest.pathname = `${user ? "/camps" : "/explore/camps"}${(camp ?? pubCamp)![1] ?? ""}`;
    return redirect(dest);
  }
  if (!user && !isPublic(pathname) && isAppPath(pathname)) {
    const login = request.nextUrl.clone();
    login.pathname = pathname.startsWith("/admin") ? "/admin/login" : "/login";
    login.search = `?next=${encodeURIComponent(pathname + search)}`;
    return redirect(login);
  }
  // Admin area: a second, early check against public.app_admins (a table only
  // the service role can write). Pages and actions still check again themselves.
  if (user && (pathname === "/admin" || pathname.startsWith("/admin/")) && pathname !== "/admin/login") {
    const { data: row } = await supabase.from("app_admins").select("user_id").eq("user_id", user.sub as string).maybeSingle();
    // Question reviewers (not full admins) may use the question-bank area only.
    let reviewer = false;
    if (!row && pathname.startsWith("/admin/questions")) {
      const { data: r, error } = await supabase.from("question_reviewers").select("user_id").eq("user_id", user.sub as string).maybeSingle();
      reviewer = !error && !!r;
    }
    if (!row && !reviewer) {
      const dest = request.nextUrl.clone();
      dest.pathname = "/dashboard";
      dest.search = "";
      return redirect(dest);
    }
  }
  if (user && (pathname === "/login" || pathname === "/signup")) {
    const dest = request.nextUrl.clone();
    dest.pathname = "/dashboard";
    dest.search = "";
    return redirect(dest);
  }
  if (user) await recordActiveDay(supabase, request, response);
  return response;
}

const SEEN_COOKIE = "sc_seen";

/**
 * Daily activity for Active Users / retention on /admin/usage: one row per user
 * per Bangkok day. A cookie holding today's date keeps it to one tiny RPC per
 * browser per day. Never blocks the page: errors are logged and skipped.
 */
async function recordActiveDay(supabase: ReturnType<typeof createServerClient<Database>>, request: NextRequest, response: NextResponse) {
  // Prefetches and API calls are not visits.
  if (request.headers.get("next-router-prefetch") || request.headers.get("purpose") === "prefetch") return;
  if (request.nextUrl.pathname.startsWith("/api/")) return;
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });
  if (request.cookies.get(SEEN_COOKIE)?.value === today) return;
  try {
    const { error } = await supabase.rpc("touch_activity");
    if (error) console.error("[activity]", error.message);
  } catch (e) {
    console.error("[activity]", e);
  }
  // Set even after an error (e.g. migration not run yet) so a failing call is not retried on every request.
  response.cookies.set(SEEN_COOKIE, today, { path: "/", maxAge: 60 * 60 * 36, sameSite: "lax", httpOnly: true, secure: process.env.NODE_ENV === "production" });
}

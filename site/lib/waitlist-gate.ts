// Public gate for the templates (R-45). The pages stay in the repo. The docs pages it also gated were
// removed on 2026-12-04, with their Markdown and llms exports and their Open Graph images.
// A request for one of them redirects to /waitlist. That page records an email
// as interest. It does not create an account.
//
// proxy.ts repeats `gatedMatchers` in its `config.matcher`. Next reads that
// array as a static literal, so the test checks the two lists stay the same.

export const WAITLIST_PATH = "/waitlist";

const PREFIXES = ["/templates"] as const;

export const gatedMatchers = ["/templates", "/templates/:path*"] as const;

// Vercel previews skip the gate, so a person reviewing a branch can read its pages (Torian chose this
// on 2026-11-29, knowing a preview URL opens without a sign-in). Production and every other
// environment keep it.
export function gateOpenFor(env: { VERCEL_ENV?: string }): boolean {
  return env.VERCEL_ENV === "preview";
}

export function isGatedPath(pathname: string): boolean {
  const cut = pathname.split(/[?#]/)[0] ?? pathname;
  const path = cut.length > 1 && cut.endsWith("/") ? cut.slice(0, -1) : cut;
  if (path === WAITLIST_PATH) return false;
  return PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

// True when Next's matcher string would select this pathname.
export function matcherCovers(matcher: string, pathname: string): boolean {
  if (matcher === pathname) return true;
  const star = "/:path*";
  if (!matcher.endsWith(star)) return false;
  const prefix = matcher.slice(0, -star.length);
  return pathname.startsWith(`${prefix}/`);
}

export function normalizeForScan(text: string): string {
  return text
    .replace(/\\u002f/gi, "/")
    .replace(/\\\//g, "/")
    .replace(/&#x2f;/gi, "/")
    .replace(/&#47;/g, "/");
}

const CANDIDATE = /(?:^|[^A-Za-z0-9_])(\/templates(?:\/[A-Za-z0-9._~%-]+)*)/g;

// Paths in rendered markup that would send a reader to a gated route.
export function gatedMentions(text: string): string[] {
  const found = new Set<string>();
  const source = normalizeForScan(text);
  for (const match of source.matchAll(CANDIDATE)) {
    const token = match[1];
    if (!token) continue;
    const at = (match.index ?? 0) + match[0].length - token.length;
    const after = source[at + token.length] ?? "";
    if (/[A-Za-z0-9_]/.test(after)) continue;
    const path = token.split(/[?#]/)[0] ?? token;
    if (isGatedPath(path)) found.add(path);
  }
  return [...found];
}

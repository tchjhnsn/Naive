// The header carries no links of its own: the mark, search and the theme control.
// About and the waitlist are reached from the footer and from the pages themselves.
export const siteNav: readonly { href: string; label: string }[] = [];

export const footerNav = [
  { href: "/about", label: "About" },
  { href: "/waitlist", label: "Waitlist" },
] as const;

export function navCurrent(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

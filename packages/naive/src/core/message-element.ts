// The id of a message element (EE-216): the one name the sitemap, the gap report, the records and the layout agree on.
// A section's element is <page>-<item>, with the home page as home (home-what, about-team); a chrome element keeps its
// chrome item's id (tagline, footer). Pure. Imports nothing in the repository.

const slug = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** The element id of a page's section, or of a chrome item when there is no page: home-what, about-team, footer. */
export const elementId = (page: string | null | undefined, item: string): string =>
  slug([page && page !== "/" ? page.replace(/^\//, "") : page ? "home" : "", item].filter(Boolean).join("-"));

import { generateStaticParamsFor } from "nextra/pages";

// Nextra reads every page under content/. The site's only collection is content/marketing/.
export async function paramsFor(prefix: "marketing") {
  const all = await generateStaticParamsFor("mdxPath")();
  return all.flatMap((entry) => {
    const segments = entry.mdxPath;
    if (!Array.isArray(segments) || segments[0] !== prefix) return [];
    return [{ mdxPath: segments.slice(1) }];
  });
}

export function contentPath(prefix: "marketing", mdxPath?: string[]) {
  return [prefix, ...(mdxPath ?? [])];
}

export function pageUrl(_prefix: "marketing", mdxPath?: string[]) {
  const rest = mdxPath ?? [];
  return rest.length ? `/${rest.join("/")}` : "/";
}

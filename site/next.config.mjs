import nextra from "nextra";

const withNextra = nextra({
  defaultShowCopyCode: true,
  search: { codeblocks: false },
});

// Old paths. `/` was the docs home and is now the marketing page, so it is not redirected. The docs pages and
// the old paths that redirected to them were removed on 2026-12-04: the documentation is the READMEs on GitHub.
const renamed = [
  // The problem and Who it is for rendered no content: they read facts no record holds yet (removed 2026-11-27).
  ["/why", "/"],
  ["/for", "/"],
];

// Every environment, previews included: public URLs stay out of search until a person approves a channel (EE-025, EE-034).
export const noindexHeaders = () => [{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] }];

export default withNextra({
  reactStrictMode: true,
  async redirects() {
    return renamed.map(([source, destination]) => ({ source, destination, permanent: true }));
  },
  async headers() {
    return noindexHeaders();
  },
  // The workspace prototype reads real records through Naive's local HTTP API when NAIVE_API_URL names it
  // (for example http://127.0.0.1:4330). Unset, as in every deployed build, nothing is proxied.
  async rewrites() {
    const api = process.env.NAIVE_API_URL;
    return api ? [{ source: "/naive-api/:path*", destination: `${api.replace(/\/$/, "")}/:path*` }] : [];
  },
});

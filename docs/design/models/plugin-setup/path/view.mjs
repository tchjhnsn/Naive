export const title = "Worked path: weekly review to a public product roadmap";
export const state = (v) => {
  if (v.live === "published") return "Roadmap published";
  if (v.live === "drafted") return v.pub === "decided" ? "Page drafted, public commitment decided" : "Page drafted, public-commitment decision open";
  const s = v.scope === "committed" ? "scope committed" : v.scope === "proposed" ? "scope proposed, decision open" : "no scope";
  if (v.worker === "proposed") return "Worker proposed";
  if (v.scope === "none") return "Worker active";
  const r = { missing: "no roadmap", drafted: "roadmap drafted", approved: "roadmap approved", stale: "roadmap stale" }[v.reading];
  return `${s[0].toUpperCase()}${s.slice(1)}, ${r}`;
};
export const step = (a) => ({ PersonActivatesWorker: "a person activates the products worker", ReviewProposesScope: "the weekly review proposes a version scope", AgentDraftsRoadmap: "the agent drafts the roadmap from records", PersonApprovesRoadmap: "a person approves the roadmap", PersonCommitsScope: "a person commits the scope", AgentBuildsPage: "the agent builds the roadmap page", PersonDecidesPublic: "a person decides the public commitment", Publish: "it publishes" })[a] ?? null;

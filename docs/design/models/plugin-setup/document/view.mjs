export const title = "Document (for example the product roadmap), by rung";
const R = { missing: "Missing", drafted: "Drafted", approved: "Approved", stale: "Stale", published: "Published" };
export const state = (v) => ({ "Reading copy": R[v.reading], "Live page": R[v.live] });
export const step = (a) => ({ AgentDrafts: "the agent drafts it from records", PersonApproves: "a person approves it", BoundRecordChanges: "a record it binds changes", AgentBuildsLive: "the agent builds the live page", PersonApprovesLive: "a person approves the page", Publish: "it publishes [public-commitment decided]" })[a] ?? null;

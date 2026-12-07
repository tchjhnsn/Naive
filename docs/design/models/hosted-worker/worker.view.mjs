export const title = "A hosted worker and its sandbox";
const sb = (v) => {
  const s = Object.values(v.shell);
  const live = s.filter((x) => x === "running").length, stopped = s.filter((x) => x === "stopped").length;
  if (live > 1) return "two sandboxes running";
  if (live === 1) return stopped ? "sandbox running, an old one stopped" : "sandbox running";
  if (stopped) return "sandbox stopped";
  return "no sandbox";
};
const st = { absent: "Not deployed", proposed: "Proposed", active: "Active", suspended: "Suspended", ended: "Ended" };
export const state = (v) => ({ Worker: st[v.status], Sandbox: sb(v) });
export const step = (action, from, to) => ({
  Propose: "an agent or person deploys it", Activate: "a person activates it", Suspend: "someone suspends it",
  Resume: "a person resumes it", End: "it ends or expires", IssueToken: "a person issues a token",
  SyncCreate: "sync creates a sandbox", SyncCreateHalfFails: "sync: create made a sandbox, then a later step failed",
  SyncStop: "sync stops the sandbox", SyncDelete: "sync deletes the sandbox", Done: null,
})[action];

// The merge train (EE-273): a code-only digital worker of the change and release manager (EE-272,
// packages/naive/src/roles/release-manager/) that lands pull requests one at a time, so each costs one full CI run.
//
// A pull request joins the train when it carries the label `merge-train`. Parallel pull requests wait as drafts, and a
// draft runs no CI (.github/workflows/test.yml). The train keeps exactly one of them ready at a time, oldest first: it
// brings main into that one once, marks it ready, which starts CI, and squash-merges it when every check passes, titled
// `<title> (#<n>)`. Then the next draft goes. A pull request whose checks fail or that conflicts with main leaves the
// train: it goes back to draft, loses the label, gains `merge-train-ejected` and a comment saying why.
//
// planTrain is pure and decides; run does what it decided through GitHub's API. No model is called anywhere.
// Usage: GITHUB_TOKEN=<an app token> GITHUB_REPOSITORY=<owner>/<repo> node scripts/merge-train.ts [--dry-run]

import { Effect } from "effect";
import { CannotRun } from "../packages/naive/src/core/effect/errors.ts";

export const LABEL = "merge-train";
export const EJECTED = "merge-train-ejected";

export type Checks = "pending" | "green" | "red";

export type TrainPr = {
  number: number;
  title: string;
  draft: boolean;
  labels: string[];
  // GitHub's mergeable_state: clean, unstable, blocked, behind, dirty, unknown, draft or has_hooks.
  mergeable_state: string;
  head_sha: string;
  checks: Checks;
};

export type Action =
  | { kind: "merge"; pr: number; title: string; sha: string }
  | { kind: "update-branch"; pr: number }
  | { kind: "ready"; pr: number }
  | { kind: "eject"; pr: number; why: string }
  | { kind: "wait"; pr: number; why: string }
  | { kind: "idle"; why: string };

type CheckRun = { name: string; status: string; conclusion: string | null };

/** Green when every check run finished as success, skipped or neutral and the test job passed; pending while any runs; red otherwise. */
export const checksOf = (runs: CheckRun[]): Checks => {
  if (runs.some((r) => r.status !== "completed")) return "pending";
  if (runs.some((r) => !["success", "skipped", "neutral"].includes(r.conclusion ?? ""))) return "red";
  return runs.some((r) => r.name === "test" && r.conclusion === "success") ? "green" : "pending";
};

/** What the train does next, given every open pull request. Pure. */
export const planTrain = (prs: TrainPr[]): Action[] => {
  const train = prs.filter((p) => p.labels.includes(LABEL)).sort((a, b) => a.number - b.number);
  if (train.length === 0) return [{ kind: "idle", why: `no open pull request carries the label ${LABEL}` }];
  const current = train.find((p) => !p.draft);
  if (current !== undefined) {
    if (current.mergeable_state === "dirty") return [{ kind: "eject", pr: current.number, why: "it conflicts with main" }];
    if (current.checks === "red") return [{ kind: "eject", pr: current.number, why: "a check failed" }];
    if (current.mergeable_state === "behind") return [{ kind: "update-branch", pr: current.number }];
    if (current.checks === "pending") return [{ kind: "wait", pr: current.number, why: "its checks are running" }];
    return [{ kind: "merge", pr: current.number, title: `${current.title} (#${current.number})`, sha: current.head_sha }];
  }
  const actions: Action[] = [];
  for (const next of train) {
    if (next.mergeable_state === "dirty") { actions.push({ kind: "eject", pr: next.number, why: "it conflicts with main" }); continue; }
    if (next.mergeable_state === "behind") actions.push({ kind: "update-branch", pr: next.number });
    actions.push({ kind: "ready", pr: next.number });
    return actions;
  }
  return actions.length > 0 ? actions : [{ kind: "idle", why: "every pull request in the train was ejected" }];
};

const api = (token: string) => (method: string, path: string, body?: unknown) =>
  Effect.tryPromise({
    try: async () => {
      const res = await fetch(`https://api.github.com${path}`, {
        method,
        headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${await res.text()}`);
      return res.status === 204 ? null : (await res.json()) as unknown;
    },
    catch: (cause) => new CannotRun({ message: String(cause instanceof Error ? cause.message : cause), cause }),
  });

type RestPr = { number: number; title: string; draft: boolean; node_id: string; labels: { name: string }[]; head: { sha: string } };

/** Reads the train's pull requests, plans, and carries out the plan. With dryRun it only prints the plan. */
export const run = (repo: string, token: string, dryRun: boolean) => Effect.gen(function* () {
  const call = api(token);
  const open = (yield* call("GET", `/repos/${repo}/pulls?state=open&per_page=100`)) as RestPr[];
  const ids = new Map(open.map((p) => [p.number, p.node_id]));
  const prs: TrainPr[] = [];
  for (const p of open.filter((p) => p.labels.some((l) => l.name === LABEL))) {
    const full = (yield* call("GET", `/repos/${repo}/pulls/${p.number}`)) as { mergeable_state: string };
    const runs = (yield* call("GET", `/repos/${repo}/commits/${p.head.sha}/check-runs?per_page=100`)) as { check_runs: CheckRun[] };
    prs.push({ number: p.number, title: p.title, draft: p.draft, labels: p.labels.map((l) => l.name), mergeable_state: full.mergeable_state, head_sha: p.head.sha, checks: checksOf(runs.check_runs) });
  }
  const plan = planTrain(prs);
  for (const a of plan) console.log(JSON.stringify(a));
  if (dryRun) return plan;
  const graphql = (mutation: string, pr: number) => call("POST", "/graphql", { query: `mutation { ${mutation}(input: { pullRequestId: "${ids.get(pr)}" }) { clientMutationId } }` });
  for (const a of plan) {
    if (a.kind === "merge") yield* call("PUT", `/repos/${repo}/pulls/${a.pr}/merge`, { merge_method: "squash", commit_title: a.title, sha: a.sha });
    if (a.kind === "update-branch") yield* call("PUT", `/repos/${repo}/pulls/${a.pr}/update-branch`, {});
    if (a.kind === "ready") yield* graphql("markPullRequestReadyForReview", a.pr);
    if (a.kind === "eject") {
      if (!(prs.find((p) => p.number === a.pr)?.draft ?? true)) yield* graphql("convertPullRequestToDraft", a.pr);
      yield* call("DELETE", `/repos/${repo}/issues/${a.pr}/labels/${LABEL}`);
      yield* call("POST", `/repos/${repo}/issues/${a.pr}/labels`, { labels: [EJECTED] });
      yield* call("POST", `/repos/${repo}/issues/${a.pr}/comments`, { body: `The merge train took this pull request off the line because ${a.why}. Fix it, then add the label \`${LABEL}\` again to rejoin.\n\n_The merge train, a code-only worker of the change and release manager (EE-273)._` });
    }
  }
  return plan;
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const token = process.env.GITHUB_TOKEN;
  const repo = process.env.GITHUB_REPOSITORY;
  if (token === undefined || token === "" || repo === undefined) {
    console.error("merge-train: GITHUB_TOKEN and GITHUB_REPOSITORY are required");
    process.exit(2);
  }
  Effect.runPromise(run(repo, token, process.argv.includes("--dry-run"))).catch((e: unknown) => {
    console.error(`merge-train: ${e instanceof Error ? e.message : String(e)}`);
    process.exit(1);
  });
}

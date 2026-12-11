// Plain-English labels for the recipe model's chart: pstack's statechart command reads this file with --view.
// A TLA+ function with tuple keys arrives as an object whose keys are the tuples as JSON, `{"1":2,"2":0}` for <<2, 0>>.

type Vars = Readonly<Record<string, unknown>>;

/** Whether an open rollback question names the live recipe: a key of props whose first part is the live sha. */
const rollbackOpen = (v: Vars): boolean => {
  const props = v["props"];
  if (typeof props !== "object" || props === null) return false;
  return Object.entries(props).some(([key, status]) => status === "open" && (JSON.parse(key) as Record<string, unknown>)["1"] === v["live"]);
};
const wentLive = (from: Vars, to: Vars): boolean => to["live"] !== from["live"] || to["liveBy"] !== from["liveBy"] || to["prev"] !== from["prev"];

export const title = "Recipe: one pattern on the route recipes/pattern";

/** The recipe kind's status, in the order engine/kinds/recipe.ts derives it. */
export const state = (v: Vars): string =>
  v["held"] !== 0 ? "Held for a person" : v["live"] === 0 ? "None" : rollbackOpen(v) ? "Rollback proposed" : "Live";

export const step = (action: string, from: Vars, to: Vars): string | null => {
  switch (action) {
    case "AgentWrites": return wentLive(from, to) ? "an agent's keep lands live [the gate passes it]" : "the evaluator keeps an agent's write, held for a person";
    case "MaskedWrites": return wentLive(from, to) ? "a call that says person while an agent acts writes it live" : "the evaluator keeps a masked call's write, held for a person";
    case "PersonWrites": return "a person writes it live";
    case "PersonAccepts":
      if (!wentLive(from, to)) return "a person accepts [the holdout check fails]";
      return to["liveCheck"] === "pass" ? "a person accepts [the holdout check passes]" : "a person accepts over a failed holdout check";
    case "MonitorProposes": return "the monitor files a rollback question";
    case "PersonDecides": return "a person answers the rollback question";
    case "PullRenders": return "the signal pull renders the live recipe";
    default: return null;
  }
};

export const title = "Box Durable Object running one program";
const runName = { none: "No run", open: "Run open", waiting: "Waiting on a person", done: "Run done" };
export const state = (v) => [v.life === "asleep" ? "Asleep (hibernated or evicted)" : (v.req === "running" ? "Handling a request" : "Awake, idle"), runName[v.run]];
export const step = (action, from, to) => ({
  Arrive: "a request arrives",
  DoActivity: "an activity completes",
  ReachWait: "every activity done, run waits",
  Finish: "the request ends",
  Answer: "a person answers",
  Crash: "the isolate dies",
  Hibernate: "idle, the object hibernates",
  Done: null,
})[action.split("(")[0]] ?? action;
export const group = (v) => v.run === "waiting" ? "wait" : v.run === "done" ? "done" : "work";
export const colors = { work: "blue", wait: "orange", done: "teal" };

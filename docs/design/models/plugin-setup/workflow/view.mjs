export const title = "Function workflow (for example the weekly product review)";
export const state = (v) => ({ idle: "Idle", due: "Due", blocked: "Blocked on prerequisites", running: "Running", failed: "Failed" })[v.st];
export const step = (a) => ({ TriggerFires: "its schedule, event or request fires", PrereqsMet: "the records it needs go live", Start: "an active worker starts it", RunVerified: "the run's proof verifies", RunFails: "the run fails", PersonSaysRetry: "a person says start again" })[a] ?? null;

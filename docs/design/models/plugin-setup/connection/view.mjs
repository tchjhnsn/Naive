export const title = "Connection (a tool an agent requires or prefers)";
export const state = (v) => ({ declared: "Declared by the agent, not filled", connected: "Connected", failing: "Failing", revoked: "Revoked" })[v.st];
export const step = (a) => ({ PersonConnects: "a person connects a tool for it", CallsFail: "calls to it fail", Recovers: "calls succeed again", PersonRevokes: "a person revokes it" })[a] ?? null;

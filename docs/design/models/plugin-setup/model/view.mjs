export const title = "Model access for hosted agents";
export const state = (v) => ({ unset: "Not set", gateway: "Our gateway", ownKey: "Business's own key", failing: "Failing" })[v.st];
export const step = (a) => ({ PersonPicksGateway: "a person picks our gateway", PersonAddsOwnKey: "a person adds their own key", CallsFail: "model calls fail", Recovers: "calls succeed on the gateway", PersonRevokes: "a person revokes the key" })[a] ?? null;

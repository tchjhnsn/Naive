export const title = "Role (products-agent and every other role)";
export const state = (v) => ({ proposed: "Proposed", temporary: "Temporary, one business", durable: "Durable", retired: "Retired" })[v.st];
export const step = (a) => ({ LeadAdopts: "a lead or person adopts it for this business", PersonPromotes: "a person accepts the promote decision", PersonRetires: "a person retires it", PersonDropsProposal: "a person drops the proposal" })[a] ?? null;

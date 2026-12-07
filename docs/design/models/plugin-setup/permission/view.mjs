export const title = "Permission configuration (one per role, owned by IT)";
export const state = (v) => ({ drafted: "Drafted", active: "Active", widening: "Widening asked, decision open", superseded: "Superseded" })[v.st];
export const step = (a) => ({ PersonActivates: "a person activates it [within the delegation ceiling]", ITAsksToWiden: "IT asks to widen it (security-loosening decision)", PersonAllows: "a person allows", PersonDenies: "a person denies", NewVersion: "a new version replaces it" })[a] ?? null;

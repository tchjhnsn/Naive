export const title = "Digital worker (built)";
export const state = (v) => ({ proposed: "Proposed", active: "Active, writes inside its permission", suspended: "Suspended", ended: "Ended" })[v.st];
export const step = (a) => ({ PersonActivates: "a person activates it", Suspend: "it is suspended", PersonResumes: "a person resumes it", EndOrExpire: "it ends or expires" })[a] ?? null;

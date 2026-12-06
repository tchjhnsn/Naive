export const title = "Decision";
export const state = (v) => ({ open: "Open", decided: "Decided", withdrawn: "Withdrawn" })[v.st];
export const step = (a) => ({
  PersonDecides: "a person picks an option",
  PersonWithdraws: "a person withdraws it",
  PersonReopens: "a person reopens it [Discovery or Validation]",
  PersonReopensWithOverride: "a person reopens it with an override and a reason [past Validation]",
})[a] ?? null;

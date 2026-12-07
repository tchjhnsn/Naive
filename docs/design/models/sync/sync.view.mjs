// How working copy b sees the business store, in the words a founder would use.
const R = ["x", "y"];
const behind = (v) => R.some((r) => v.storeVer[r] > v.base.b[r]);
const ahead = (v) => R.some((r) => v.dirty.b[r]);
const broken = (v) => R.some((r) => v.storeVer[r] <= v.point.b && v.base.b[r] !== v.storeVer[r]);
export const title = "Sync, as working copy b sees the store";
export const state = (v) =>
  broken(v) ? "Point past a write b never pulled"
  : ahead(v) && behind(v) ? "Diverged"
  : ahead(v) ? "Ahead (local edits)"
  : behind(v) ? "Behind (store moved)"
  : "In sync";
const who = (from, to) => {
  for (const c of ["a", "b"]) {
    if (JSON.stringify(from.dirty[c]) !== JSON.stringify(to.dirty[c]) || JSON.stringify(from.base[c]) !== JSON.stringify(to.base[c]) || from.point[c] !== to.point[c]) return c;
  }
  return "?";
};
export const step = (action, from, to) => {
  const c = who(from, to);
  const name = c === "b" ? "b" : "another copy";
  if (action === "Edit") return `${name} edits a record offline`;
  if (action === "Pull") return `${name} pulls`;
  if (action === "PushAccepted") return `${name} pushes, accepted`;
  return action;
};
export const group = (v) => (broken(v) ? "bug" : "ok");
export const colors = { bug: "orange", ok: "blue" };

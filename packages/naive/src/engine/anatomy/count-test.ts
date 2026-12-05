// Tests enumeration and counting of element-anatomy cells (EE-302, A2).
//   node packages/naive/src/engine/anatomy/count-test.ts
import { count, enumerate } from "./count.ts";
import type { Cell, Member } from "./cells.ts";

let fails = 0;
const t = (name: string, ok: boolean, detail?: unknown) => {
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok || detail === undefined ? "" : `  ${JSON.stringify(detail)}`}`);
  if (!ok) fails++;
};

const member = (id: string, state: Member["state"]): Member => ({ id, state });

const cells: Cell[] = [
  { element: "3.5.1.6", level: 4, part: "identity", layer: "framework", state: "built", members: [member("a", "built"), member("b", "verified")] },
  { element: "3.0", level: 1, part: "purpose", layer: "business", state: "declared", members: [member("c", "declared")] },
  { element: "4.2", level: 2, part: "identity", layer: "framework", state: "absent", members: [] },
  { element: "12.1", level: 3, part: "workers", layer: "business", state: "not-applicable", reason: { kind: "not-at-level", rule: "workers.3" }, members: [member("ghost", "built")] },
  { element: "3.1.2", level: 5, part: "skills", layer: "framework", state: "verified", members: [member("d", "verified")] },
];

const ids = (selector: Parameters<typeof enumerate>[1]) => enumerate(cells, selector).map((entry) => entry.member?.id ?? null);

t("element matches one cell's members", ids({ element: "3.5.1.6" }).join() === "a,b");
t("a category matches the element id's first number", ids({ category: "3.0" }).join() === "a,b,c,d", ids({ category: "3.0" }));
t("a category does not match a longer first number", ids({ category: "1.0" }).join() === "" && ids({ category: "12.0" }).join() === "ghost");
t("level matches the cell's level", ids({ level: 4 }).join() === "a,b" && ids({ level: 5 }).join() === "d");
t("part matches the cell's part", ids({ part: "identity" }).join() === "a,b" && ids({ part: "purpose" }).join() === "c");
t("layer matches the cell's layer", ids({ layer: "framework" }).join() === "a,b,d" && ids({ layer: "business" }).join() === "c,ghost");
t("state matches the cell, so a built cell lists every member", ids({ state: "built" }).join() === "a,b");
t("state verified lists the verified cell's members", ids({ state: "verified" }).join() === "d");
t("an absent cell has no members, so that state lists nothing", ids({ state: "absent" }).join() === "");

const na = enumerate(cells, { state: "not-applicable" });
t("not-applicable counts the cell and returns member null", na.length === 1 && na[0]?.element === "12.1" && na[0]?.part === "workers" && na[0]?.layer === "business" && na[0]?.member === null);

t("two selector fields both apply", ids({ element: "3.5.1.6", part: "purpose" }).join() === "" && ids({ element: "3.0", layer: "business" }).join() === "c");
t("count is the length of enumerate", count(cells, { category: "3.0" }) === enumerate(cells, { category: "3.0" }).length && count(cells, { state: "not-applicable" }) === 1 && count(cells, { state: "absent" }) === 0);

console.log(fails ? `${fails} failed` : "element anatomy count: all pass");
process.exitCode = fails ? 1 : 0;

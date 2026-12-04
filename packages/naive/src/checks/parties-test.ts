// Tests the party record type (packages/naive/src/records/party.schema.json) and the party rules of
// packages/naive/src/checks/check-ventures.ts: the schema takes an organization and a person and refuses the
// combinations its kind forbids, and on copies of the software example a relationship record naming an unknown party
// fails, as does a person who is a member of anything but an organization.
//
//   node packages/naive/src/checks/parties-test.ts

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ROOT } from "../records/index.ts";
import { validateValue } from "../records/validate.ts";

let failures = 0;
const test = (name: string, fn: () => void) => {
  try {
    fn();
    console.log(`ok   ${name}`);
  } catch (e) {
    failures++;
    console.log(`FAIL ${name}\n     ${(e as Error).message.split("\n").join("\n     ")}`);
  }
};

const valid = (party: object) => validateValue("party.schema.json", party).status === 0;
const org = { id: "fabrikam", kind: "organization", name: "Fabrikam", legal_name: "Fabrikam, Inc.", website: "https://fabrikam.example", country: "US", identifiers: [{ scheme: "LEI", value: "5493001KJTIIGC8Y1R12" }] };
const person = { id: "ana", kind: "person", name: "Ana", member_of: ["fabrikam"] };

test("the schema takes an organization and a person", () => {
  assert.ok(valid(org), validateValue("party.schema.json", org).stdout);
  assert.ok(valid(person), validateValue("party.schema.json", person).stdout);
});

test("the schema refuses what a party's kind forbids", () => {
  assert.ok(!valid({ ...org, member_of: ["other"] }), "an organization with member_of passed");
  assert.ok(!valid({ ...person, website: "https://ana.example" }), "a person with a website passed");
  assert.ok(!valid({ ...person, legal_name: "Ana Example" }), "a person with a legal name passed");
  assert.ok(!valid({ id: "x", name: "No kind" }), "a party with no kind passed");
  assert.ok(!valid({ ...org, email: "hello@fabrikam.example" }), "a party with an email passed");
});

const relay = "ventures/relay";
/** Runs check-ventures on a copy of the software example after `edit` changes it. */
function checkCopy(edit: (_venture: string) => void): { status: number | null; out: string } {
  const ws = mkdtempSync(join(tmpdir(), "naive-parties-"));
  cpSync(join(ROOT, "packages/naive/src/records/examples/software"), ws, { recursive: true });
  edit(join(ws, relay));
  const p = spawnSync("node", [join(ROOT, "packages/naive/src/checks/check-ventures.ts"), ws], { encoding: "utf8" });
  return { status: p.status, out: p.stdout + p.stderr };
}
const writeJson = (file: string, value: unknown) => writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);

test("the software example's party and the account that names it pass", () => {
  const r = checkCopy(() => {});
  assert.equal(r.status, 0, r.out);
});

test("an artifact reader that names no party fails, naming it", () => {
  const r = checkCopy((v) => {
    mkdirSync(join(v, "artifacts"), { recursive: true });
    writeJson(join(v, "artifacts/one.json"), { id: "one", readers: ["parties/ghost.json"] });
  });
  assert.equal(r.status, 1);
  assert.match(r.out, /relay\/artifacts\/one: readers parties\/ghost\.json names ghost, which is no party of this venture/);
});

test("a relationship record that names an unknown party fails, naming it", () => {
  const account = checkCopy((v) => {
    const f = join(v, "accounts/fabrikam/account.json");
    writeJson(f, { ...JSON.parse(readFileSync(f, "utf8")), party: "contoso" });
  });
  assert.equal(account.status, 1);
  assert.match(account.out, /relay\/accounts\/fabrikam: party contoso is no party of this venture/);
  const supplier = checkCopy((v) => {
    mkdirSync(join(v, "supply-chain/suppliers"), { recursive: true });
    writeJson(join(v, "supply-chain/suppliers/printer.json"), { id: "printer", name: "Printer", supplies: ["packaging"], status: "candidate", party: "nobody" });
  });
  assert.equal(supplier.status, 1);
  assert.match(supplier.out, /relay\/supply-chain\/suppliers\/printer: party nobody is no party of this venture/);
  const customer = checkCopy((v) => {
    mkdirSync(join(v, "customers"), { recursive: true });
    writeJson(join(v, "customers/fabrikam.json"), { id: "fabrikam", name: "Fabrikam", party: "fabrikam" });
    writeJson(join(v, "customers/ghost.json"), { id: "ghost", name: "Ghost", party: "ghost" });
  });
  assert.equal(customer.status, 1);
  assert.match(customer.out, /relay\/customers\/ghost: party ghost is no party of this venture/);
  assert.doesNotMatch(customer.out, /customers\/fabrikam/);
});

test("a person's member_of names organizations of the venture only", () => {
  const r = checkCopy((v) => {
    writeJson(join(v, "parties/ana.json"), person);
    writeJson(join(v, "parties/ben.json"), { id: "ben", kind: "person", name: "Ben", member_of: ["ana", "contoso"] });
  });
  assert.equal(r.status, 1);
  assert.match(r.out, /relay\/parties\/ben: member of ana, which is a person; a person is a member of organizations only/);
  assert.match(r.out, /relay\/parties\/ben: member of contoso, which is no party of this venture/);
  assert.doesNotMatch(r.out, /parties\/ana:/, "ana, a member of the organization fabrikam, was reported");
});

if (failures) {
  console.log(`\n${failures} failed`);
  process.exit(1);
}
console.log("\nall passed");

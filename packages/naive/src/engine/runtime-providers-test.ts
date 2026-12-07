// Tests providerProfiles (EE-304) on small connections. The expected rules are the ones the design names:
// GET when access has no writes, read-write methods otherwise, and no rule for an action that names an approval class.
// Only a connection in state connected is profiled (EE-307), which is the checked model's UsedOnlyWhenConnected.
//
//   node packages/naive/src/engine/runtime-providers-test.ts

import { providerProfiles, READ_ONLY_METHODS, READ_WRITE_METHODS, type ProfileConnection, type ProviderProfile } from "./runtime-providers.ts";

let failed = 0;
const t = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const mailer = (over: Partial<ProfileConnection> = {}): ProfileConnection => ({
  id: "mailer",
  cluster: "messaging-delivery",
  system: "the venture's email provider",
  status: "connected",
  access: { reads: [{ what: "delivery status", scope: "messages:read" }], writes: [] },
  actions: [
    { id: "send-update", kind: "send", approval: "public-commitment" },
    { id: "add-contact", kind: "create", approval: null },
  ],
  endpoints: [{ host: "api.example.com", port: 443, protocol: "https" }],
  ...over,
});

const secret = "PAYMENTS_WEBHOOK_SECRET";
const wide = {
  ...mailer(),
  events: [{ name: "delivered", signature: { method: "hmac-sha256", secret } }],
  note: "the key is " + secret,
};

const one = (functionId: string, c: ProfileConnection = mailer()): ProviderProfile | undefined => providerProfiles([c], functionId)[0];

const readOnly = one("marketing-and-sales", wide as ProfileConnection);
t("a function the cluster names gets one profile", readOnly?.connection === "mailer" && readOnly.name === "the venture's email provider", readOnly);
t("read-only access is a GET rule", same(readOnly?.rules[0], { kind: "rest", methods: [...READ_ONLY_METHODS] }), readOnly?.rules);
t("an action with no approval class is its own rule", readOnly?.rules.some((r) => r.kind === "action" && r.id === "add-contact" && r.action === "create") === true, readOnly?.rules);
t("an action with an approval class adds no rule", readOnly?.rules.every((r) => r.kind === "rest" || r.id !== "send-update") === true && !JSON.stringify(readOnly).includes("public-commitment"), readOnly);
t("a profile carries the hosts and never a secret or a scope", same(readOnly?.hosts, [{ host: "api.example.com", port: 443, protocol: "https" }]) && !JSON.stringify(readOnly).includes(secret) && !JSON.stringify(readOnly).includes("messages:read"), readOnly);

const writing = one("customer-service", mailer({
  access: { reads: [{ what: "delivery status", scope: "messages:read" }], writes: [{ what: "send a message", scope: "messages:send" }] },
  endpoints: [{ host: "api.example.com", port: 443, protocol: "https" }, { host: "mcp.example.com", port: 443, protocol: "mcp" }],
}));
t("a write grant is a read-write REST rule, and an mcp host is still a host", same(writing?.rules[0], { kind: "rest", methods: [...READ_WRITE_METHODS] }) && writing?.hosts.length === 2 && writing.hosts[1].protocol === "mcp", writing);

t("a function the cluster does not name gets nothing", providerProfiles([mailer()], "finance").length === 0);
t("a connection with no endpoints is left out", providerProfiles([mailer({ endpoints: undefined }), mailer({ id: "empty", endpoints: [] })], "products").length === 0);
t("a cluster the catalog lacks is left out", providerProfiles([mailer({ cluster: "telepathy" })], "products").length === 0);

const named = one("products", mailer({ system: undefined, title: "Product email" }));
t("the name is the system, else the title, else the id", named?.name === "Product email" && one("products", mailer({ system: undefined, title: undefined }))?.name === "mailer", named);

const both = providerProfiles([
  mailer({ id: "first" }),
  mailer({ id: "second", cluster: "money-and-books" }),
  mailer({ id: "third" }),
], "marketing-and-sales");
t("profiles keep connection order and skip one the function does not own", both.map((p) => p.connection).join(",") === "first,third", both);

const omitted = one("marketing-and-sales", mailer({ actions: [{ id: "pay-invoice", kind: "payment", approval: "spend-money" }] }));
t("a profile of only approval actions has the REST rule and no action rule", omitted?.rules.length === 1 && omitted.rules[0].kind === "rest", omitted?.rules);

for (const status of ["declared", "failing", "revoked"] as const) {
  t(`a ${status} connection is left out`, providerProfiles([mailer({ status })], "marketing-and-sales").length === 0);
}
t("a connection with no status reads as declared and is left out", providerProfiles([mailer({ status: undefined })], "marketing-and-sales").length === 0);
t("only the connected connections are profiled", providerProfiles([
  mailer({ id: "down", status: "failing" }),
  mailer({ id: "live" }),
  mailer({ id: "gone", status: "revoked" }),
], "marketing-and-sales").map((p) => p.connection).join(",") === "live");

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("provider profiles hold.");

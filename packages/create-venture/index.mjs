#!/usr/bin/env node
// create-venture: Naive's generator, the way create-next-app is Next.js's (I-1, I-3, I-7, EE-082). Before
// anything is scaffolded it asks what you are building (described in a few words and classified by a
// model, or picked from the list) and what role you hold, then who else is founding it, the phase, and
// which functions (hats) each person owns. The venture type decides the packages and first decisions:
// a VC fund starts with a thesis and terms, a software startup with its product questions.
//
//   npx create-venture [dir] [--yes] [--type <type> | --describe "<a few words>"] [--role <role>]
//                      [--name "<your name>"] [--by <person>] [--team "<name>, <name>"] [--phase <phase>]
//                      [--source <function>=<system>[:<address>],... ...]
//                      [--layers a,b] [--legal-form <form>] [--dump <file>] [--observed | --mode observed|run]
//                      [--use-npm | --use-pnpm | --use-yarn | --use-bun] [--skip-install] [--no-git]
//                      [--framework <spec>] [--reset-preferences] [--venture-name "<name>"] [--no-workspace]
//                      [--door <door>] [--account <id>] [--observed] [--mode observed|run]
//                      [--layout structured|flat|hidden]
//
// --layout hidden is the business folder (docs/design/PLUGIN_SETUP_AND_BUSINESS_FOLDER_2026-12-06.md section 4): the
// whole store under .naive/, and at the top only what a person reads, one folder per function with the rules its
// agents follow. So it gets no src/ and no .vscode/, and its .gitignore does not ignore the store. It still gets a
// package.json and an install, because npm and npx read a project's manifest and its bins only at the project's
// root, and .mcp.json runs the store's one door as `npx naive mcp` there.
//
// venture.json mode (EE-193) is run unless --observed or --mode says otherwise. --mode observed|run is the
// explicit form and is passed through to init-venture. --observed writes observed. The two disagreeing is
// refused. This is not people.json mode (solo or team) and not the loop mode.
//
// --name is the subject written into people/. It is not the provenance agent. The agent is the process:
// MENTURA_ACTOR, MENTURA_ACTOR_ID, MENTURA_MODEL, MENTURA_SESSION, MENTURA_HARNESS. An agent process is
// kind agent. A person process is kind person. --by names a person only when that process is a person and
// MENTURA_ACTOR_ID is unset. An agent ignores --by.
// --door names the interface when it is not the CLI. With MENTURA_ACTOR unset the provenance kind is
// unverified. A command does not claim person. --account names the account a door checked, which is a person.
// --help prints this usage and writes nothing.
// --joined YYYY-MM-DD --joined-source <where> sets an observed person's join date. Without both, joined is null.
// An observed venture does not make the named person the workspace owner. The owner is the writing person, or null.
// --source says where a function keeps its truth (packages/naive/src/engine/systems-catalog.json), recorded as pointers in
// knowledge/sources.json: --source products=local-repo:../app,github:acme/app,vercel:acme/app
// --source finance=rho. A system whose sync command the app names (NAIVE_SYNC_<SYSTEM>, packages/naive/src/core/sync.ts)
// is synced at setup and recorded as connected; any other system is recorded as pointed.
//
// --yes takes the recommended defaults: a software startup, you as its solo founder wearing every hat,
// the discovery phase, the type's packages, checks on, and AGENTS.md. --describe classifies only when
// a judge answers (NAIVE_JUDGE_CMD, through the judge seam, EE-252); otherwise pick with --type. Answers are kept in
// ~/.config/naive/create-venture.json, so the next venture can reuse them.

import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
// The framework: the checkout this package sits in, or the installed naive-framework package. Node does not strip
// types under node_modules, so an installed framework runs from its compiled copy, dist/ (EE-159).
const framework = (() => {
  const checkout = resolve(here, "../..");
  const root = existsSync(join(checkout, "packages/naive/src/engine/init-venture.ts")) ? checkout
    : (() => { try { return dirname(fileURLToPath(import.meta.resolve("naive-framework/package.json"))); } catch { return null; } })();
  if (!root) return null;
  return root.split(sep).includes("node_modules") && existsSync(join(root, "dist/package.json")) ? join(root, "dist") : root;
})();
if (!framework) { console.error("create-venture could not find the Naive framework (naive-framework) to create the venture with"); process.exit(1); }
const fw = JSON.parse(readFileSync(join(framework, "package.json"), "utf8"));
// A framework module by its source path. The compiled copy names a .ts module .mjs (outPath in scripts/build.ts).
const fwModule = (path) => join(framework, existsSync(join(framework, path)) ? path : path.replace(/\.ts$/, ".mjs"));
const { layers: PHASE_LAYERS } = JSON.parse(readFileSync(join(framework, "packages/naive/src/engine/scaffold/defaults.json"), "utf8"));
const PHASES = Object.keys(PHASE_LAYERS);
const LAYERS = ["purpose", "knowledge", "operations", "evidence", "governance", "interface"];
// The legal forms venture.json accepts, from its schema, so the question can only offer valid answers. The schema is
// found through the framework's record types resolver, which knows where the record types sit in that version.
const { readSchema } = await import(fwModule("packages/naive/src/records/index.ts"));
const FORMS = readSchema("venture").properties.form.properties.legal_form.enum;

const argv = process.argv.slice(2);
if (argv.includes("--help") || argv.includes("-h")) {
  const head = [];
  for (const line of readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n")) {
    if (line.startsWith("#!")) continue;
    if (line.startsWith("//")) head.push(line.replace(/^\/\/ ?/, ""));
    else if (head.length) break;
  }
  console.log(head.join("\n"));
  process.exit(0);
}
const opt = (n) => { const i = argv.indexOf(`--${n}`); return i >= 0 ? argv[i + 1] : undefined; };
const flag = (n) => argv.includes(`--${n}`);
const valued = new Set(["phase", "layers", "legal-form", "dump", "framework", "type", "describe", "role", "name", "by", "team", "layout", "venture-name", "door", "account", "mode", "joined", "joined-source", "source"]);
// --rho-fixture is the flag the Get Started page names. The sync command's own answer is what marks a source a fixture.
const booleans = new Set(["help", "h", "observed", "yes", "skip-install", "no-git", "no-workspace", "reset-preferences", "use-npm", "use-pnpm", "use-yarn", "use-bun", "rho-fixture"]);
const positional = argv.filter((a, i) => !a.startsWith("--") && !(i > 0 && valued.has(argv[i - 1].slice(2))));
const bold = (s) => (process.stdout.isTTY ? `\x1b[1m${s}\x1b[22m` : s);
const cyan = (s) => (process.stdout.isTTY ? `\x1b[36m${s}\x1b[39m` : s);
const fail = (m) => { console.error(m); process.exit(1); };
// An unknown flag is not a value and not a directory. Leaving it on the floor used to write mode run.
const unknownFlags = [];
for (let i = 0; i < argv.length; i++) {
  const arg = argv[i];
  if (arg === "-h") continue;
  if (!arg.startsWith("-")) continue;
  const name = arg.startsWith("--") ? arg.slice(2) : "";
  if (valued.has(name)) { i += 1; continue; }
  if (booleans.has(name)) continue;
  unknownFlags.push(arg);
}
if (unknownFlags.length) fail(`unknown flag ${unknownFlags.join(" ")}`);
const modeAt = argv.indexOf("--mode");
const askedMode = modeAt < 0 ? undefined : argv[modeAt + 1];
if (modeAt >= 0 && askedMode !== "observed" && askedMode !== "run") fail(`unknown mode ${askedMode ?? ""}: observed or run`);
if (flag("observed") && askedMode === "run") fail("--observed writes observed, and --mode run says run");
const ventureMode = askedMode === "observed" || askedMode === "run" ? askedMode : (flag("observed") ? "observed" : "run");
const joinedOn = opt("joined");
const joinedSource = opt("joined-source");
if (ventureMode === "observed" && joinedOn && !joinedSource) fail("--joined needs --joined-source on an observed venture");
if (ventureMode === "observed" && joinedSource && !joinedOn) fail("--joined-source needs --joined");
if (joinedOn && !/^\d{4}-\d{2}-\d{2}$/.test(joinedOn)) fail(`--joined ${joinedOn} is not a date`);
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// Preferences, so a second venture can reuse the first one's answers (create-next-app's "reuse previous settings").
const prefsFile = join(process.env.XDG_CONFIG_HOME ?? join(homedir(), ".config"), "naive", "create-venture.json");
if (flag("reset-preferences")) { rmSync(prefsFile, { force: true }); console.log("Preferences reset."); if (!positional.length) process.exit(0); }
const prefs = (() => { try { return JSON.parse(readFileSync(prefsFile, "utf8")); } catch { return null; } })();

// CREATE_VENTURE_PROMPTS=1 asks the questions with piped input, so tests can answer them.
const interactive = ((process.stdin.isTTY && process.stdout.isTTY) || process.env.CREATE_VENTURE_PROMPTS === "1") && !flag("yes");
// At a terminal, readline asks; with piped answers (CREATE_VENTURE_PROMPTS=1), each line answers the next question.
const piped = interactive && !process.stdin.isTTY ? readFileSync(0, "utf8").split("\n") : null;
const rl = interactive && !piped ? createInterface({ input: process.stdin, output: process.stdout }) : null;
const ask = async (q, fallback) => {
  const prompt = `${cyan("?")} ${bold(q)} ${fallback ? `(${fallback}) ` : ""}`;
  const a = piped ? (process.stdout.write(prompt + "\n"), (piped.shift() ?? "")) : await rl.question(prompt);
  return a.trim() || fallback;
};
const choose = async (q, options, fallback) => {
  const a = await ask(`${q} ${options.join(" / ")}`, fallback);
  if (!options.includes(a)) { console.log(`  choose one of: ${options.join(", ")}`); if (piped && !piped.length) fail("no answer left to choose with"); return choose(q, options, fallback); }
  return a;
};

// 1. The name and the directory. The defaults are "My first venture" in my-first-venture/, and either can
// be renamed later; a directory given on the command line names the venture unless --venture-name does.
const FIRST = "My first venture";
const WORKSPACE_FILE = "naive-workspace.json";
let target = positional[0];
let ventureName = opt("venture-name");
if (!target) {
  ventureName ??= interactive ? await ask("What is your venture named?", FIRST) : FIRST;
  target = slug(ventureName);
}
const dir = resolve(target);
ventureName ??= basename(dir);
const id = slug(basename(dir));
if (!id) fail(`${basename(dir)} has no letters or digits to make a venture id from`);
// The start of the folder is the start kind (packages/naive/src/engine/kinds/start.ts): this run reads its state and
// asks its table, and holds init's claim until its own writes are done. An older framework has no kind, so its init
// releases the claim itself and this run removes nothing on a failure.
const startKind = existsSync(fwModule("packages/naive/src/engine/kinds/start.ts"));
const claimApi = startKind ? await import(fwModule("packages/naive/src/engine/start-claim.ts")) : null;
const kindApi = startKind ? await import(fwModule("packages/naive/src/engine/kinds/start.ts")) : null;
const { runSync: runEffect } = startKind ? await import(fwModule("packages/naive/src/core/effect/run.ts")) : { runSync: null };
// A framework with the stale claim asks checkFolder, which lets a folder whose lock names a run that is gone, and that
// holds nothing else, through to init-venture, which takes it over; an older one is asked as before.
const checked = claimApi?.checkFolder ? runEffect(claimApi.checkFolder(dir))
  : claimApi ? { from: runEffect(claimApi.observe(dir)), refused: null } : { from: existsSync(dir) && readdirSync(dir).length ? "filled" : "unclaimed", refused: null };
const seen = checked.from;
if (seen === "filled") fail(`${dir} already exists and is not empty. create-venture only creates new ventures; to bring an existing project in, create one here and run naive port or naive migrate.`);
if (checked.refused) fail(`${dir} ${checked.refused}`);
if (seen !== "unclaimed" && seen !== "stale") fail(`${dir} ${kindApi.transition(seen, "claim", { owner: true, entries: [] }).refused}`);
// The folders missing on the way to dir before this run, the deepest first: dir itself when it is missing, then its parents.
const missing = [];
for (let p = dir; !existsSync(p) && dirname(p) !== p; p = dirname(p)) missing.push(p);
// A workspace file that does not parse stops here, before the venture folder is made.
const { ensureWorkspace, addVenture, findWorkspace, loadWorkspace } = await import(fwModule("packages/naive/src/engine/workspace.ts"));
let ownWorkspace = null;
if (!flag("no-workspace")) try { ownWorkspace = findWorkspace(dirname(dir)); if (ownWorkspace) loadWorkspace(ownWorkspace); } catch (e) { fail(e.message); }

// The framework's registries: venture types, roles and functions (EE-082).
const { types: TYPES, roles: ROLES, classify, canClassify } = await import(fwModule("packages/naive/src/engine/venture-type.ts")).then((m) => ({ types: m.types(), roles: m.roles(), classify: m.classify, canClassify: m.canClassify }));
const DEPARTMENTS = JSON.parse(readFileSync(join(framework, "packages/naive/src/functions/departments.json"), "utf8")).departments;
const deptLabel = (d) => DEPARTMENTS.find((x) => x.id === d)?.label ?? d;
const roleOf = (r) => ROLES.find((x) => x.id === r);

// 2. What you are building: in a few words for the model, or from the list. Nothing is scaffolded until it is set.
let vtype = opt("type") ? TYPES.find((t) => t.id === opt("type")) : null;
if (opt("type") && !vtype) fail(`unknown venture type ${opt("type")}: one of ${TYPES.map((t) => t.id).join(", ")}`);
const pickFromList = async () => {
  TYPES.forEach((t, i) => console.log(`  ${String(i + 1).padStart(2)}. ${t.label}: ${t.description}`));
  const a = await ask("Which kind of venture is it? (number or id)", "1");
  const t = TYPES[Number(a) - 1] ?? TYPES.find((x) => x.id === a);
  if (!t) { console.log("  choose a number from the list"); if (piped && !piped.length) fail("no answer left to choose with"); return pickFromList(); }
  return t;
};
const classified = async (words) => {
  if (!canClassify()) { console.log("  (no judge, NAIVE_JUDGE_CMD, so pick from the list)"); return null; }
  try {
    // The founder typed the words to be classified, which is their consent to send them (EE-252).
    const c = await classify(words, { send: true });
    if (c.uncertain) { console.log(`  not sure what kind of venture that is (best guess ${c.ranked[0].label}, ${Math.round(c.ranked[0].p * 100)}%), so pick from the list`); return null; }
    return TYPES.find((t) => t.id === c.best.id);
  } catch (e) { console.log(`  ${e.message}; pick from the list`); return null; }
};
if (!vtype && opt("describe")) {
  vtype = await classified(opt("describe"));
  if (!vtype && !interactive) fail(`could not classify "${opt("describe")}": pass --type, one of ${TYPES.map((t) => t.id).join(", ")}`);
  if (vtype) console.log(`  ${opt("describe")}: a ${vtype.label.toLowerCase()}`);
}
if (!vtype && interactive) {
  const words = await ask("What are you building? Describe it in a few words, or press Enter to pick from the list", "");
  if (words) {
    const t = await classified(words);
    if (t && (await choose(`That sounds like a ${t.label.toLowerCase()}. Is that right?`, ["yes", "no"], "yes")) === "yes") vtype = t;
  }
  if (!vtype) vtype = await pickFromList();
}
// --yes with no type: the recommended default, a software startup.
if (!vtype) vtype = TYPES.find((t) => t.id === "software-startup");

// 3. Your role in it, from the roles this type has. Investors are a role too: a general partner runs a fund.
let role = opt("role") ?? (interactive ? await choose("What is your role in it?", vtype.roles, vtype.default_role) : vtype.default_role);
if (!vtype.roles.includes(role)) fail(`a ${vtype.label.toLowerCase()} has no ${role} role: one of ${vtype.roles.join(", ")}`);

// 4. You, and whether you are building it solo or with a team.
// A git identity is not a person's name (a cloud session's is "claude"), so the founder is asked, or is "Founder" until named.
// --observed (or --mode observed) records the named people as subjects. Owners stay unknown. --mode run writes run.
const modeName = opt("mode");
if (modeName && modeName !== "observed" && modeName !== "run") fail(`unknown mode ${modeName}: observed or run`);
const observed = flag("observed") || modeName === "observed";
const me = opt("name") ?? (interactive ? await ask("What is your name?", "Founder") : "Founder");
let others = opt("team") ? opt("team").split(",").map((x) => x.trim()).filter(Boolean) : [];
if (!opt("team") && interactive && (await choose("Are you building it solo or with a team?", ["solo", "team"], prefs?.mode ?? "solo")) === "team") {
  others = (await ask("Who else is founding it? (names, comma separated)", "")).split(",").map((x) => x.trim()).filter(Boolean);
  if (!others.length) console.log("  no other names, so you are building it solo");
}
const mode = others.length ? "team" : "solo";
const coRole = vtype.id === "vc-fund" ? "general-partner" : "co-founder";
const people = [{ id: slug(me) || "founder", name: me, role }, ...others.map((n) => ({ id: slug(n), name: n, role: coRole }))];
if (new Set(people.map((p) => p.id)).size !== people.length) fail("two people would have the same id; give each a distinct name");

// 5. The phase, the hats, and the rest of the defaults (I-3, I-7).
const recommended = { phase: "discovery", layers: null, legalForm: null, dump: null };
let answers = { ...recommended };
const given = opt("phase") || opt("layers") || opt("legal-form") || opt("dump");
if (given) answers = { phase: opt("phase") ?? "discovery", layers: opt("layers") ?? null, legalForm: opt("legal-form") ?? null, dump: opt("dump") ?? null };
else if (interactive) answers.phase = await choose("Which phase is the venture in?", PHASES, prefs?.phase ?? "discovery");
// The layout (EE-086): structured (knowledge/, meta/, the org chart in venture.json) unless --layout flat.
// hidden is the business folder (docs/design/PLUGIN_SETUP_AND_BUSINESS_FOLDER_2026-12-06.md section 4): the whole
// store under .naive/, with the rules the founder's agents read the only files they see.
const layout = opt("layout") ?? "structured";
if (!["flat", "structured", "hidden"].includes(layout)) fail(`unknown layout ${layout}: structured, flat or hidden`);
const structured = layout === "structured";
// A solo founder owns every function; on a team, each function is asked once. In the structured layout the
// functions are the org chart's (one per package, flat) and ownership goes in venture.json; in the flat one,
// the catalog's departments, worn as hats in people/.
const fnIds = structured ? vtype.packages : vtype.departments;
const fnLabel = (f) => (structured ? f : deptLabel(f));
const owners = people.filter((p) => roleOf(p.role)?.owns_when_solo);
const ownerOf = {};
for (const p of people) p.hats = [];
// An observed venture does not hand functions or hats to the named person. A run venture keeps solo ownership.
if (!observed && (owners.length === 1 || !interactive)) for (const f of fnIds) { ownerOf[f] = owners[0]?.id ?? null; owners[0]?.hats.push(f); }
else if (!observed) for (const f of fnIds) {
  const who = await choose(`Who owns ${fnLabel(f)}?`, owners.map((p) => p.id), owners[0].id);
  ownerOf[f] = who;
  owners.find((p) => p.id === who).hats.push(f);
}
// 6. Where each function keeps its truth (EE-083): pointers to its systems of record, in the founder's words when none fits.
const CATALOG = JSON.parse(readFileSync(join(framework, "packages/naive/src/engine/systems-catalog.json"), "utf8"));
const asked = [...vtype.departments.filter((d) => CATALOG.functions[d]), "legal"];
const parseSystems = (text) => {
  const items = text.split(",").map((x) => x.trim()).filter(Boolean);
  const systems = items.map((x) => { const i = x.indexOf(":"); const sys = i < 0 ? x : x.slice(0, i); return CATALOG.systems[sys] ? { system: sys, ...(i < 0 ? {} : { address: x.slice(i + 1) }) } : null; });
  return systems.every(Boolean) ? { systems } : { systems: [], note: text.trim() };
};
const functions = {};
const sourceFlags = argv.flatMap((a, i) => (a === "--source" ? [argv[i + 1]] : []));
for (const f of sourceFlags) {
  const [fn, ...rest] = f.split("=");
  if (!CATALOG.functions[fn]) fail(`--source ${f}: ${fn} is not a function systems are kept for (${Object.keys(CATALOG.functions).join(", ")})`);
  functions[fn] = parseSystems(rest.join("="));
  for (const s of functions[fn].systems) if (!CATALOG.functions[fn].includes(s.system)) fail(`--source ${f}: ${s.system} is not offered for ${fn} (${CATALOG.functions[fn].join(", ")})`);
}
if (interactive && !sourceFlags.length) {
  console.log("\nNow point Naive at where each function keeps its truth. Name systems (comma separated, add :address if you know it), type none, or say it in your own words.");
  for (const fn of asked) {
    const options = CATALOG.functions[fn];
    const a = await ask(`Where is the source of truth for ${fn === "legal" ? "legal documents" : deptLabel(fn)}? ${options.join(" / ")} / none`, "none");
    if (a.toLowerCase() === "none") continue;
    functions[fn] = parseSystems(a);
  }
}

if (interactive && !given) {
  const modes = prefs ? ["recommended", "previous", "customize"] : ["recommended", "customize"];
  const pick = await choose("Would you like to use the recommended Naive defaults for the rest?", modes, "recommended");
  if (pick === "previous") answers = { ...answers, layers: prefs.layers ?? null, legalForm: prefs.legalForm ?? null };
  if (pick === "customize") {
    const l = await ask(`Which layers should be on? (comma separated, from ${LAYERS.join(", ")}; empty for the defaults)`, "");
    answers.layers = l || null;
    const f = await choose("Is the venture a legal entity yet?", FORMS, "none");
    answers.legalForm = f === "none" ? null : f;
    const d = await ask("Paste the path of an idea dump to start from (optional)", "");
    answers.dump = d || null;
  }
}
if (!PHASES.includes(answers.phase)) fail(`unknown phase ${answers.phase}: one of ${PHASES.join(", ")}`);
if (answers.dump && !existsSync(resolve(answers.dump))) fail(`no idea dump at ${answers.dump}`);
if (answers.legalForm && !FORMS.includes(answers.legalForm)) fail(`unknown legal form ${answers.legalForm}: one of ${FORMS.join(", ")}`);

// 3. The package manager: the flag, else whichever ran this (npm_config_user_agent), else npm.
const pm = ["npm", "pnpm", "yarn", "bun"].find((p) => flag(`use-${p}`)) ?? (process.env.npm_config_user_agent ?? "").split("/")[0].replace(/^npx$/, "npm") ?? "npm";
const manager = ["npm", "pnpm", "yarn", "bun"].includes(pm) ? pm : "npm";
rl?.close();

// 4. The venture itself, by the framework's own scaffold.
console.log(`\nCreating a new ${vtype.label.toLowerCase()} in ${bold(dir)}, with ${observed ? "no people and no owner named" : mode === "solo" ? `${me} as its ${role}, wearing every hat` : `${people.length} founders`}.\n`);
const initScript = fwModule("packages/naive/src/engine/init-venture.ts");
const init = spawnSync("node", [initScript, dir, id, "--phase", answers.phase, "--type", vtype.id, "--layout", layout, "--mode", ventureMode, ...(startKind ? ["--hold"] : []),
  ...(answers.layers ? ["--layers", answers.layers] : []), ...(answers.legalForm ? ["--legal-form", answers.legalForm] : [])], { encoding: "utf8" });
if (init.status !== 0) fail((init.stderr || init.stdout).trim());
// init-venture finished, so this run holds the folder (docs/design/models/start/Start.tla). Until the install starts, a
// failure is the claimant's fail on the start kind, and undo (packages/naive/src/engine/start-claim.ts) removes what
// this run made: every entry in dir, then the claim, then each folder that was missing, only while it is empty, so
// nothing a person or another run put beside dir is removed. An install failure keeps the folder on purpose: the
// message tells the person to run the install there.
const held = { dir, made: missing };
let building = true;
process.on("exit", (code) => { if (building && code !== 0 && claimApi) runEffect(claimApi.undo(held)); });
// Where each logical file sits in this venture's layout (packages/naive/src/core/venture-paths.ts). It is read
// before the venture record, because the hidden layout keeps that record at .naive/business.json.
const { ventureFile: vf, physical, ventureIgnore } = await import(fwModule("packages/naive/src/core/venture-paths.ts"));
const vfile = vf(dir, "venture.json");
const venture = JSON.parse(readFileSync(vfile, "utf8"));
venture.name = ventureName;
if (mode === "team") venture.members = people.slice(1).map((p) => ({ role: p.role === "general-partner" ? "partner" : p.role, kind: "person" }));
// The org chart (EE-086): each function's owner. Hats are read from here, never stored twice.
if (structured) for (const f of Object.keys(venture.functions ?? {})) venture.functions[f].owner = observed ? null : (ownerOf[f] ?? null);
writeFileSync(vfile, JSON.stringify(venture, null, 2) + "\n");

// people/: the roster and one file per founder, the venture.json of human capital (EE-082).
// An observed venture creates no people. A placeholder Founder is a guess, and joined is not today.
const { record } = await import(fwModule("packages/naive/src/core/provenance.ts"));
const { authorFromProcess } = await import(fwModule("packages/naive/src/terms/authorship.ts"));
const today = new Date().toISOString().slice(0, 10);
const door = opt("door") ?? "cli";
const account = opt("account");
// The process wins over the door. A CLI door, or an account, claims a person only when MENTURA_ACTOR is unset.
const claim = door === "cli" || account ? "person" : "unverified";
const founderKind = claim;
const asAuthor = authorFromProcess({ via: door, by: opt("by"), account, claim });
if (!observed) {
  mkdirSync(vf(dir, "people/founders"), { recursive: true });
  const joined = joinedOn ?? today;
  for (const p of people.filter((x) => roleOf(x.role)?.founder)) {
    p.founder_file = `people/founders/${p.id}.json`;
    writeFileSync(vf(dir, p.founder_file), JSON.stringify({ id: p.id, name: p.name, role: p.role, ...(structured ? {} : { hats: p.hats }), joined, ...(joinedSource ? { joined_source: joinedSource } : {}) }, null, 2) + "\n");
    record(dir, { entity: p.founder_file, route: `people/founders/${p.id}`, activity: "write", agent: asAuthor, note: `${p.name}, ${p.role}, as answered at create-venture` });
  }
  writeFileSync(vf(dir, "people/people.json"), JSON.stringify({ venture: id, mode, people: people.map(({ id: pid, name, role: r, hats, founder_file }) => ({ id: pid, name, role: r, ...(structured ? {} : { hats }), ...(founder_file ? { founder_file } : {}) })), updated: today }, null, 2) + "\n");
  record(dir, { entity: "people/people.json", route: "people", activity: "write", agent: asAuthor, note: `${mode}: ${people.map((p) => `${p.name} (${p.role})`).join(", ")}` });
  // Only a person process approves. An agent, or an unset process, does not record the named founder as the author.
  if (asAuthor.kind === "person") {
    const { approve, decisionFile } = await import(fwModule("packages/naive/src/engine/decisions.ts"));
    const answered = [{ id: "founding-team", option: mode === "solo" ? "Solo" : "Cofounders" }];
    for (const { id: decision, option } of answered) {
      const file = decisionFile(dir, decision);
      if (!file) continue;
      const answer = (JSON.parse(readFileSync(vf(dir, file), "utf8")).options ?? []).find((o) => o.split(":")[0] === option);
      if (!answer) fail(`${file} offers no option for ${option}`);
      const r = approve(dir, decision, { by: people[0].id, answer, via: door, unverified: founderKind === "unverified", ...(account ? { account } : {}), note: `decided ${decision} from the founder's answer at create-venture: ${option.toLowerCase()}` });
      if (!r.ok) fail(`${decision}: ${r.error}`);
    }
  }
}
if (answers.dump) {
  mkdirSync(vf(dir, "raw"), { recursive: true });
  copyFileSync(resolve(answers.dump), vf(dir, "raw/dump.md"));
  record(dir, { entity: "raw/dump.md", route: "raw/dump", activity: "write", agent: asAuthor, note: `the founder's idea dump, verbatim${door === "cli" ? `, from ${resolve(answers.dump)}` : ""}` });
}

// knowledge/sources.json: each function's systems of record, as pointers (EE-083). A system whose sync command
// the app names (packages/naive/src/core/sync.ts) is synced now; an older framework without that module syncs nothing.
const syncModule = fwModule("packages/naive/src/core/sync.ts");
const { sync } = existsSync(syncModule) ? await import(syncModule) : { sync: () => ({ ran: false }) };
const syncNotes = [];
for (const f of Object.values(functions)) for (const s of f.systems) {
  s.status = "pointed";
  const r = sync(s.system, dir);
  if (!r.ran) continue;
  if (r.ok) {
    Object.assign(s, { status: "connected", synced: new Date().toISOString().replace(/\.\d+Z$/, "Z"), ...(r.fixture ? { fixture: true } : {}), ...(s.address || r.address ? { address: s.address ?? r.address } : {}) });
    syncNotes.push(`${s.system}: synced${r.said ? ` ${r.said}` : ""}`);
  } else syncNotes.push(`${s.system}: could not sync (${r.error}); recorded as pointed`);
}
if (Object.keys(functions).length) {
  const map = vf(dir, "knowledge/sources.json");
  mkdirSync(dirname(map), { recursive: true });
  writeFileSync(map, JSON.stringify({ sources: [], records: {}, truth: "local", functions }, null, 2) + "\n");
  record(dir, { entity: "knowledge/sources.json", route: "knowledge/knowledge-sources", activity: "write", agent: asAuthor,
    note: `systems of record: ${Object.entries(functions).map(([fn, f]) => `${fn} ${f.systems.map((s) => `${s.system} (${s.status})`).join(", ") || "in the founder's words"}`).join("; ")}` });
}

// The venture's package.json: the framework as a dev dependency, Effect at the framework's exact peer pin (EE-161: one
// copy, shared by Naive and the venture's programs, so their services agree), the four scripts (I-17) and the
// framework's Node floor (EE-158).
const fromClone = existsSync(join(framework, "test.ts")) && !framework.split("/").includes("node_modules");
// A dependency value is a range or a location, never name@range: --framework naive-framework@^0.2 keeps ^0.2.
// From a clone, the pin is the clone's repository at its commit (naive#70, as everything-ecosystem pins it, EE-119), so the
// venture installs on another machine; a clone with no commit or no repository field keeps a file: path.
const head = fromClone ? spawnSync("git", ["rev-parse", "HEAD"], { cwd: framework, encoding: "utf8" }).stdout?.trim() : "";
const repoUrl = typeof fw.repository === "string" ? fw.repository : fw.repository?.url;
const gitPin = fromClone && /^[0-9a-f]{40}$/.test(head ?? "") && repoUrl ? `${repoUrl.replace(/#.*$/, "")}#${head}` : null;
const spec = opt("framework")?.replace(new RegExp(`^${fw.name}@`), "") ?? (fromClone ? gitPin ?? `file:${framework}` : `^${fw.version}`);
writeFileSync(join(dir, "package.json"), JSON.stringify({
  name: id, private: true, type: "module",
  scripts: { dev: "naive dev", build: "naive build", start: "naive start", check: "naive check" },
  ...(fw.peerDependencies?.effect ? { dependencies: { effect: fw.peerDependencies.effect } } : {}),
  devDependencies: { [fw.name]: spec },
  ...(fw.engines?.node ? { engines: { node: fw.engines.node } } : {}),
}, null, 2) + "\n");
// What git ignores, by layout (ventureIgnore in packages/naive/src/core/venture-paths.ts). A .gitignore is a dotfile
// and git reads one only at the top of the work tree and in the folders below it, so it stays at the top on every
// layout, the hidden one included. On that layout it does not ignore .naive/, because there the store is the
// business: git never descends into an excluded directory, so .naive/.gitignore could not re-include one record.
writeFileSync(join(dir, ".gitignore"), ventureIgnore(layout));

// Venture programs (EE-161): one example program and one example done-criterion, run on the venture runtime with
// `naive run src/naive/hello.ts` and named by a handoff criterion with `runs: "effect"`. A plain async function works too.
//
// The hidden layout gets neither (docs/design/PLUGIN_SETUP_AND_BUSINESS_FOLDER_2026-12-06.md section 4). The folder a
// person opens there is the business, in plain words, and `src/` is the first thing Torian named as machinery a person
// should not have to see. An example is only worth writing where a reader will find it, and on that layout the two
// places a business keeps code are `codebase/` and `repo/`, both of which stay visible and hold nothing until the
// business has code. `naive run <file>` still runs any program the business keeps, so nothing is taken away.
const programs = layout === "hidden" ? {} : {
  "src/naive/hello.ts": `// A venture program: naive run src/naive/hello.ts
// The default export is an Effect, or a function of { dir } that returns a value, a promise or an Effect. It runs on
// the venture runtime Naive provides, with the same copy of Effect Naive uses (the pin in package.json).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Effect } from "effect";

export default ({ dir }: { dir: string }) => Effect.gen(function* () {
  const venture = yield* Effect.try(() => JSON.parse(readFileSync(join(dir, "venture.json"), "utf8")) as { name?: string });
  return \`\${venture.name ?? "this venture"} runs on Effect\`;
});
`,
  "src/naive/done/venture-named.ts": `// A done-criterion as a venture program. Name it in a handoff:
//   { "id": "named", "kind": "conformance", "runs": "effect", "check": "src/naive/done/venture-named.ts" }
// It passes when it succeeds and returns neither false nor { passed: false }; output is what the evidence keeps.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Effect } from "effect";

export default ({ dir }: { dir: string }) => Effect.sync(() => {
  const venture = JSON.parse(readFileSync(join(dir, "venture.json"), "utf8")) as { name?: string };
  return { passed: Boolean(venture.name), output: venture.name ? \`named \${venture.name}\` : "venture.json has no name" };
});
`,
};
for (const [file, text] of Object.entries(programs)) {
  const path = join(dir, file);
  if (existsSync(path)) continue;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

// Editor completion for records (I-26): every record file is mapped to its JSON Schema in the installed framework.
//
// Not on the hidden layout. The file's whole job is to help somebody hand-edit a record file, and that layout's own
// setup forbids exactly that: the rules installer writes `Edit(/.naive/**)` into the deny list and `.naive/` into the
// sandbox's denyWrite (section 5.2 rule 2, packages/naive/src/interfaces/rules.ts), and the rules say to write
// through the router instead. Offering completion for an edit the same install refuses would be two answers to one
// question. A record is read and written through the naive MCP server or the `naive` command there.
if (layout !== "hidden") {
  const { routes } = await import(fwModule("packages/naive/src/router/router.ts"));
  const schemas = new Map();
  for (const r of routes()) if (r.kind === "record" && r.schema && r.form !== "md") for (const f of r.files ?? []) if (f.endsWith(".json")) schemas.set(r.schema, [...(schemas.get(r.schema) ?? []), `/${physical(dir, f)}`]);
  mkdirSync(join(dir, ".vscode"), { recursive: true });
  writeFileSync(join(dir, ".vscode/settings.json"), JSON.stringify({
    "json.schemas": [...schemas].map(([schema, fileMatch]) => ({ fileMatch: [...new Set(fileMatch)], url: `./node_modules/${fw.name}/${schema}` })),
  }, null, 2) + "\n");
}

// 5. Install, then git, as create-next-app does. The business is written, so this run finishes the start and drops
// the claim before the install.
if (claimApi) runEffect(claimApi.release(held));
building = false;
if (!flag("skip-install")) {
  console.log(`Installing the framework with ${manager}:\n- ${fw.name}\n`);
  // A git pin from a clone installs from the clone itself, so no network or repository access is needed here; the pin
  // in package.json is what another machine installs.
  const local = gitPin && spec === gitPin && manager === "npm";
  const r = spawnSync(manager, local ? ["install", "--no-save", framework] : ["install"], { cwd: dir, stdio: "inherit" });
  if (r.status !== 0) fail(`${manager} install failed in ${dir}. Fix the error above, then run ${manager} install there.`);
}
let git = "skipped (--no-git)";
if (!flag("no-git") && spawnSync("git", ["--version"]).status === 0 && spawnSync("git", ["rev-parse", "--is-inside-work-tree"], { cwd: dirname(dir) }).status !== 0) {
  spawnSync("git", ["init", "-q"], { cwd: dir });
  spawnSync("git", ["add", "-A"], { cwd: dir });
  const c = spawnSync("git", ["commit", "-q", "-m", "Initial commit from create-venture"], { cwd: dir, encoding: "utf8" });
  git = c.status === 0 ? "initialized, with a first commit" : "initialized; the first commit was skipped because git has no user.name and user.email";
} else if (!flag("no-git")) git = "skipped (already inside a git repository)";

// The workspace (the folder holding the founder's ventures, like a monorepo root): the nearest
// naive-workspace.json above the venture lists it; with none, the venture's parent folder becomes the
// workspace, named "Naive workspace" until the founder renames it, with an AGENTS.md for rules that hold
// across every venture. --no-workspace leaves the parent folder as it is.
// The workspace's file, AGENTS.md, folders, clock (its timeZone) and calendar come from packages/naive/src/engine/workspace.ts,
// the same code naive workspace init runs, so both ways in make the same workspace.
let workspace = null;
if (!flag("no-workspace")) {
  const root = ownWorkspace ?? dirname(dir);
  const { ws } = ensureWorkspace(root, { owner: observed ? null : people[0].id });
  addVenture(root, dir);
  workspace = { root, name: ws.name, timeZone: ws.timeZone };
}

try { mkdirSync(dirname(prefsFile), { recursive: true }); writeFileSync(prefsFile, JSON.stringify({ type: vtype.id, role, mode, phase: answers.phase, layers: answers.layers, legalForm: answers.legalForm }, null, 2) + "\n"); } catch {}

const runScript = (s) => (manager === "npm" ? `npm run ${s}` : `${manager} ${s}`);
const cd = relative(process.cwd(), dir) || ".";
const legal = functions.legal?.systems.length ? null : "Legal documents: none connected yet. Point Naive at them later with --source legal=google-drive:<folder> (or docusign, local-folder), and draft the founder agreement with the founding-agreement kit.";
console.log(`
${bold("Success!")} Created ${basename(dir)} at ${dir}
Workspace: ${workspace ? `${workspace.name} at ${workspace.root} (${WORKSPACE_FILE}), clock in ${workspace.timeZone}, calendar in calendar/` : "none (--no-workspace)"}
Git: ${git}${syncNotes.length ? `\n${syncNotes.join("\n")}` : ""}${legal ? `\n${legal}` : ""}

Inside that directory, you can run:

  ${cyan(runScript("dev"))}
    Opens the board at http://127.0.0.1:4331 and checks each record as you save it.

  ${cyan(runScript("check"))}
    Runs every check that applies to the venture.

  ${cyan(runScript("build"))}
    Checks every package and writes a release.

We suggest that you begin by typing:

  ${cyan(`cd ${cd}`)}
  ${cyan(runScript("dev"))}
`);

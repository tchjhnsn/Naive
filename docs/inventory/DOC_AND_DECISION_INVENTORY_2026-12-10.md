# Decision and design inventory, 2026-12-10

This page lists decision records and design documents in Naive, Mentura, Mentura3 and Dogfood. It is a snapshot a later architecture can start from. Nothing here was moved, edited or deleted in those repos.

252 decision records were found. 251 of them are in Naive.
1 record is missing from Naive: EE-120.
2 records differ across repos. 285 design topics are byte-identical in more than one repo. 8 design topics differ. 6 conflicts are quoted below.

PR 533 named 16 decision ids as cited and not copied. 16 of them still have no record in Naive. 0 now have a Naive record.
All four repos were read.

```mermaid
flowchart TD
  inv[Inventory]
  inv --> decisions[Decision records]
  inv --> design[Design documents]
  decisions --> nDec["Naive 251"]
  decisions --> mDec["Mentura 107"]
  decisions --> m3Dec["Mentura3 108"]
  decisions --> dDec["Dogfood 0"]
  design --> nDoc["Naive 141"]
  design --> mDoc["Mentura 292"]
  design --> m3Doc["Mentura3 305"]
  design --> dDoc["Dogfood 26"]
```

## How to read this

Decision copies match when the id, date, status and decision text are the same after white space is collapsed. A design topic is the file name with its date removed, and Mentura3's `docs/mentura/` prefix is ignored so it lines up with Mentura. Newest is the latest `YYYY-MM-DD` in the file name, else a `created` field. A file with no date is not ranked. Claude artifact dumps, file names that are long ids, are counted by folder and are not topics.

Regenerate this page with `node scripts/doc-inventory.ts`. `--check` exits 2 when the page above the live marker is not that render. The open pull request list is below the marker, so a pull request opening or merging does not fail the check. Pass `--naive`, `--mentura`, `--mentura3` and `--dogfood` to point at other checkouts.

## Repos read

- Naive, the checkout passed to this script.
- Mentura, head `3bcedff39511468a3949f3c17f26e9ab4a10550b`.
- Mentura3, head `5ca14765e7306ead3443acc4e12c228168de6759`.
- Dogfood, head `dc11d8f3160191819cd120c8f5f521df9e91e3d5`.

## Known documents

- `master-architecture.md`. Mentura `docs/memory/claude/master-architecture.md` undated; Mentura3 `docs/mentura/memory/claude/master-architecture.md` undated. The copies match. Newest: no date in the file name.
- `naive-docs.md`. Mentura `docs/master/naive-docs.md` undated; Mentura3 `docs/mentura/master/naive-docs.md` undated. The copies match. Newest: no date in the file name.
- `NAIVE_SYSTEMS_2026-11-01.md`. Mentura `docs/design/NAIVE_SYSTEMS_2026-11-01.md` dated 2026-11-01; Mentura3 `docs/mentura/design/NAIVE_SYSTEMS_2026-11-01.md` dated 2026-11-01; Naive `docs/design/NAIVE_SYSTEMS_2026-11-01.md` dated 2026-11-01. The copies differ. Newest: 2026-11-01, same date in each copy.
- `PRECOG_DEFINITION_2026-11-02.md`. Naive `docs/design/PRECOG_DEFINITION_2026-11-02.md` dated 2026-11-02. One copy. Newest: 2026-11-02, same date in each copy.
- `NAIVE_RECORDS_CONTRACT_2026-12-02.md`. Dogfood `docs/design/NAIVE_RECORDS_CONTRACT_2026-12-02.md` dated 2026-12-02. One copy. Newest: 2026-12-02, same date in each copy.
- `ACTIONS_USAGE_2026-11-01.md`. Mentura3 `docs/mentura/research/ACTIONS_USAGE_2026-11-01.md` dated 2026-11-01. One copy. Newest: 2026-11-01, same date in each copy.

## Decisions

| id | status | repos | copies | missing from Naive | paths |
| --- | --- | --- | --- | --- | --- |
| EE-001 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-001.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-002 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-002.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-003 | superseded | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-003.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-004 | superseded | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-004.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-005 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-005.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-006 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-006.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-007 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-007.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-008 | superseded | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-008.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-009 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-009.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-010 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-010.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-011 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-011.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-012 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-012.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-013 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-013.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-014 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-014.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-015 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-015.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-016 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-016.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-017 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-017.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-018 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-018.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-019 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-019.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-020 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-020.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-021 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-021.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-022 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-022.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-023 | proposed | Naive, Mentura, Mentura3 | diverged | no | Naive `docs/decisions/EE-023.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-024 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-024.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-025 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-025.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-026 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-026.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-027 | superseded | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-027.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-028 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-028.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-029 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-029.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-030 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-030.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-031 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-031.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-032 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-032.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-033 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-033.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-034 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-034.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-035 | superseded | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-035.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-036 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-036.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-037 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-037.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-038 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-038.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-039 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-039.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-040 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-040.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-041 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-041.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-042 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-042.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-043 | superseded | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-043.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-044 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-044.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-045 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-045.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-046 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-046.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-047 | superseded | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-047.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-048 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-048.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-050 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-050.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-051 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-051.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-052 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-052.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-053 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-053.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-054 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-054.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-055 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-055.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-056 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-056.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-057 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-057.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-058 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-058.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-059 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-059.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-060 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-060.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-061 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-061.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-062 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-062.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-063 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-063.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-064 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-064.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-065 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-065.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-066 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-066.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-067 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-067.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-068 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-068.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-069 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-069.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-070 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-070.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-071 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-071.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-072 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-072.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-073 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-073.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-074 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-074.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-075 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-075.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-076 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-076.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-080 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-080.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-082 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-082.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-083 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-083.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-084 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-084.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-085 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-085.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-086 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-086.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-087 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-087.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-088 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-088.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-089 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-089.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-090 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-090.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-091 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-091.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-092 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-092.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-093 | superseded | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-093.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-094 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-094.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-095 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-095.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-096 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-096.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-097 | superseded | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-097.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-098 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-098.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-099 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-099.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-100 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-100.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-108 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-108.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-109 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-109.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-111 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-111.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-113 | proposed | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-113.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-114 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-114.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-115 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-115.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-116 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-116.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-117 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-117.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-118 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-118.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-119 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-119.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-120 | in-force | Mentura, Mentura3 | match | yes | Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-121 | in-force | Naive | one | no | Naive `docs/decisions/EE-121.json` |
| EE-122 | in-force | Naive | one | no | Naive `docs/decisions/EE-122.json` |
| EE-123 | in-force | Naive, Mentura, Mentura3 | match | no | Naive `docs/decisions/EE-123.json`; Mentura `docs/decisions/decisions.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-124 | in-force | Naive | one | no | Naive `docs/decisions/EE-124.json` |
| EE-125 | in-force | Naive | one | no | Naive `docs/decisions/EE-125.json` |
| EE-126 | in-force | Naive | one | no | Naive `docs/decisions/EE-126.json` |
| EE-127 | in-force | Naive | one | no | Naive `docs/decisions/EE-127.json` |
| EE-129 | proposed | Naive | one | no | Naive `docs/decisions/EE-129.json` |
| EE-150 | in-force | Naive | one | no | Naive `docs/decisions/EE-150.json` |
| EE-151 | in-force | Naive | one | no | Naive `docs/decisions/EE-151.json` |
| EE-152 | in-force | Naive | one | no | Naive `docs/decisions/EE-152.json` |
| EE-153 | in-force | Naive | one | no | Naive `docs/decisions/EE-153.json` |
| EE-154 | in-force | Naive | one | no | Naive `docs/decisions/EE-154.json` |
| EE-155 | in-force | Naive | one | no | Naive `docs/decisions/EE-155.json` |
| EE-156 | in-force | Naive | one | no | Naive `docs/decisions/EE-156.json` |
| EE-157 | in-force | Naive | one | no | Naive `docs/decisions/EE-157.json` |
| EE-158 | in-force | Naive | one | no | Naive `docs/decisions/EE-158.json` |
| EE-159 | in-force | Naive | one | no | Naive `docs/decisions/EE-159.json` |
| EE-160 | in-force | Naive | one | no | Naive `docs/decisions/EE-160.json` |
| EE-161 | in-force | Naive | one | no | Naive `docs/decisions/EE-161.json` |
| EE-162 | in-force | Naive | one | no | Naive `docs/decisions/EE-162.json` |
| EE-163 | in-force | Naive | one | no | Naive `docs/decisions/EE-163.json` |
| EE-164 | in-force | Naive | one | no | Naive `docs/decisions/EE-164.json` |
| EE-165 | in-force | Naive | one | no | Naive `docs/decisions/EE-165.json` |
| EE-166 | in-force | Naive | one | no | Naive `docs/decisions/EE-166.json` |
| EE-167 | in-force | Naive | one | no | Naive `docs/decisions/EE-167.json` |
| EE-168 | in-force | Naive | one | no | Naive `docs/decisions/EE-168.json` |
| EE-169 | in-force | Naive | one | no | Naive `docs/decisions/EE-169.json` |
| EE-170 | in-force | Naive | one | no | Naive `docs/decisions/EE-170.json` |
| EE-171 | in-force | Naive | one | no | Naive `docs/decisions/EE-171.json` |
| EE-172 | in-force | Naive | one | no | Naive `docs/decisions/EE-172.json` |
| EE-173 | in-force | Naive | one | no | Naive `docs/decisions/EE-173.json` |
| EE-174 | in-force | Naive | one | no | Naive `docs/decisions/EE-174.json` |
| EE-175 | in-force | Naive | one | no | Naive `docs/decisions/EE-175.json` |
| EE-176 | in-force | Naive | one | no | Naive `docs/decisions/EE-176.json` |
| EE-177 | in-force | Naive | one | no | Naive `docs/decisions/EE-177.json` |
| EE-178 | in-force | Naive | one | no | Naive `docs/decisions/EE-178.json` |
| EE-179 | in-force | Naive | one | no | Naive `docs/decisions/EE-179.json` |
| EE-180 | in-force | Naive | one | no | Naive `docs/decisions/EE-180.json` |
| EE-181 | in-force | Naive | one | no | Naive `docs/decisions/EE-181.json` |
| EE-182 | in-force | Naive | one | no | Naive `docs/decisions/EE-182.json` |
| EE-183 | in-force | Naive | one | no | Naive `docs/decisions/EE-183.json` |
| EE-184 | in-force | Naive | one | no | Naive `docs/decisions/EE-184.json` |
| EE-185 | in-force | Naive | one | no | Naive `docs/decisions/EE-185.json` |
| EE-186 | in-force | Naive | one | no | Naive `docs/decisions/EE-186.json` |
| EE-187 | in-force | Naive | one | no | Naive `docs/decisions/EE-187.json` |
| EE-188 | in-force | Naive | one | no | Naive `docs/decisions/EE-188.json` |
| EE-189 | in-force | Naive | one | no | Naive `docs/decisions/EE-189.json` |
| EE-190 | in-force | Naive | one | no | Naive `docs/decisions/EE-190.json` |
| EE-191 | in-force | Naive | one | no | Naive `docs/decisions/EE-191.json` |
| EE-192 | in-force | Naive | one | no | Naive `docs/decisions/EE-192.json` |
| EE-193 | in-force | Naive | one | no | Naive `docs/decisions/EE-193.json` |
| EE-198 | in-force | Naive | one | no | Naive `docs/decisions/EE-198.json` |
| EE-199 | in-force | Naive | one | no | Naive `docs/decisions/EE-199.json` |
| EE-200 | in-force | Naive | one | no | Naive `docs/decisions/EE-200.json` |
| EE-210 | in-force | Naive | one | no | Naive `docs/decisions/EE-210.json` |
| EE-211 | in-force | Naive | one | no | Naive `docs/decisions/EE-211.json` |
| EE-212 | in-force | Naive | one | no | Naive `docs/decisions/EE-212.json` |
| EE-213 | in-force | Naive | one | no | Naive `docs/decisions/EE-213.json` |
| EE-214 | in-force | Naive | one | no | Naive `docs/decisions/EE-214.json` |
| EE-215 | in-force | Naive | one | no | Naive `docs/decisions/EE-215.json` |
| EE-216 | in-force | Naive | one | no | Naive `docs/decisions/EE-216.json` |
| EE-217 | in-force | Naive | one | no | Naive `docs/decisions/EE-217.json` |
| EE-218 | in-force | Naive | one | no | Naive `docs/decisions/EE-218.json` |
| EE-219 | in-force | Naive | one | no | Naive `docs/decisions/EE-219.json` |
| EE-220 | in-force | Naive | one | no | Naive `docs/decisions/EE-220.json` |
| EE-221 | in-force | Naive | one | no | Naive `docs/decisions/EE-221.json` |
| EE-222 | in-force | Naive | one | no | Naive `docs/decisions/EE-222.json` |
| EE-223 | in-force | Naive | one | no | Naive `docs/decisions/EE-223.json` |
| EE-224 | in-force | Naive | one | no | Naive `docs/decisions/EE-224.json` |
| EE-225 | in-force | Naive | one | no | Naive `docs/decisions/EE-225.json` |
| EE-226 | in-force | Naive | one | no | Naive `docs/decisions/EE-226.json` |
| EE-227 | in-force | Naive | one | no | Naive `docs/decisions/EE-227.json` |
| EE-228 | in-force | Naive | one | no | Naive `docs/decisions/EE-228.json` |
| EE-229 | in-force | Naive | one | no | Naive `docs/decisions/EE-229.json` |
| EE-230 | in-force | Naive | one | no | Naive `docs/decisions/EE-230.json` |
| EE-231 | in-force | Naive | one | no | Naive `docs/decisions/EE-231.json` |
| EE-232 | in-force | Naive | one | no | Naive `docs/decisions/EE-232.json` |
| EE-233 | in-force | Naive | one | no | Naive `docs/decisions/EE-233.json` |
| EE-234 | in-force | Naive | one | no | Naive `docs/decisions/EE-234.json` |
| EE-235 | in-force | Naive | one | no | Naive `docs/decisions/EE-235.json` |
| EE-236 | in-force | Naive | one | no | Naive `docs/decisions/EE-236.json` |
| EE-237 | in-force | Naive | one | no | Naive `docs/decisions/EE-237.json` |
| EE-238 | in-force | Naive | one | no | Naive `docs/decisions/EE-238.json` |
| EE-239 | in-force | Naive | one | no | Naive `docs/decisions/EE-239.json` |
| EE-240 | in-force | Naive | one | no | Naive `docs/decisions/EE-240.json` |
| EE-241 | in-force | Naive | one | no | Naive `docs/decisions/EE-241.json` |
| EE-242 | in-force | Naive | one | no | Naive `docs/decisions/EE-242.json` |
| EE-243 | in-force | Naive | one | no | Naive `docs/decisions/EE-243.json` |
| EE-244 | in-force | Naive | one | no | Naive `docs/decisions/EE-244.json` |
| EE-245 | in-force | Naive | one | no | Naive `docs/decisions/EE-245.json` |
| EE-246 | in-force | Naive | one | no | Naive `docs/decisions/EE-246.json` |
| EE-247 | in-force | Naive | one | no | Naive `docs/decisions/EE-247.json` |
| EE-248 | in-force | Naive | one | no | Naive `docs/decisions/EE-248.json` |
| EE-249 | in-force | Naive | one | no | Naive `docs/decisions/EE-249.json` |
| EE-250 | in-force | Naive | one | no | Naive `docs/decisions/EE-250.json` |
| EE-251 | in-force | Naive | one | no | Naive `docs/decisions/EE-251.json` |
| EE-252 | in-force | Naive | one | no | Naive `docs/decisions/EE-252.json` |
| EE-253 | in-force | Naive | one | no | Naive `docs/decisions/EE-253.json` |
| EE-254 | in-force | Naive | one | no | Naive `docs/decisions/EE-254.json` |
| EE-255 | in-force | Naive | one | no | Naive `docs/decisions/EE-255.json` |
| EE-256 | in-force | Naive | one | no | Naive `docs/decisions/EE-256.json` |
| EE-257 | in-force | Naive | one | no | Naive `docs/decisions/EE-257.json` |
| EE-258 | in-force | Naive | one | no | Naive `docs/decisions/EE-258.json` |
| EE-259 | in-force | Naive | one | no | Naive `docs/decisions/EE-259.json` |
| EE-260 | in-force | Naive | one | no | Naive `docs/decisions/EE-260.json` |
| EE-261 | in-force | Naive | one | no | Naive `docs/decisions/EE-261.json` |
| EE-262 | in-force | Naive | one | no | Naive `docs/decisions/EE-262.json` |
| EE-263 | in-force | Naive | one | no | Naive `docs/decisions/EE-263.json` |
| EE-264 | in-force | Naive, Mentura3 | diverged | no | Naive `docs/decisions/EE-264.json`; Mentura3 `docs/mentura/decisions/decisions.json` |
| EE-265 | proposed | Naive | one | no | Naive `docs/decisions/EE-265.json` |
| EE-266 | in-force | Naive | one | no | Naive `docs/decisions/EE-266.json` |
| EE-267 | in-force | Naive | one | no | Naive `docs/decisions/EE-267.json` |
| EE-268 | in-force | Naive | one | no | Naive `docs/decisions/EE-268.json` |
| EE-269 | in-force | Naive | one | no | Naive `docs/decisions/EE-269.json` |
| EE-270 | in-force | Naive | one | no | Naive `docs/decisions/EE-270.json` |
| EE-271 | in-force | Naive | one | no | Naive `docs/decisions/EE-271.json` |
| EE-272 | in-force | Naive | one | no | Naive `docs/decisions/EE-272.json` |
| EE-273 | in-force | Naive | one | no | Naive `docs/decisions/EE-273.json` |
| EE-274 | in-force | Naive | one | no | Naive `docs/decisions/EE-274.json` |
| EE-275 | in-force | Naive | one | no | Naive `docs/decisions/EE-275.json` |
| EE-276 | in-force | Naive | one | no | Naive `docs/decisions/EE-276.json` |
| EE-277 | in-force | Naive | one | no | Naive `docs/decisions/EE-277.json` |
| EE-278 | in-force | Naive | one | no | Naive `docs/decisions/EE-278.json` |
| EE-279 | in-force | Naive | one | no | Naive `docs/decisions/EE-279.json` |
| EE-280 | in-force | Naive | one | no | Naive `docs/decisions/EE-280.json` |
| EE-281 | in-force | Naive | one | no | Naive `docs/decisions/EE-281.json` |
| EE-282 | in-force | Naive | one | no | Naive `docs/decisions/EE-282.json` |
| EE-283 | in-force | Naive | one | no | Naive `docs/decisions/EE-283.json` |
| EE-284 | in-force | Naive | one | no | Naive `docs/decisions/EE-284.json` |
| EE-285 | in-force | Naive | one | no | Naive `docs/decisions/EE-285.json` |
| EE-286 | proposed | Naive | one | no | Naive `docs/decisions/EE-286.json` |
| EE-300 | in-force | Naive | one | no | Naive `docs/decisions/EE-300.json` |
| EE-301 | in-force | Naive | one | no | Naive `docs/decisions/EE-301.json` |
| EE-302 | in-force | Naive | one | no | Naive `docs/decisions/EE-302.json` |
| EE-303 | in-force | Naive | one | no | Naive `docs/decisions/EE-303.json` |
| EE-304 | in-force | Naive | one | no | Naive `docs/decisions/EE-304.json` |
| EE-305 | in-force | Naive | one | no | Naive `docs/decisions/EE-305.json` |
| EE-306 | in-force | Naive | one | no | Naive `docs/decisions/EE-306.json` |
| EE-307 | in-force | Naive | one | no | Naive `docs/decisions/EE-307.json` |
| EE-308 | in-force | Naive | one | no | Naive `docs/decisions/EE-308.json` |
| EE-309 | in-force | Naive | one | no | Naive `docs/decisions/EE-309.json` |
| EE-310 | in-force | Naive | one | no | Naive `docs/decisions/EE-310.json` |
| EE-311 | in-force | Naive | one | no | Naive `docs/decisions/EE-311.json` |
| EE-312 | in-force | Naive | one | no | Naive `docs/decisions/EE-312.json` |
| EE-313 | in-force | Naive | one | no | Naive `docs/decisions/EE-313.json` |

## Known gap from PR 533

| id | verdict | where it is cited |
| --- | --- | --- |
| EE-049 | confirmed missing. No record in any repo. Cited in 12 scanned files. EE-080 says this id stays unused. | Naive `docs/decisions/EE-080.json`; Naive `docs/decisions/decisions.json`; Mentura `docs/decisions/decisions.json`; Mentura `docs/memory/claude/ee-framework-platform-split.md`; and 8 more |
| EE-101 | confirmed missing. No record in any repo. Cited in 17 scanned files. | Naive `docs/decisions/EE-111.json`; Naive `docs/decisions/EE-113.json`; Naive `docs/decisions/decisions.json`; Naive `docs/design/CLAUDE_HANDOFF_ONTOLOGY_PROGRAM.md`; and 13 more |
| EE-102 | confirmed missing. No record in any repo. Cited in 14 scanned files. | Naive `docs/decisions/EE-109.json`; Naive `docs/decisions/decisions.json`; Naive `docs/design/CLAUDE_HANDOFF_ONTOLOGY_PROGRAM.md`; Naive `docs/design/ONTOLOGY_CORE_2026-11-04.md`; and 10 more |
| EE-103 | confirmed missing. No record in any repo. Cited in 18 scanned files. | Naive `docs/decisions/EE-113.json`; Naive `docs/decisions/decisions.json`; Naive `docs/design/CLAUDE_HANDOFF_ONTOLOGY_PROGRAM.md`; Naive `docs/design/NOUNS_VERBS_VS_PALANTIR_2026-11-02.md`; and 14 more |
| EE-105 | confirmed missing. No record in any repo. Cited in 12 scanned files. | Naive `docs/design/CLAUDE_HANDOFF_ONTOLOGY_PROGRAM.md`; Naive `docs/design/COMPETITOR_RESEARCH_OWNER_AND_OBJECTS_2026-11-02.md`; Naive `docs/design/NOUNS_VERBS_VS_PALANTIR_2026-11-02.md`; Naive `docs/design/ONTOLOGY_CORE_2026-11-04.md`; and 8 more |
| EE-106 | confirmed missing. No record in any repo. Cited in 15 scanned files. | Naive `docs/design/CLAUDE_HANDOFF_ONTOLOGY_PROGRAM.md`; Naive `docs/design/COMPETITOR_RESEARCH_OWNER_AND_OBJECTS_2026-11-02.md`; Naive `docs/design/DECLARED_RECORDS_LINKS_TRIGGERS_2026-11-02.md`; Naive `docs/design/NOUNS_VERBS_VS_PALANTIR_2026-11-02.md`; and 11 more |
| EE-107 | confirmed missing. No record in any repo. Cited in 20 scanned files. | Naive `docs/decisions/EE-111.json`; Naive `docs/decisions/EE-113.json`; Naive `docs/decisions/decisions.json`; Naive `docs/design/CLAUDE_HANDOFF_ONTOLOGY_PROGRAM.md`; and 16 more |
| EE-110 | confirmed missing. No record in any repo. Cited in 8 scanned files. | Naive `docs/decisions/EE-111.json`; Naive `docs/decisions/EE-113.json`; Naive `docs/decisions/decisions.json`; Naive `docs/design/DECLARED_RECORDS_LINKS_TRIGGERS_2026-11-02.md`; and 4 more |
| EE-112 | confirmed missing. No record in any repo. Cited in 5 scanned files. | Naive `docs/decisions/EE-113.json`; Naive `docs/decisions/EE-114.json`; Naive `docs/decisions/decisions.json`; Mentura `docs/decisions/decisions.json`; and 1 more |
| EE-194 | confirmed missing. No record in any repo. Cited in 1 scanned file. | Naive `docs/design/OBSERVED_VENTURES_2026-11-26.md` |
| EE-195 | confirmed missing. No record in any repo. Cited in 1 scanned file. | Naive `docs/design/OBSERVED_VENTURES_2026-11-26.md` |
| EE-196 | confirmed missing. No record in any repo. Cited in 1 scanned file. | Naive `docs/design/OBSERVED_VENTURES_2026-11-26.md` |
| EE-197 | confirmed missing. No record in any repo. Cited in 1 scanned file. | Naive `docs/design/OBSERVED_VENTURES_2026-11-26.md` |
| EE-290 | confirmed missing. No record in any repo. Cited in 7 scanned files. | Naive `docs/design/CHART_OF_ACCOUNTS_2026-12-03.md`; Naive `docs/design/DOCUMENT_GAPS_2026-12-03.md`; Naive `docs/design/FINANCIAL_FACTS_2026-12-03.md`; Naive `docs/design/FINANCIAL_STATEMENTS_2026-12-03.md`; and 3 more |
| EE-292 | confirmed missing. No record in any repo. Cited in 2 scanned files. | Naive `docs/design/FISCAL_CALENDAR_2026-12-03.md`; Naive `docs/design/VENTURE_GRAPH_2026-12-03.md` |
| EE-298 | confirmed missing. No record in any repo. Cited in 2 scanned files. | Naive `docs/design/DOCUMENT_GAPS_2026-12-03.md`; Naive `docs/design/VENTURE_GRAPH_2026-12-03.md` |

## Design documents that differ

| topic | title | dated | identical | newest | copies |
| --- | --- | --- | --- | --- | --- |
| `docs/design/layers_and_kits.md` | Layers, kits and the master schema | yes | no | 2026-10-27, same date in each copy | Naive `docs/design/LAYERS_AND_KITS_2026-10-27.md`; Mentura `docs/design/LAYERS_AND_KITS_2026-10-27.md`; Mentura3 `docs/mentura/design/LAYERS_AND_KITS_2026-10-27.md` Mentura `bca41dffd907`; Mentura3 `bca41dffd907`; Naive `dd2893ab6783` |
| `docs/design/monorepo_router_inversion.md` | Breaking the import cycle: the router inversion | yes | no | 2026-11-05, same date in each copy | Naive `docs/design/MONOREPO_ROUTER_INVERSION_2026-11-05.md`; Mentura `docs/design/MONOREPO_ROUTER_INVERSION_2026-11-05.md`; Mentura3 `docs/mentura/design/MONOREPO_ROUTER_INVERSION_2026-11-05.md` Mentura `ab8b72815bfd`; Mentura3 `ab8b72815bfd`; Naive `43d625d6e08b` |
| `docs/design/naive-nextjs-status.json` | naive-nextjs-status.json | no | no | no date | Naive `docs/design/naive-nextjs-status.json`; Mentura `docs/design/naive-nextjs-status.json`; Mentura3 `docs/mentura/design/naive-nextjs-status.json` Mentura `e29a50e5053e`; Mentura3 `e29a50e5053e`; Naive `34f5718a19e4` |
| `docs/design/naive_nextjs_translation.md` | NAIVE_NEXTJS_TRANSLATION_2026-10-28.md | yes | no | 2026-10-28, same date in each copy | Naive `docs/design/NAIVE_NEXTJS_TRANSLATION_2026-10-28.md`; Mentura `docs/design/NAIVE_NEXTJS_TRANSLATION_2026-10-28.md`; Mentura3 `docs/mentura/design/NAIVE_NEXTJS_TRANSLATION_2026-10-28.md` Mentura `609ba2397df8`; Mentura3 `609ba2397df8`; Naive `2a83dbd0d5a0` |
| `docs/design/naive_systems.md` | Naive, one system at a time | yes | no | 2026-11-01, same date in each copy | Naive `docs/design/NAIVE_SYSTEMS_2026-11-01.md`; Mentura `docs/design/NAIVE_SYSTEMS_2026-11-01.md`; Mentura3 `docs/mentura/design/NAIVE_SYSTEMS_2026-11-01.md` Mentura `a82d03088733`; Mentura3 `a82d03088733`; Naive `a3bf382fd6cf` |
| `docs/design/readme.md` | Reflect's designs | no | no | no date | Naive `docs/design/README.md`; Mentura3 `docs/design/README.md` Mentura3 `3bf84454c9d4`; Naive `cd7513ef3fea` |
| `docs/design/standing_rule_learning.md` | Standing-rule learning: what the proofs say | yes | no | 2026-11-02, same date in each copy | Naive `docs/design/STANDING_RULE_LEARNING_2026-11-02.md`; Mentura `docs/design/STANDING_RULE_LEARNING_2026-11-02.md`; Mentura3 `docs/mentura/design/STANDING_RULE_LEARNING_2026-11-02.md` Mentura `35b07a1eff9f`; Mentura3 `35b07a1eff9f`; Naive `a224a47384a2` |
| `docs/reviews/ontology-golden/readme.md` | ontology-golden | no | no | no date | Mentura `docs/reviews/ontology-golden/README.md`; Mentura3 `docs/mentura/reviews/ontology-golden/README.md` Mentura `60901ba72489`; Mentura3 `34de91615120` |

## Design documents that match

285 named topics are byte-identical in more than one repo.

| topic | title | dated | identical | newest | copies |
| --- | --- | --- | --- | --- | --- |
| `docs/design/autoresearch_records.md` | Autoresearch over venture records | yes | yes | 2026-11-06, same date in each copy | Naive `docs/design/AUTORESEARCH_RECORDS_2026-11-06.md`; Mentura `docs/design/AUTORESEARCH_RECORDS_2026-11-06.md`; Mentura3 `docs/mentura/design/AUTORESEARCH_RECORDS_2026-11-06.md` `55e5c9757f73` |
| `docs/design/claude_handoff_ontology_program.md` | Naive ontology program plan for Claude | no | yes | no date | Naive `docs/design/CLAUDE_HANDOFF_ONTOLOGY_PROGRAM.md`; Mentura `docs/design/CLAUDE_HANDOFF_ONTOLOGY_PROGRAM.md`; Mentura3 `docs/mentura/design/CLAUDE_HANDOFF_ONTOLOGY_PROGRAM.md` `ff5145644615` |
| `docs/design/decision_roadmaps_and_lifecycle_playbooks.md` | Decision roadmaps and lifecycle playbooks | yes | yes | 2026-10-29, same date in each copy | Naive `docs/design/DECISION_ROADMAPS_AND_LIFECYCLE_PLAYBOOKS_2026-10-29.md`; Mentura `docs/design/DECISION_ROADMAPS_AND_LIFECYCLE_PLAYBOOKS_2026-10-29.md`; Mentura3 `docs/mentura/design/DECISION_ROADMAPS_AND_LIFECYCLE_PLAYBOOKS_2026-10-29.md` `2cc4884151ab` |
| `docs/design/everything_ecosystem_domain_design.md` | Everything Ecosystem: domain design | yes | yes | 2026-10-10, same date in each copy | Naive `docs/design/EVERYTHING_ECOSYSTEM_DOMAIN_DESIGN_2026-10-10.md`; Mentura `docs/design/EVERYTHING_ECOSYSTEM_DOMAIN_DESIGN_2026-10-10.md`; Mentura3 `docs/mentura/design/EVERYTHING_ECOSYSTEM_DOMAIN_DESIGN_2026-10-10.md` `9997b2e8e9f1` |
| `docs/design/everything_ecosystem_domain_design_public.md` | Domain design | yes | yes | 2026-10-11, same date in each copy | Mentura `docs/design/EVERYTHING_ECOSYSTEM_DOMAIN_DESIGN_PUBLIC.md`; Mentura3 `docs/mentura/design/EVERYTHING_ECOSYSTEM_DOMAIN_DESIGN_PUBLIC.md` `bb8f4808cb08` |
| `docs/design/everything_ecosystem_systems_design_phase1.md` | Everything Ecosystem systems design: phase 1, Working catalogs | yes | yes | 2026-10-10, same date in each copy | Mentura `docs/design/EVERYTHING_ECOSYSTEM_SYSTEMS_DESIGN_PHASE1_2026-10-10.md`; Mentura3 `docs/mentura/design/EVERYTHING_ECOSYSTEM_SYSTEMS_DESIGN_PHASE1_2026-10-10.md` `8ef7f23c9d2c` |
| `docs/design/everything_ecosystem_systems_design_phase2.md` | Everything Ecosystem systems design: phase 2, public website | yes | yes | 2026-10-11, same date in each copy | Mentura `docs/design/EVERYTHING_ECOSYSTEM_SYSTEMS_DESIGN_PHASE2_2026-10-11.md`; Mentura3 `docs/mentura/design/EVERYTHING_ECOSYSTEM_SYSTEMS_DESIGN_PHASE2_2026-10-11.md` `a45e6f57c6c7` |
| `docs/design/first_venture_run.md` | First venture run: the Everything Ecosystem as its own venture | yes | yes | 2026-10-27, same date in each copy | Naive `docs/design/FIRST_VENTURE_RUN_2026-10-27.md`; Mentura `docs/design/FIRST_VENTURE_RUN_2026-10-27.md`; Mentura3 `docs/mentura/design/FIRST_VENTURE_RUN_2026-10-27.md` `fb4563b0c339` |
| `docs/design/governance_layer_vs_tier.md` | Governance: the layer and MAD's tier | yes | yes | 2026-10-27, same date in each copy | Naive `docs/design/GOVERNANCE_LAYER_VS_TIER_2026-10-27.md`; Mentura `docs/design/GOVERNANCE_LAYER_VS_TIER_2026-10-27.md`; Mentura3 `docs/mentura/design/GOVERNANCE_LAYER_VS_TIER_2026-10-27.md` `30bc1f0acd96` |
| `docs/design/handoff_cursor_playbooks_and_lint_suites.md` | Handoff to Cursor: playbooks and alignment lint suites | yes | yes | 2026-10-29, same date in each copy | Mentura `docs/design/HANDOFF_CURSOR_PLAYBOOKS_AND_LINT_SUITES_2026-10-29.md`; Mentura3 `docs/mentura/design/HANDOFF_CURSOR_PLAYBOOKS_AND_LINT_SUITES_2026-10-29.md` `04c6e359eab7` |
| `docs/design/handoff_cursor_pr_review_agent_companion.md` | Companion handoff: the PR review agent and more publish checks | yes | yes | 2026-10-29, same date in each copy | Mentura `docs/design/HANDOFF_CURSOR_PR_REVIEW_AGENT_COMPANION_2026-10-29.md`; Mentura3 `docs/mentura/design/HANDOFF_CURSOR_PR_REVIEW_AGENT_COMPANION_2026-10-29.md` `42e0ae353dae` |
| `docs/design/handoff_cursor_publishing_gate_and_linting.md` | Handoff to Cursor: the publishing gate, publish linting and ESLint | yes | yes | 2026-10-29, same date in each copy | Mentura `docs/design/HANDOFF_CURSOR_PUBLISHING_GATE_AND_LINTING_2026-10-29.md`; Mentura3 `docs/mentura/design/HANDOFF_CURSOR_PUBLISHING_GATE_AND_LINTING_2026-10-29.md` `3e71ea6d21ba` |
| `docs/design/handoff_grok_venture_records_and_relationships.md` | Handoff to Grokbot: venture records, anatomy and relationship theorems | yes | yes | 2026-11-01, same date in each copy | Naive `docs/design/HANDOFF_GROK_VENTURE_RECORDS_AND_RELATIONSHIPS_2026-11-01.md`; Mentura `docs/design/HANDOFF_GROK_VENTURE_RECORDS_AND_RELATIONSHIPS_2026-11-01.md`; Mentura3 `docs/mentura/design/HANDOFF_GROK_VENTURE_RECORDS_AND_RELATIONSHIPS_2026-11-01.md` `0cef4b7e8dc4` |
| `docs/design/mad_questions_rehomed.md` | MAD's questions, re-homed (EE-040) | yes | yes | 2026-10-28, same date in each copy | Naive `docs/design/MAD_QUESTIONS_REHOMED_2026-10-28.md`; Mentura `docs/design/MAD_QUESTIONS_REHOMED_2026-10-28.md`; Mentura3 `docs/mentura/design/MAD_QUESTIONS_REHOMED_2026-10-28.md` `45751fc5d935` |
| `docs/design/monorepo_records_package.md` | Extracting the record types: packages/records | yes | yes | 2026-11-05, same date in each copy | Naive `docs/design/MONOREPO_RECORDS_PACKAGE_2026-11-05.md`; Mentura `docs/design/MONOREPO_RECORDS_PACKAGE_2026-11-05.md`; Mentura3 `docs/mentura/design/MONOREPO_RECORDS_PACKAGE_2026-11-05.md` `cff573290b6d` |
| `docs/design/naive_layout.md` | Naive: its own repository, its layout and the refactor plan | yes | yes | 2026-11-05, same date in each copy | Naive `docs/design/NAIVE_LAYOUT_2026-11-05.md`; Mentura `docs/design/NAIVE_LAYOUT_2026-11-05.md`; Mentura3 `docs/mentura/design/NAIVE_LAYOUT_2026-11-05.md` `8fc396f91022` |
| `docs/design/naive_mad_architecture_and_substrates.md` | Naive, MAD and what they share | yes | yes | 2026-10-29, same date in each copy | Naive `docs/design/NAIVE_MAD_ARCHITECTURE_AND_SUBSTRATES_2026-10-29.md`; Mentura `docs/design/NAIVE_MAD_ARCHITECTURE_AND_SUBSTRATES_2026-10-29.md`; Mentura3 `docs/mentura/design/NAIVE_MAD_ARCHITECTURE_AND_SUBSTRATES_2026-10-29.md` `292070640f87` |
| `docs/design/ontology_core.md` | Naive ontology core, with one winner for each of four parts | yes | yes | 2026-11-04, same date in each copy | Naive `docs/design/ONTOLOGY_CORE_2026-11-04.md`; Mentura `docs/design/ONTOLOGY_CORE_2026-11-04.md`; Mentura3 `docs/mentura/design/ONTOLOGY_CORE_2026-11-04.md` `7b78140c661a` |
| `docs/design/ontology_layers.md` | Naive ontology layers: metamodel, upper ontology, catalog | yes | yes | 2026-11-02, same date in each copy | Naive `docs/design/ONTOLOGY_LAYERS_2026-11-02.md`; Mentura `docs/design/ONTOLOGY_LAYERS_2026-11-02.md`; Mentura3 `docs/mentura/design/ONTOLOGY_LAYERS_2026-11-02.md` `e06f58085c5d` |
| `docs/design/pipeline_idea_dump_to_venture_package.md` | From idea dump to venture package | yes | yes | 2026-10-28, same date in each copy | Mentura `docs/design/PIPELINE_IDEA_DUMP_TO_VENTURE_PACKAGE_2026-10-28.md`; Mentura3 `docs/mentura/design/PIPELINE_IDEA_DUMP_TO_VENTURE_PACKAGE_2026-10-28.md` `9150417a0150` |
| `docs/design/pr_catchup_plan.md` | Plan: bring main up to date | yes | yes | 2026-10-29, same date in each copy | Mentura `docs/design/PR_CATCHUP_PLAN_2026-10-29.md`; Mentura3 `docs/mentura/design/PR_CATCHUP_PLAN_2026-10-29.md` `40cd0ace3906` |
| `docs/design/preserved/claude-2026-11-03/architecture/everything-ecosystem.architecture.json` | everything-ecosystem.architecture.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/architecture/everything-ecosystem.architecture.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/architecture/everything-ecosystem.architecture.json` `15f2b801cb6e` |
| `docs/design/preserved/claude-2026-11-03/architecture/everything-ecosystem.architecture.json.preserved.md` | Claude's everything-ecosystem architecture record draft, preserved | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/architecture/everything-ecosystem.architecture.json.preserved.md`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/architecture/everything-ecosystem.architecture.json.preserved.md` `7809c8f24199` |
| `docs/design/preserved/claude-2026-11-03/architecture/naive.architecture.json` | naive.architecture.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/architecture/naive.architecture.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/architecture/naive.architecture.json` `133c4e1b824c` |
| `docs/design/preserved/claude-2026-11-03/architecture/naive.architecture.json.preserved.md` | Claude's Naive architecture record draft, preserved | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/architecture/naive.architecture.json.preserved.md`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/architecture/naive.architecture.json.preserved.md` `465c4f19f470` |
| `docs/design/preserved/claude-2026-11-03/artifacts/preserved.md` | Claude's artifacts, preserved | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/artifacts/PRESERVED.md`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/artifacts/PRESERVED.md` `a32f7ba6c885` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/notes/unified-training-paper-and-thread.md` | Training Foundation Models with a Single Algorithm: paper and X thread | yes | yes | 2026-11-01, same date in each copy | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/notes/unified-training-paper-and-thread-2026-11-01.md`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/notes/unified-training-paper-and-thread-2026-11-01.md` `74656a03319e` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/preserved.md` | Mentura's research studies, preserved | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/PRESERVED.md`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/PRESERVED.md` `83c471527573` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/readme.md` | Research: studies of outside ventures | yes | yes | 2026-11-01, same date in each copy | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/README.md`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/README.md` `32d4bba8e99a` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/anthropic-2025-12-09-aaif.json` | anthropic-2025-12-09-aaif.json | yes | yes | 2025-12-09, same date in each copy | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/anthropic-2025-12-09-aaif.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/anthropic-2025-12-09-aaif.json` `d2863e413bd5` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/anthropic-2026-06-23-claude-tag.json` | anthropic-2026-06-23-claude-tag.json | yes | yes | 2026-06-23, same date in each copy | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/anthropic-2026-06-23-claude-tag.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/anthropic-2026-06-23-claude-tag.json` `71edce2b6cd8` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/archimate-3-2-capability.json` | archimate-3-2-capability.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/archimate-3-2-capability.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/archimate-3-2-capability.json` `4c86079de1dd` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/arxiv-2305-00813.json` | arxiv-2305-00813.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/arxiv-2305-00813.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/arxiv-2305-00813.json` `12787837ebec` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/arxiv-2502-17419.json` | arxiv-2502-17419.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/arxiv-2502-17419.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/arxiv-2502-17419.json` `4b37484608f1` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/arxiv-2610-40564.json` | arxiv-2610-40564.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/arxiv-2610-40564.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/arxiv-2610-40564.json` `90e0c87e6ce9` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/axios-2026-09-29-openai-run-rate.json` | axios-2026-09-29-openai-run-rate.json | yes | yes | 2026-09-29, same date in each copy | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/axios-2026-09-29-openai-run-rate.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/axios-2026-09-29-openai-run-rate.json` `f27a127ca9dd` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/bartlett-1932-remembering.json` | bartlett-1932-remembering.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/bartlett-1932-remembering.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/bartlett-1932-remembering.json` `8dbcae7608d5` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/bgov-2026-10-08-openai-run-rate.json` | bgov-2026-10-08-openai-run-rate.json | yes | yes | 2026-10-08, same date in each copy | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/bgov-2026-10-08-openai-run-rate.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/bgov-2026-10-08-openai-run-rate.json` `caaf58da59ea` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/claude-2026-10-21-duet.json` | claude-2026-10-21-duet.json | yes | yes | 2026-10-21, same date in each copy | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/claude-2026-10-21-duet.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/claude-2026-10-21-duet.json` `7e1350d54943` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/claude-docs-agent-sdk-overview.json` | claude-docs-agent-sdk-overview.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/claude-docs-agent-sdk-overview.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/claude-docs-agent-sdk-overview.json` `24af03bfa16e` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/claude-docs-desktop.json` | claude-docs-desktop.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/claude-docs-desktop.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/claude-docs-desktop.json` `8503db70e99c` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/claude-docs-managed-agents.json` | claude-docs-managed-agents.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/claude-docs-managed-agents.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/claude-docs-managed-agents.json` `5893e04db575` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/cnbc-2026-03-31-openai-round.json` | cnbc-2026-03-31-openai-round.json | yes | yes | 2026-03-31, same date in each copy | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/cnbc-2026-03-31-openai-round.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/cnbc-2026-03-31-openai-round.json` `4ea6bd46daba` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/dataconomy-2026-02-04-elevenlabs-series-d.json` | dataconomy-2026-02-04-elevenlabs-series-d.json | yes | yes | 2026-02-04, same date in each copy | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/dataconomy-2026-02-04-elevenlabs-series-d.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/dataconomy-2026-02-04-elevenlabs-series-d.json` `7f7b0cb1b11d` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/dealroom-elevenlabs-22b-secondary.json` | dealroom-elevenlabs-22b-secondary.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/dealroom-elevenlabs-22b-secondary.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/dealroom-elevenlabs-22b-secondary.json` `fef87ffc183b` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/decoder-2025-05-31-claude-elevenlabs.json` | decoder-2025-05-31-claude-elevenlabs.json | yes | yes | 2025-05-31, same date in each copy | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/decoder-2025-05-31-claude-elevenlabs.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/decoder-2025-05-31-claude-elevenlabs.json` `2367dc9d4162` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/elevenlabs-docs-agents-llm.json` | elevenlabs-docs-agents-llm.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/elevenlabs-docs-agents-llm.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/elevenlabs-docs-agents-llm.json` `8b8f6c789a92` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/elevenlabs-docs-agents-overview.json` | elevenlabs-docs-agents-overview.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/elevenlabs-docs-agents-overview.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/elevenlabs-docs-agents-overview.json` `ffc93e9dc4d7` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/evans-2003-ddd.json` | evans-2003-ddd.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/evans-2003-ddd.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/evans-2003-ddd.json` `683dfb892460` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/iso-1087-2019.json` | iso-1087-2019.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/iso-1087-2019.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/iso-1087-2019.json` `5d3fc05826c5` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/iso-29148-traceability.json` | iso-29148-traceability.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/iso-29148-traceability.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/iso-29148-traceability.json` `a17218e0daa4` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/iso-42010-concern.json` | iso-42010-concern.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/iso-42010-concern.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/iso-42010-concern.json` `0d0ebe0beb51` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/iso-iec-11179.json` | iso-iec-11179.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/iso-iec-11179.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/iso-iec-11179.json` `4dd2eac67c07` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/json-schema-2020-12.json` | json-schema-2020-12.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/json-schema-2020-12.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/json-schema-2020-12.json` `65f246118dd8` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/kautz-2022-third-ai-summer.json` | kautz-2022-third-ai-summer.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/kautz-2022-third-ai-summer.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/kautz-2022-third-ai-summer.json` `0dcda4940b11` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/kunz-rittel-1970-ibis.json` | kunz-rittel-1970-ibis.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/kunz-rittel-1970-ibis.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/kunz-rittel-1970-ibis.json` `70f976457c82` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/langchain-2025-10-20-series-b.json` | langchain-2025-10-20-series-b.json | yes | yes | 2025-10-20, same date in each copy | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/langchain-2025-10-20-series-b.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/langchain-2025-10-20-series-b.json` `c508d5c9126a` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/latent-space-jev.json` | latent-space-jev.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/latent-space-jev.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/latent-space-jev.json` `8352a43ad69d` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/maclean-1991-qoc.json` | maclean-1991-qoc.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/maclean-1991-qoc.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/maclean-1991-qoc.json` `f2318f594838` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/macrumors-2026-10-21-duet.json` | macrumors-2026-10-21-duet.json | yes | yes | 2026-10-21, same date in each copy | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/macrumors-2026-10-21-duet.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/macrumors-2026-10-21-duet.json` `8b0c800b45df` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/minsky-1974-frames.json` | minsky-1974-frames.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/minsky-1974-frames.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/minsky-1974-frames.json` `154e6a168f75` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/newell-simon-1972-hps.json` | newell-simon-1972-hps.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/newell-simon-1972-hps.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/newell-simon-1972-hps.json` `ed8a270655c4` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/openai-blog-2026-06-08-draft-s1.json` | openai-blog-2026-06-08-draft-s1.json | yes | yes | 2026-06-08, same date in each copy | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/openai-blog-2026-06-08-draft-s1.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/openai-blog-2026-06-08-draft-s1.json` `42a719c06299` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/quillian-1968-semantic-memory.json` | quillian-1968-semantic-memory.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/quillian-1968-semantic-memory.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/quillian-1968-semantic-memory.json` `58532e27028a` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/raid-log.json` | raid-log.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/raid-log.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/raid-log.json` `d492913966cd` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/reuters-2026-02-04-elevenlabs.json` | reuters-2026-02-04-elevenlabs.json | yes | yes | 2026-02-04, same date in each copy | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/reuters-2026-02-04-elevenlabs.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/reuters-2026-02-04-elevenlabs.json` `8bdac2b0716e` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/schank-1972-cd.json` | schank-1972-cd.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/schank-1972-cd.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/schank-1972-cd.json` `9c3c3e0e3664` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/schank-abelson-1977-scripts.json` | schank-abelson-1977-scripts.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/schank-abelson-1977-scripts.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/schank-abelson-1977-scripts.json` `3cc10ea46cff` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/sciencebuddies-edp.json` | sciencebuddies-edp.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/sciencebuddies-edp.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/sciencebuddies-edp.json` `b58aed9e2d76` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/techcrunch-2025-05-27-claude-voice.json` | techcrunch-2025-05-27-claude-voice.json | yes | yes | 2025-05-27, same date in each copy | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/techcrunch-2025-05-27-claude-voice.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/techcrunch-2025-05-27-claude-voice.json` `79ce991bec9c` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/techcrunch-2025-07-08-langchain.json` | techcrunch-2025-07-08-langchain.json | yes | yes | 2025-07-08, same date in each copy | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/techcrunch-2025-07-08-langchain.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/techcrunch-2025-07-08-langchain.json` `498e0d96a1ef` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/techcrunch-2025-10-28-openai-recap.json` | techcrunch-2025-10-28-openai-recap.json | yes | yes | 2025-10-28, same date in each copy | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/techcrunch-2025-10-28-openai-recap.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/techcrunch-2025-10-28-openai-recap.json` `185f36ae7a91` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/torian-google-2026-11-01-0759.json` | torian-google-2026-11-01-0759.json | yes | yes | 2026-11-01, same date in each copy | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/torian-google-2026-11-01-0759.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/torian-google-2026-11-01-0759.json` `d95a6d7dfd9c` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/typesafe-2026-09-15-jev-launch.json` | typesafe-2026-09-15-jev-launch.json | yes | yes | 2026-09-15, same date in each copy | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/typesafe-2026-09-15-jev-launch.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/typesafe-2026-09-15-jev-launch.json` `fe44ab922157` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/typesafe-manifesto.json` | typesafe-manifesto.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/typesafe-manifesto.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/typesafe-manifesto.json` `5f7a050ed168` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/w3c-prov-dm-2013.json` | w3c-prov-dm-2013.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/w3c-prov-dm-2013.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/w3c-prov-dm-2013.json` `4a754c510b9b` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/w3c-skos-2009.json` | w3c-skos-2009.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/w3c-skos-2009.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/w3c-skos-2009.json` `1dd84f0ec258` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/wikipedia-openai.json` | wikipedia-openai-2026-11-01.json | yes | yes | 2026-11-01, same date in each copy | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/wikipedia-openai-2026-11-01.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/references/wikipedia-openai-2026-11-01.json` `a78ee900524c` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/relationships/anthropic-supplies-elevenlabs.json` | anthropic-supplies-elevenlabs.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/relationships/anthropic-supplies-elevenlabs.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/relationships/anthropic-supplies-elevenlabs.json` `68964e608ec1` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/relationships/anthropic-supplies-us.json` | anthropic-supplies-us.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/relationships/anthropic-supplies-us.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/relationships/anthropic-supplies-us.json` `60ab66835e5e` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/relationships/competitor-check.json` | competitor-check-2026-11-01.json | yes | yes | 2026-11-01, same date in each copy | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/relationships/competitor-check-2026-11-01.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/relationships/competitor-check-2026-11-01.json` `060ae1105af6` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/relationships/elevenlabs-supplies-anthropic.json` | elevenlabs-supplies-anthropic.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/relationships/elevenlabs-supplies-anthropic.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/relationships/elevenlabs-supplies-anthropic.json` `501f4fef80c0` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/relationships/langchain-supplies-us.json` | langchain-supplies-us.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/relationships/langchain-supplies-us.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/relationships/langchain-supplies-us.json` `a9e44d6f0040` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/relationships/spacexai-supplies-us.json` | spacexai-supplies-us.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/relationships/spacexai-supplies-us.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/relationships/spacexai-supplies-us.json` `885a1d2701e3` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/relationships/typesafe-supplies-us.json` | typesafe-supplies-us.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/relationships/typesafe-supplies-us.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/relationships/typesafe-supplies-us.json` `4dddaf79463f` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/research-areas/areas.json` | areas.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/research-areas/areas.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/research-areas/areas.json` `0a4782376609` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/research-areas/memberships.json` | memberships.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/research-areas/memberships.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/research-areas/memberships.json` `9993ce5ca20e` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/research-areas/self.json` | self.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/research-areas/self.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/research-areas/self.json` `9a137d99683b` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/supplier-searches/rl-environment/candidates/build-own.json` | build-own.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/supplier-searches/rl-environment/candidates/build-own.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/supplier-searches/rl-environment/candidates/build-own.json` `a0d26adf0e4b` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/supplier-searches/rl-environment/candidates/gymnasium.json` | gymnasium.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/supplier-searches/rl-environment/candidates/gymnasium.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/supplier-searches/rl-environment/candidates/gymnasium.json` `8cf7d1b41ec3` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/supplier-searches/rl-environment/candidates/mechanize.json` | mechanize.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/supplier-searches/rl-environment/candidates/mechanize.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/supplier-searches/rl-environment/candidates/mechanize.json` `4510f343ed9f` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/supplier-searches/rl-environment/candidates/prime-intellect-verifiers.json` | prime-intellect-verifiers.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/supplier-searches/rl-environment/candidates/prime-intellect-verifiers.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/supplier-searches/rl-environment/candidates/prime-intellect-verifiers.json` `2d683d449159` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/supplier-searches/rl-environment/finance-inquiry.json` | finance-inquiry.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/supplier-searches/rl-environment/finance-inquiry.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/supplier-searches/rl-environment/finance-inquiry.json` `f66348ef7191` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/supplier-searches/rl-environment/identity.json` | identity.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/supplier-searches/rl-environment/identity.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/supplier-searches/rl-environment/identity.json` `a744a162a949` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/supplier-searches/rl-environment/ranking.json` | ranking.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/supplier-searches/rl-environment/ranking.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/supplier-searches/rl-environment/ranking.json` `c2dddc9fc284` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/ami-labs/research.json` | research.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/ami-labs/research.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/ami-labs/research.json` `6dceba7963b0` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/ami-labs/venture.json` | venture.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/ami-labs/venture.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/ami-labs/venture.json` `2ba4cf43a6f5` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/anatomy.json` | anatomy.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/anatomy.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/anatomy.json` `2dfb4df85722` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/capabilities.json` | capabilities.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/capabilities.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/capabilities.json` `7ef5fc8ee97b` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/product-anatomy/answers.reasoned.json` | answers.reasoned.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/product-anatomy/answers.reasoned.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/product-anatomy/answers.reasoned.json` `cfaa1cbbdcfb` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/product-anatomy/input.json` | input.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/product-anatomy/input.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/product-anatomy/input.json` `809ef0c54267` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/product-anatomy/matrix.json` | matrix.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/product-anatomy/matrix.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/product-anatomy/matrix.json` `ab6d32ed4d5d` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/product-anatomy/matrix.md` | Product Anatomy Matrix: Anthropic | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/product-anatomy/matrix.md`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/product-anatomy/matrix.md` `c9dd0e64d3b0` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/products/agent-sdk.json` | agent-sdk.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/products/agent-sdk.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/products/agent-sdk.json` `fed7239a12a9` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/products/applied-ai.json` | applied-ai.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/products/applied-ai.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/products/applied-ai.json` `c3e394b3c87b` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/products/claude-app.json` | claude-app.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/products/claude-app.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/products/claude-app.json` `d713f22cb91c` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/products/code.json` | code.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/products/code.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/products/code.json` `0eb478efd559` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/products/console.json` | console.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/products/console.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/products/console.json` `18d442166fa1` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/products/cowork.json` | cowork.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/products/cowork.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/products/cowork.json` `f3de8a2b843f` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/products/duet.json` | duet.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/products/duet.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/products/duet.json` `c7cfc7bbd443` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/products/harnesses.json` | harnesses.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/products/harnesses.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/products/harnesses.json` `cb78c78a2bad` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/products/model-hardware-standard.json` | model-hardware-standard.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/products/model-hardware-standard.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/products/model-hardware-standard.json` `6de518d3b331` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/products/models.json` | models.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/products/models.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/products/models.json` `a8a655540931` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/products/platform.json` | platform.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/products/platform.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/products/platform.json` `5633b2c7929d` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/products/tag.json` | tag.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/products/tag.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/products/tag.json` `699527259616` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/research.json` | research.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/research.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/research.json` `fb29ce3ee15e` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/safety.json` | safety.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/safety.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/safety.json` `af961d8d2512` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/venture.json` | venture.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/venture.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/anthropic/venture.json` `df54941ba6d4` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/elevenlabs/anatomy.json` | anatomy.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/elevenlabs/anatomy.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/elevenlabs/anatomy.json` `328a89d9b83c` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/elevenlabs/capabilities.json` | capabilities.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/elevenlabs/capabilities.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/elevenlabs/capabilities.json` `d4d5d5b4dfba` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/elevenlabs/research.json` | research.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/elevenlabs/research.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/elevenlabs/research.json` `042f1370abd4` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/elevenlabs/venture.json` | venture.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/elevenlabs/venture.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/elevenlabs/venture.json` `19869b9fe2bc` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/google-deepmind/research.json` | research.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/google-deepmind/research.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/google-deepmind/research.json` `5621f43b2c0f` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/google-deepmind/venture.json` | venture.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/google-deepmind/venture.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/google-deepmind/venture.json` `d9c8c1dd2232` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/langchain/anatomy.json` | anatomy.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/langchain/anatomy.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/langchain/anatomy.json` `914305671f8f` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/langchain/products/langsmith.json` | langsmith.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/langchain/products/langsmith.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/langchain/products/langsmith.json` `65645d18e043` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/langchain/venture.json` | venture.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/langchain/venture.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/langchain/venture.json` `5377462aa44d` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/nvidia/research.json` | research.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/nvidia/research.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/nvidia/research.json` `16fec62ee626` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/nvidia/venture.json` | venture.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/nvidia/venture.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/nvidia/venture.json` `fd62bc2e3443` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/openai/anatomy.json` | anatomy.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/openai/anatomy.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/openai/anatomy.json` `29e630993fec` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/openai/products/api.json` | api.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/openai/products/api.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/openai/products/api.json` `df997c984ded` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/openai/products/atlas.json` | atlas.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/openai/products/atlas.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/openai/products/atlas.json` `3d9a58e2b604` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/openai/products/chatgpt.json` | chatgpt.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/openai/products/chatgpt.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/openai/products/chatgpt.json` `8b984d46cdf2` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/openai/products/codex.json` | codex.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/openai/products/codex.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/openai/products/codex.json` `22d823677b16` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/openai/products/devices.json` | devices.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/openai/products/devices.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/openai/products/devices.json` `ddc3590cc38a` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/openai/research.json` | research.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/openai/research.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/openai/research.json` `a62747b9fe06` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/openai/venture.json` | venture.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/openai/venture.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/openai/venture.json` `3253036a824c` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/spacexai/research.json` | research.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/spacexai/research.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/spacexai/research.json` `9b16ef1817dc` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/spacexai/venture.json` | venture.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/spacexai/venture.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/spacexai/venture.json` `cbe1cd6c4899` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/thinking-machines/research.json` | research.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/thinking-machines/research.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/thinking-machines/research.json` `360eaf304f39` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/thinking-machines/venture.json` | venture.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/thinking-machines/venture.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/thinking-machines/venture.json` `1d97e19cb1a0` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/typesafe/products/jev.json` | jev.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/typesafe/products/jev.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/typesafe/products/jev.json` `2e0c3fe1832a` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/typesafe/research.json` | research.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/typesafe/research.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/typesafe/research.json` `93cd6d656066` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/typesafe/venture.json` | venture.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/typesafe/venture.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/typesafe/venture.json` `91811af8897f` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/world-labs/research.json` | research.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/world-labs/research.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/world-labs/research.json` `4e5cc1b03da1` |
| `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/world-labs/venture.json` | venture.json | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/world-labs/venture.json`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-discovery/mentura/research/ventures/world-labs/venture.json` `73cd69f9b4f4` |
| `docs/design/preserved/claude-2026-11-03/mentura-playbooks/discovery_interview_playbook.md` | Discovery interviews (Mentura) | yes | yes | 2026-10-31, same date in each copy | Mentura `docs/design/preserved/claude-2026-11-03/mentura-playbooks/DISCOVERY_INTERVIEW_PLAYBOOK_2026-10-31.md`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-playbooks/DISCOVERY_INTERVIEW_PLAYBOOK_2026-10-31.md` `0f88bbb0c036` |
| `docs/design/preserved/claude-2026-11-03/mentura-playbooks/preserved.md` | Mentura's discovery and waitlist playbooks, preserved | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/mentura-playbooks/PRESERVED.md`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-playbooks/PRESERVED.md` `34f5734a343b` |
| `docs/design/preserved/claude-2026-11-03/mentura-playbooks/waitlist_admission_trial_playbook.md` | Waitlist admission trial (Mentura) | yes | yes | 2026-10-31, same date in each copy | Mentura `docs/design/preserved/claude-2026-11-03/mentura-playbooks/WAITLIST_ADMISSION_TRIAL_PLAYBOOK_2026-10-31.md`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/mentura-playbooks/WAITLIST_ADMISSION_TRIAL_PLAYBOOK_2026-10-31.md` `c457e6d06a0b` |
| `docs/design/preserved/claude-2026-11-03/prototypes/architecture-folder/preserved.md` | Claude's architecture sandbox, preserved as a patch | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/prototypes/architecture-folder/PRESERVED.md`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/prototypes/architecture-folder/PRESERVED.md` `1759cb55373f` |
| `docs/design/preserved/claude-2026-11-03/prototypes/architecture-folder/sha256sums.txt` | SHA256SUMS.txt | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/prototypes/architecture-folder/SHA256SUMS.txt`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/prototypes/architecture-folder/SHA256SUMS.txt` `adf409af2e6e` |
| `docs/design/preserved/claude-2026-11-03/prototypes/architecture/glossary.agent.md` | Glossary (agent-readable view) | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/prototypes/architecture/GLOSSARY.agent.md`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/prototypes/architecture/GLOSSARY.agent.md` `0e2694badb34` |
| `docs/design/preserved/claude-2026-11-03/prototypes/architecture/glossary.agent.md.preserved.md` | Claude's agent glossary and its prototype README, preserved | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/prototypes/architecture/GLOSSARY.agent.md.preserved.md`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/prototypes/architecture/GLOSSARY.agent.md.preserved.md` `4756de9d939f` |
| `docs/design/preserved/claude-2026-11-03/prototypes/architecture/readme.md` | Architecture record prototype (proposed, 2026-10-31) | no | yes | no date | Mentura `docs/design/preserved/claude-2026-11-03/prototypes/architecture/README.md`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/prototypes/architecture/README.md` `94a44bce6809` |
| `docs/design/preserved/claude-2026-11-03/venture_meta_schema.md` | Venture meta-schema and proof suite (draft) | yes | yes | 2026-10-31, same date in each copy | Mentura `docs/design/preserved/claude-2026-11-03/VENTURE_META_SCHEMA_2026-10-31.md`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/VENTURE_META_SCHEMA_2026-10-31.md` `02f38f706899` |
| `docs/design/preserved/claude-2026-11-03/venture_meta_schema.md.preserved.md` | Claude's venture meta-schema, preserved | yes | yes | 2026-10-31, same date in each copy | Mentura `docs/design/preserved/claude-2026-11-03/VENTURE_META_SCHEMA_2026-10-31.md.preserved.md`; Mentura3 `docs/mentura/design/preserved/claude-2026-11-03/VENTURE_META_SCHEMA_2026-10-31.md.preserved.md` `f718d7d515a2` |
| `docs/design/preserved/framework/pr-130/pr-130.json` | pr-130.json | no | yes | no date | Mentura `docs/design/preserved/framework/pr-130/pr-130.json`; Mentura3 `docs/mentura/design/preserved/framework/pr-130/pr-130.json` `23b637602e33` |
| `docs/design/preserved/framework/pr-130/preserved.md` | PR #130, preserved as a patch | no | yes | no date | Mentura `docs/design/preserved/framework/pr-130/PRESERVED.md`; Mentura3 `docs/mentura/design/preserved/framework/pr-130/PRESERVED.md` `1350d8048263` |
| `docs/design/preserved/framework/pr-155/pr-155.json` | pr-155.json | no | yes | no date | Mentura `docs/design/preserved/framework/pr-155/pr-155.json`; Mentura3 `docs/mentura/design/preserved/framework/pr-155/pr-155.json` `c622cb3ea827` |
| `docs/design/preserved/framework/pr-155/preserved.md` | Framework PR #155, preserved as a patch | no | yes | no date | Mentura `docs/design/preserved/framework/pr-155/PRESERVED.md`; Mentura3 `docs/mentura/design/preserved/framework/pr-155/PRESERVED.md` `5aba08096827` |
| `docs/design/preserved/framework/pr-156/pr-156.json` | pr-156.json | no | yes | no date | Mentura `docs/design/preserved/framework/pr-156/pr-156.json`; Mentura3 `docs/mentura/design/preserved/framework/pr-156/pr-156.json` `f80723aee004` |
| `docs/design/preserved/framework/pr-156/preserved.md` | Framework PR #156, preserved as a patch | no | yes | no date | Mentura `docs/design/preserved/framework/pr-156/PRESERVED.md`; Mentura3 `docs/mentura/design/preserved/framework/pr-156/PRESERVED.md` `d8ad3dc2cbf8` |
| `docs/design/preserved/framework/pr-157/pr-157.json` | pr-157.json | no | yes | no date | Mentura `docs/design/preserved/framework/pr-157/pr-157.json`; Mentura3 `docs/mentura/design/preserved/framework/pr-157/pr-157.json` `2d63fc51e4e0` |
| `docs/design/preserved/framework/pr-157/preserved.md` | Framework PR #157, preserved as a patch | no | yes | no date | Mentura `docs/design/preserved/framework/pr-157/PRESERVED.md`; Mentura3 `docs/mentura/design/preserved/framework/pr-157/PRESERVED.md` `633f3b24a358` |
| `docs/design/preserved/framework/pr-158/pr-158.json` | pr-158.json | no | yes | no date | Mentura `docs/design/preserved/framework/pr-158/pr-158.json`; Mentura3 `docs/mentura/design/preserved/framework/pr-158/pr-158.json` `23809c34b654` |
| `docs/design/preserved/framework/pr-158/preserved.md` | Framework PR #158, preserved as a patch | no | yes | no date | Mentura `docs/design/preserved/framework/pr-158/PRESERVED.md`; Mentura3 `docs/mentura/design/preserved/framework/pr-158/PRESERVED.md` `d1d70ba95b9d` |
| `docs/design/preserved/framework/pr-161/pr-161.json` | pr-161.json | no | yes | no date | Mentura `docs/design/preserved/framework/pr-161/pr-161.json`; Mentura3 `docs/mentura/design/preserved/framework/pr-161/pr-161.json` `43fbf837f0ab` |
| `docs/design/preserved/framework/pr-161/preserved.md` | Framework PR #161, preserved as a patch | no | yes | no date | Mentura `docs/design/preserved/framework/pr-161/PRESERVED.md`; Mentura3 `docs/mentura/design/preserved/framework/pr-161/PRESERVED.md` `f30129c24e71` |
| `docs/design/preserved/framework/pr-162/pr-162.json` | pr-162.json | no | yes | no date | Mentura `docs/design/preserved/framework/pr-162/pr-162.json`; Mentura3 `docs/mentura/design/preserved/framework/pr-162/pr-162.json` `d369ce84ad56` |
| `docs/design/preserved/framework/pr-162/preserved.md` | Framework PR #162, preserved as a patch | no | yes | no date | Mentura `docs/design/preserved/framework/pr-162/PRESERVED.md`; Mentura3 `docs/mentura/design/preserved/framework/pr-162/PRESERVED.md` `e9ea8be7efdc` |
| `docs/design/preserved/framework/pr-163/pr-163.json` | pr-163.json | no | yes | no date | Mentura `docs/design/preserved/framework/pr-163/pr-163.json`; Mentura3 `docs/mentura/design/preserved/framework/pr-163/pr-163.json` `8afce87c007c` |
| `docs/design/preserved/framework/pr-163/preserved.md` | Framework PR #163, preserved as a patch | no | yes | no date | Mentura `docs/design/preserved/framework/pr-163/PRESERVED.md`; Mentura3 `docs/mentura/design/preserved/framework/pr-163/PRESERVED.md` `a96435ae8597` |
| `docs/design/preserved/framework/pr-164/pr-164.json` | pr-164.json | no | yes | no date | Mentura `docs/design/preserved/framework/pr-164/pr-164.json`; Mentura3 `docs/mentura/design/preserved/framework/pr-164/pr-164.json` `0f676ca9619e` |
| `docs/design/preserved/framework/pr-164/preserved.md` | Framework PR #164, preserved as a patch | no | yes | no date | Mentura `docs/design/preserved/framework/pr-164/PRESERVED.md`; Mentura3 `docs/mentura/design/preserved/framework/pr-164/PRESERVED.md` `42be462beedf` |
| `docs/design/preserved/framework/pr-34/pr-34.json` | pr-34.json | no | yes | no date | Mentura `docs/design/preserved/framework/pr-34/pr-34.json`; Mentura3 `docs/mentura/design/preserved/framework/pr-34/pr-34.json` `ada932189bdc` |
| `docs/design/preserved/framework/pr-34/preserved.md` | PR #34, preserved as a patch | no | yes | no date | Mentura `docs/design/preserved/framework/pr-34/PRESERVED.md`; Mentura3 `docs/mentura/design/preserved/framework/pr-34/PRESERVED.md` `114de7714a50` |
| `docs/design/preserved/framework/pr-41/pr-41.json` | pr-41.json | no | yes | no date | Mentura `docs/design/preserved/framework/pr-41/pr-41.json`; Mentura3 `docs/mentura/design/preserved/framework/pr-41/pr-41.json` `0b1f75c78102` |
| `docs/design/preserved/framework/pr-41/preserved.md` | Closed PR #41, preserved as a patch | no | yes | no date | Mentura `docs/design/preserved/framework/pr-41/PRESERVED.md`; Mentura3 `docs/mentura/design/preserved/framework/pr-41/PRESERVED.md` `4ee41b762904` |
| `docs/design/requirements_identity_functions_phases_provenance.md` | Requirements: identity, functions, phases and provenance | yes | yes | 2026-10-30, same date in each copy | Naive `docs/design/REQUIREMENTS_IDENTITY_FUNCTIONS_PHASES_PROVENANCE_2026-10-30.md`; Mentura `docs/design/REQUIREMENTS_IDENTITY_FUNCTIONS_PHASES_PROVENANCE_2026-10-30.md`; Mentura3 `docs/mentura/design/REQUIREMENTS_IDENTITY_FUNCTIONS_PHASES_PROVENANCE_2026-10-30.md` `d3f2c3188fcd` |
| `docs/design/roles_delegation_and_verification_plan.md` | Roles, delegation and verification gates | yes | yes | 2026-10-29, same date in each copy | Mentura `docs/design/ROLES_DELEGATION_AND_VERIFICATION_PLAN_2026-10-29.md`; Mentura3 `docs/mentura/design/ROLES_DELEGATION_AND_VERIFICATION_PLAN_2026-10-29.md` `d52e5ff7ba04` |
| `docs/design/routing_and_interfaces.md` | Routing and interfaces (notes, 2026-10-27) | yes | yes | 2026-10-27, same date in each copy | Mentura `docs/design/ROUTING_AND_INTERFACES_2026-10-27.md`; Mentura3 `docs/mentura/design/ROUTING_AND_INTERFACES_2026-10-27.md` `ffc37c5efa56` |
| `docs/design/signal_library.md` | Signal library | yes | yes | 2026-11-06, same date in each copy | Naive `docs/design/SIGNAL_LIBRARY_2026-11-06.md`; Mentura `docs/design/SIGNAL_LIBRARY_2026-11-06.md`; Mentura3 `docs/mentura/design/SIGNAL_LIBRARY_2026-11-06.md` `0ad57bc65f3e` |
| `docs/design/statecharts/decisions.md` | Decisions | no | yes | no date | Mentura `docs/design/statecharts/decisions.md`; Mentura3 `docs/mentura/design/statecharts/decisions.md` `3f310fbced97` |
| `docs/design/statecharts/lifecycle.md` | Venture development lifecycle | no | yes | no date | Mentura `docs/design/statecharts/lifecycle.md`; Mentura3 `docs/mentura/design/statecharts/lifecycle.md` `b504fe8fa75f` |
| `docs/design/statecharts/port.md` | Port (plan -> apply) | no | yes | no date | Mentura `docs/design/statecharts/port.md`; Mentura3 `docs/mentura/design/statecharts/port.md` `4f6ac4ad9c49` |
| `docs/design/statecharts/readme.md` | Naive state charts | no | yes | no date | Mentura `docs/design/statecharts/README.md`; Mentura3 `docs/mentura/design/statecharts/README.md` `e503ed2cccad` |
| `docs/design/statecharts/record-write.md` | Record write flow | no | yes | no date | Mentura `docs/design/statecharts/record-write.md`; Mentura3 `docs/mentura/design/statecharts/record-write.md` `a6fc2b93c713` |
| `docs/design/statecharts/releases.md` | Releases (build, add, start, export) | no | yes | no date | Mentura `docs/design/statecharts/releases.md`; Mentura3 `docs/mentura/design/statecharts/releases.md` `4c3f4523bcd7` |
| `docs/design/term-harvest/claude-2026-11-03/term_list.json` | TERM_LIST_2026-11-01.json | yes | yes | 2026-11-01, same date in each copy | Mentura `docs/design/term-harvest/claude-2026-11-03/TERM_LIST_2026-11-01.json`; Mentura3 `docs/mentura/design/term-harvest/claude-2026-11-03/TERM_LIST_2026-11-01.json` `3d3450f31585` |
| `docs/design/term-harvest/claude-2026-11-03/term_list.json.preserved.md` | Claude's 340-term list, preserved | yes | yes | 2026-11-01, same date in each copy | Mentura `docs/design/term-harvest/claude-2026-11-03/TERM_LIST_2026-11-01.json.preserved.md`; Mentura3 `docs/mentura/design/term-harvest/claude-2026-11-03/TERM_LIST_2026-11-01.json.preserved.md` `6b82ba7cd8da` |
| `docs/design/term-harvest/term_list.json` | TERM_LIST_2026-11-01.json | yes | yes | 2026-11-01, same date in each copy | Mentura `docs/design/term-harvest/TERM_LIST_2026-11-01.json`; Mentura3 `docs/mentura/design/term-harvest/TERM_LIST_2026-11-01.json` `775130f0e68d` |
| `docs/design/term_labels.md` | Naive glossary term labels: scope, origin, grade and designation | yes | yes | 2026-11-02, same date in each copy | Naive `docs/design/TERM_LABELS_2026-11-02.md`; Mentura `docs/design/TERM_LABELS_2026-11-02.md`; Mentura3 `docs/mentura/design/TERM_LABELS_2026-11-02.md` `a532f9889924` |
| `docs/design/venture_structure.md` | Venture project structure | yes | yes | 2026-10-29, same date in each copy | Naive `docs/design/VENTURE_STRUCTURE_2026-10-29.md`; Mentura `docs/design/VENTURE_STRUCTURE_2026-10-29.md`; Mentura3 `docs/mentura/design/VENTURE_STRUCTURE_2026-10-29.md` `884d736aab13` |
| `docs/design/ventures.md` | Ventures | yes | yes | 2026-10-27, same date in each copy | Naive `docs/design/VENTURES_2026-10-27.md`; Mentura `docs/design/VENTURES_2026-10-27.md`; Mentura3 `docs/mentura/design/VENTURES_2026-10-27.md` `e573b507057d` |
| `docs/master/naive-docs.md` | Naive docs | no | yes | no date | Mentura `docs/master/naive-docs.md`; Mentura3 `docs/mentura/master/naive-docs.md` `c2975ba304c8` |
| `docs/memory/claude/ai-labs-anatomy.md` | ai-labs-anatomy.md | no | yes | no date | Mentura `docs/memory/claude/ai-labs-anatomy.md`; Mentura3 `docs/mentura/memory/claude/ai-labs-anatomy.md` `8d2837ffc411` |
| `docs/memory/claude/ai-never-speaks-for-human.md` | ai-never-speaks-for-human.md | no | yes | no date | Mentura `docs/memory/claude/ai-never-speaks-for-human.md`; Mentura3 `docs/mentura/memory/claude/ai-never-speaks-for-human.md` `c78de8e46225` |
| `docs/memory/claude/anthropic-directory-overlap.md` | anthropic-directory-overlap.md | no | yes | no date | Mentura `docs/memory/claude/anthropic-directory-overlap.md`; Mentura3 `docs/mentura/memory/claude/anthropic-directory-overlap.md` `5008e626242a` |
| `docs/memory/claude/anthropic-s1-study.md` | anthropic-s1-study.md | no | yes | no date | Mentura `docs/memory/claude/anthropic-s1-study.md`; Mentura3 `docs/mentura/memory/claude/anthropic-s1-study.md` `9ab248af72c7` |
| `docs/memory/claude/architecture-record.md` | architecture-record.md | no | yes | no date | Mentura `docs/memory/claude/architecture-record.md`; Mentura3 `docs/mentura/memory/claude/architecture-record.md` `c1a0f400c959` |
| `docs/memory/claude/blog-posts.md` | blog-posts.md | no | yes | no date | Mentura `docs/memory/claude/blog-posts.md`; Mentura3 `docs/mentura/memory/claude/blog-posts.md` `78ef8ebd53c7` |
| `docs/memory/claude/core-product-framework.md` | core-product-framework.md | no | yes | no date | Mentura `docs/memory/claude/core-product-framework.md`; Mentura3 `docs/mentura/memory/claude/core-product-framework.md` `887dfe6b8f90` |
| `docs/memory/claude/ee-decision-library.md` | ee-decision-library.md | no | yes | no date | Mentura `docs/memory/claude/ee-decision-library.md`; Mentura3 `docs/mentura/memory/claude/ee-decision-library.md` `e5971e5b4482` |
| `docs/memory/claude/ee-decisions-file-type.md` | ee-decisions-file-type.md | no | yes | no date | Mentura `docs/memory/claude/ee-decisions-file-type.md`; Mentura3 `docs/mentura/memory/claude/ee-decisions-file-type.md` `468c2984552f` |
| `docs/memory/claude/ee-demo-plan.md` | ee-demo-plan.md | no | yes | no date | Mentura `docs/memory/claude/ee-demo-plan.md`; Mentura3 `docs/mentura/memory/claude/ee-demo-plan.md` `c099d73c1c62` |
| `docs/memory/claude/ee-demo-scope-four-pages.md` | ee-demo-scope-four-pages.md | no | yes | no date | Mentura `docs/memory/claude/ee-demo-scope-four-pages.md`; Mentura3 `docs/mentura/memory/claude/ee-demo-scope-four-pages.md` `342ed0f31af6` |
| `docs/memory/claude/ee-founder-interviews.md` | ee-founder-interviews.md | no | yes | no date | Mentura `docs/memory/claude/ee-founder-interviews.md`; Mentura3 `docs/mentura/memory/claude/ee-founder-interviews.md` `aa902304b0aa` |
| `docs/memory/claude/ee-framework-platform-split.md` | ee-framework-platform-split.md | no | yes | no date | Mentura `docs/memory/claude/ee-framework-platform-split.md`; Mentura3 `docs/mentura/memory/claude/ee-framework-platform-split.md` `b6b7edff238c` |
| `docs/memory/claude/ee-hackathon-aitx-2026.md` | ee-hackathon-aitx-2026.md | no | yes | no date | Mentura `docs/memory/claude/ee-hackathon-aitx-2026.md`; Mentura3 `docs/mentura/memory/claude/ee-hackathon-aitx-2026.md` `a5f1d4f2b228` |
| `docs/memory/claude/ee-icp.md` | ee-icp.md | no | yes | no date | Mentura `docs/memory/claude/ee-icp.md`; Mentura3 `docs/mentura/memory/claude/ee-icp.md` `dc3f1a249b90` |
| `docs/memory/claude/ee-ideas-raw.md` | ee-ideas-raw.md | no | yes | no date | Mentura `docs/memory/claude/ee-ideas-raw.md`; Mentura3 `docs/mentura/memory/claude/ee-ideas-raw.md` `05b863f98a63` |
| `docs/memory/claude/ee-interfaces.md` | ee-interfaces.md | no | yes | no date | Mentura `docs/memory/claude/ee-interfaces.md`; Mentura3 `docs/mentura/memory/claude/ee-interfaces.md` `1449260d81a6` |
| `docs/memory/claude/ee-investor-relations.md` | ee-investor-relations.md | no | yes | no date | Mentura `docs/memory/claude/ee-investor-relations.md`; Mentura3 `docs/mentura/memory/claude/ee-investor-relations.md` `971746237983` |
| `docs/memory/claude/ee-knowledge-connectors.md` | ee-knowledge-connectors.md | no | yes | no date | Mentura `docs/memory/claude/ee-knowledge-connectors.md`; Mentura3 `docs/mentura/memory/claude/ee-knowledge-connectors.md` `ee6c32a38b55` |
| `docs/memory/claude/ee-merge-queue.md` | ee-merge-queue.md | no | yes | no date | Mentura `docs/memory/claude/ee-merge-queue.md`; Mentura3 `docs/mentura/memory/claude/ee-merge-queue.md` `909f20f77fba` |
| `docs/memory/claude/ee-nextjs-translation.md` | ee-nextjs-translation.md | no | yes | no date | Mentura `docs/memory/claude/ee-nextjs-translation.md`; Mentura3 `docs/mentura/memory/claude/ee-nextjs-translation.md` `8cc31a1799ff` |
| `docs/memory/claude/ee-observations-evidence.md` | ee-observations-evidence.md | no | yes | no date | Mentura `docs/memory/claude/ee-observations-evidence.md`; Mentura3 `docs/mentura/memory/claude/ee-observations-evidence.md` `26fca4262ad2` |
| `docs/memory/claude/ee-packages-kits-clock.md` | ee-packages-kits-clock.md | no | yes | no date | Mentura `docs/memory/claude/ee-packages-kits-clock.md`; Mentura3 `docs/mentura/memory/claude/ee-packages-kits-clock.md` `191c93a6f468` |
| `docs/memory/claude/ee-publication-gate.md` | ee-publication-gate.md | no | yes | no date | Mentura `docs/memory/claude/ee-publication-gate.md`; Mentura3 `docs/mentura/memory/claude/ee-publication-gate.md` `00a6a9bd26d4` |
| `docs/memory/claude/ee-records-vs-artifacts.md` | ee-records-vs-artifacts.md | no | yes | no date | Mentura `docs/memory/claude/ee-records-vs-artifacts.md`; Mentura3 `docs/mentura/memory/claude/ee-records-vs-artifacts.md` `1c6234993225` |
| `docs/memory/claude/ee-scope-solo-founders.md` | ee-scope-solo-founders.md | no | yes | no date | Mentura `docs/memory/claude/ee-scope-solo-founders.md`; Mentura3 `docs/mentura/memory/claude/ee-scope-solo-founders.md` `2332e2858150` |
| `docs/memory/claude/ee-self-validation.md` | ee-self-validation.md | no | yes | no date | Mentura `docs/memory/claude/ee-self-validation.md`; Mentura3 `docs/mentura/memory/claude/ee-self-validation.md` `0290347d6a1e` |
| `docs/memory/claude/ee-setup-roles-venture-type.md` | ee-setup-roles-venture-type.md | no | yes | no date | Mentura `docs/memory/claude/ee-setup-roles-venture-type.md`; Mentura3 `docs/mentura/memory/claude/ee-setup-roles-venture-type.md` `1542e2a18ada` |
| `docs/memory/claude/ee-setup-sources-of-truth.md` | ee-setup-sources-of-truth.md | no | yes | no date | Mentura `docs/memory/claude/ee-setup-sources-of-truth.md`; Mentura3 `docs/mentura/memory/claude/ee-setup-sources-of-truth.md` `e70d37669120` |
| `docs/memory/claude/ee-spheres-model.md` | ee-spheres-model.md | no | yes | no date | Mentura `docs/memory/claude/ee-spheres-model.md`; Mentura3 `docs/mentura/memory/claude/ee-spheres-model.md` `000728415e27` |
| `docs/memory/claude/ee-system1-pipeline.md` | ee-system1-pipeline.md | no | yes | no date | Mentura `docs/memory/claude/ee-system1-pipeline.md`; Mentura3 `docs/mentura/memory/claude/ee-system1-pipeline.md` `3d034a40d295` |
| `docs/memory/claude/ee-telos-vision.md` | ee-telos-vision.md | no | yes | no date | Mentura `docs/memory/claude/ee-telos-vision.md`; Mentura3 `docs/mentura/memory/claude/ee-telos-vision.md` `728d5bce96e1` |
| `docs/memory/claude/ee-venture-calendar.md` | ee-venture-calendar.md | no | yes | no date | Mentura `docs/memory/claude/ee-venture-calendar.md`; Mentura3 `docs/mentura/memory/claude/ee-venture-calendar.md` `ccaf246e8150` |
| `docs/memory/claude/ee-venture-package.md` | ee-venture-package.md | no | yes | no date | Mentura `docs/memory/claude/ee-venture-package.md`; Mentura3 `docs/mentura/memory/claude/ee-venture-package.md` `0c1bda0ae89e` |
| `docs/memory/claude/ee-venture-pipeline.md` | ee-venture-pipeline.md | no | yes | no date | Mentura `docs/memory/claude/ee-venture-pipeline.md`; Mentura3 `docs/mentura/memory/claude/ee-venture-pipeline.md` `fc3dbc0e3533` |
| `docs/memory/claude/ee-venture-structure.md` | ee-venture-structure.md | no | yes | no date | Mentura `docs/memory/claude/ee-venture-structure.md`; Mentura3 `docs/mentura/memory/claude/ee-venture-structure.md` `80fee34c6cc2` |
| `docs/memory/claude/ee-venture-top-level.md` | ee-venture-top-level.md | no | yes | no date | Mentura `docs/memory/claude/ee-venture-top-level.md`; Mentura3 `docs/mentura/memory/claude/ee-venture-top-level.md` `9e8863c3a3da` |
| `docs/memory/claude/feedback-decision-docket.md` | feedback-decision-docket.md | no | yes | no date | Mentura `docs/memory/claude/feedback-decision-docket.md`; Mentura3 `docs/mentura/memory/claude/feedback-decision-docket.md` `39c52b2cc1a3` |
| `docs/memory/claude/feedback-decisions-as-cards.md` | feedback-decisions-as-cards.md | no | yes | no date | Mentura `docs/memory/claude/feedback-decisions-as-cards.md`; Mentura3 `docs/mentura/memory/claude/feedback-decisions-as-cards.md` `30672fbd8f99` |
| `docs/memory/claude/feedback-demo-emphasis-decisions.md` | feedback-demo-emphasis-decisions.md | no | yes | no date | Mentura `docs/memory/claude/feedback-demo-emphasis-decisions.md`; Mentura3 `docs/mentura/memory/claude/feedback-demo-emphasis-decisions.md` `7298b17bdd5b` |
| `docs/memory/claude/feedback-one-session-voice.md` | feedback-one-session-voice.md | no | yes | no date | Mentura `docs/memory/claude/feedback-one-session-voice.md`; Mentura3 `docs/mentura/memory/claude/feedback-one-session-voice.md` `fce50326014e` |
| `docs/memory/claude/feedback-seed-cases.md` | feedback-seed-cases.md | no | yes | no date | Mentura `docs/memory/claude/feedback-seed-cases.md`; Mentura3 `docs/mentura/memory/claude/feedback-seed-cases.md` `58812ad94fc6` |
| `docs/memory/claude/feedback-standard-nouns.md` | feedback-standard-nouns.md | no | yes | no date | Mentura `docs/memory/claude/feedback-standard-nouns.md`; Mentura3 `docs/mentura/memory/claude/feedback-standard-nouns.md` `8d832fdc1742` |
| `docs/memory/claude/feedback-views-are-platform.md` | feedback-views-are-platform.md | no | yes | no date | Mentura `docs/memory/claude/feedback-views-are-platform.md`; Mentura3 `docs/mentura/memory/claude/feedback-views-are-platform.md` `1176e82ffa2d` |
| `docs/memory/claude/foundation-retired.md` | foundation-retired.md | no | yes | no date | Mentura `docs/memory/claude/foundation-retired.md`; Mentura3 `docs/mentura/memory/claude/foundation-retired.md` `f06f1f271924` |
| `docs/memory/claude/founder-is-own-icp.md` | founder-is-own-icp.md | no | yes | no date | Mentura `docs/memory/claude/founder-is-own-icp.md`; Mentura3 `docs/mentura/memory/claude/founder-is-own-icp.md` `37398c68e2e5` |
| `docs/memory/claude/founder-puzzle-skill.md` | founder-puzzle-skill.md | no | yes | no date | Mentura `docs/memory/claude/founder-puzzle-skill.md`; Mentura3 `docs/mentura/memory/claude/founder-puzzle-skill.md` `a42e8a7bd33e` |
| `docs/memory/claude/founder-suite.md` | founder-suite.md | no | yes | no date | Mentura `docs/memory/claude/founder-suite.md`; Mentura3 `docs/mentura/memory/claude/founder-suite.md` `b6ca3f8b2470` |
| `docs/memory/claude/grokbot-owns-prs.md` | grokbot-owns-prs.md | no | yes | no date | Mentura `docs/memory/claude/grokbot-owns-prs.md`; Mentura3 `docs/mentura/memory/claude/grokbot-owns-prs.md` `c6128cbbf485` |
| `docs/memory/claude/idea-decision-stream.md` | idea-decision-stream.md | no | yes | no date | Mentura `docs/memory/claude/idea-decision-stream.md`; Mentura3 `docs/mentura/memory/claude/idea-decision-stream.md` `af02b83a2973` |
| `docs/memory/claude/industry-as-one-venture.md` | industry-as-one-venture.md | no | yes | no date | Mentura `docs/memory/claude/industry-as-one-venture.md`; Mentura3 `docs/mentura/memory/claude/industry-as-one-venture.md` `5feed8bb56e0` |
| `docs/memory/claude/km-roles-sad-mad.md` | km-roles-sad-mad.md | no | yes | no date | Mentura `docs/memory/claude/km-roles-sad-mad.md`; Mentura3 `docs/mentura/memory/claude/km-roles-sad-mad.md` `272b023f7625` |
| `docs/memory/claude/knowledge-convention-code.md` | knowledge-convention-code.md | no | yes | no date | Mentura `docs/memory/claude/knowledge-convention-code.md`; Mentura3 `docs/mentura/memory/claude/knowledge-convention-code.md` `0ef4c2510041` |
| `docs/memory/claude/mad-maturity.md` | mad-maturity.md | no | yes | no date | Mentura `docs/memory/claude/mad-maturity.md`; Mentura3 `docs/mentura/memory/claude/mad-maturity.md` `10525c9c0790` |
| `docs/memory/claude/master-architecture.md` | master-architecture.md | no | yes | no date | Mentura `docs/memory/claude/master-architecture.md`; Mentura3 `docs/mentura/memory/claude/master-architecture.md` `fcf13d7de5f2` |
| `docs/memory/claude/memory.md` | Master Workspace | no | yes | no date | Mentura `docs/memory/claude/MEMORY.md`; Mentura3 `docs/mentura/memory/claude/MEMORY.md` `38e18eebff88` |
| `docs/memory/claude/mentor-coach-definitions.md` | mentor-coach-definitions.md | no | yes | no date | Mentura `docs/memory/claude/mentor-coach-definitions.md`; Mentura3 `docs/mentura/memory/claude/mentor-coach-definitions.md` `f96655dc3335` |
| `docs/memory/claude/mentura-discovery-strategy.md` | mentura-discovery-strategy.md | no | yes | no date | Mentura `docs/memory/claude/mentura-discovery-strategy.md`; Mentura3 `docs/mentura/memory/claude/mentura-discovery-strategy.md` `eac4fd8945e2` |
| `docs/memory/claude/mentura-discovery-workflow.md` | mentura-discovery-workflow.md | no | yes | no date | Mentura `docs/memory/claude/mentura-discovery-workflow.md`; Mentura3 `docs/mentura/memory/claude/mentura-discovery-workflow.md` `3e676a983469` |
| `docs/memory/claude/mentura-market-research.md` | mentura-market-research.md | no | yes | no date | Mentura `docs/memory/claude/mentura-market-research.md`; Mentura3 `docs/mentura/memory/claude/mentura-market-research.md` `a1a821ab7a5b` |
| `docs/memory/claude/methodology-consultancy.md` | methodology-consultancy.md | no | yes | no date | Mentura `docs/memory/claude/methodology-consultancy.md`; Mentura3 `docs/mentura/memory/claude/methodology-consultancy.md` `8450579808bf` |
| `docs/memory/claude/naive-docs-handoff.md` | naive-docs-handoff.md | no | yes | no date | Mentura `docs/memory/claude/naive-docs-handoff.md`; Mentura3 `docs/mentura/memory/claude/naive-docs-handoff.md` `90a9f341b9b9` |
| `docs/memory/claude/naive-docs-not-public.md` | naive-docs-not-public.md | no | yes | no date | Mentura `docs/memory/claude/naive-docs-not-public.md`; Mentura3 `docs/mentura/memory/claude/naive-docs-not-public.md` `b7880651afe8` |
| `docs/memory/claude/naive-phases-functions.md` | naive-phases-functions.md | no | yes | no date | Mentura `docs/memory/claude/naive-phases-functions.md`; Mentura3 `docs/mentura/memory/claude/naive-phases-functions.md` `858a7701fdf5` |
| `docs/memory/claude/naive-plugins-and-proving.md` | naive-plugins-and-proving.md | no | yes | no date | Mentura `docs/memory/claude/naive-plugins-and-proving.md`; Mentura3 `docs/mentura/memory/claude/naive-plugins-and-proving.md` `810ecd45dd8d` |
| `docs/memory/claude/naive-systems-doc.md` | naive-systems-doc.md | no | yes | no date | Mentura `docs/memory/claude/naive-systems-doc.md`; Mentura3 `docs/mentura/memory/claude/naive-systems-doc.md` `5480b0d07850` |
| `docs/memory/claude/polity-vision-and-roadmap-draft.md` | polity-vision-and-roadmap-draft.md | no | yes | no date | Mentura `docs/memory/claude/polity-vision-and-roadmap-draft.md`; Mentura3 `docs/mentura/memory/claude/polity-vision-and-roadmap-draft.md` `0dd4b61cc1ed` |
| `docs/memory/claude/precog.md` | precog.md | no | yes | no date | Mentura `docs/memory/claude/precog.md`; Mentura3 `docs/mentura/memory/claude/precog.md` `73eda53852c2` |
| `docs/memory/claude/preserved.md` | Claude's project memory notes, preserved | no | yes | no date | Mentura `docs/memory/claude/PRESERVED.md`; Mentura3 `docs/mentura/memory/claude/PRESERVED.md` `df4564726608` |
| `docs/memory/claude/problem-loop.md` | problem-loop.md | no | yes | no date | Mentura `docs/memory/claude/problem-loop.md`; Mentura3 `docs/mentura/memory/claude/problem-loop.md` `aeaa805c2b6c` |
| `docs/memory/claude/pstack-default.md` | pstack-default.md | no | yes | no date | Mentura `docs/memory/claude/pstack-default.md`; Mentura3 `docs/mentura/memory/claude/pstack-default.md` `a1a0694b21fe` |
| `docs/memory/claude/readmes-docs-as-code.md` | readmes-docs-as-code.md | no | yes | no date | Mentura `docs/memory/claude/readmes-docs-as-code.md`; Mentura3 `docs/mentura/memory/claude/readmes-docs-as-code.md` `97c8c5a0aab9` |
| `docs/memory/claude/research-engine-andtruth.md` | research-engine-andtruth.md | no | yes | no date | Mentura `docs/memory/claude/research-engine-andtruth.md`; Mentura3 `docs/mentura/memory/claude/research-engine-andtruth.md` `8fe46f5f253e` |
| `docs/memory/claude/talent-lead-rohith.md` | talent-lead-rohith.md | no | yes | no date | Mentura `docs/memory/claude/talent-lead-rohith.md`; Mentura3 `docs/mentura/memory/claude/talent-lead-rohith.md` `b4214a313599` |
| `docs/memory/claude/venture-console-plan.md` | venture-console-plan.md | no | yes | no date | Mentura `docs/memory/claude/venture-console-plan.md`; Mentura3 `docs/mentura/memory/claude/venture-console-plan.md` `e44cbedb2e5e` |
| `docs/memory/claude/venture-folder-knowledge-beside-code.md` | venture-folder-knowledge-beside-code.md | no | yes | no date | Mentura `docs/memory/claude/venture-folder-knowledge-beside-code.md`; Mentura3 `docs/mentura/memory/claude/venture-folder-knowledge-beside-code.md` `3161c38fd114` |
| `docs/memory/claude/venture-identity-legal-entity.md` | venture-identity-legal-entity.md | no | yes | no date | Mentura `docs/memory/claude/venture-identity-legal-entity.md`; Mentura3 `docs/mentura/memory/claude/venture-identity-legal-entity.md` `f10d78c68455` |
| `docs/memory/claude/workflow-review.md` | workflow-review-2026-10-26.md | yes | yes | 2026-10-26, same date in each copy | Mentura `docs/memory/claude/workflow-review-2026-10-26.md`; Mentura3 `docs/mentura/memory/claude/workflow-review-2026-10-26.md` `c6474098f10e` |
| `docs/memory/claude/workspace-owned-conversations.md` | workspace-owned-conversations.md | no | yes | no date | Mentura `docs/memory/claude/workspace-owned-conversations.md`; Mentura3 `docs/mentura/memory/claude/workspace-owned-conversations.md` `3e6d5d8beae7` |
| `docs/research/dev_docs_site_research.md` | Building developer documentation sites from MDX on Vercel | yes | yes | 2026-10-28, same date in each copy | Mentura `docs/research/DEV_DOCS_SITE_RESEARCH_2026-10-28.md`; Mentura3 `docs/mentura/research/DEV_DOCS_SITE_RESEARCH_2026-10-28.md` `b6ca9d95a569` |
| `docs/research/mdx_marketing_and_brand.md` | MDX marketing pages and brand assets | yes | yes | 2026-10-28, same date in each copy | Mentura `docs/research/MDX_MARKETING_AND_BRAND_2026-10-28.md`; Mentura3 `docs/mentura/research/MDX_MARKETING_AND_BRAND_2026-10-28.md` `3460ffc77088` |
| `docs/research/nextjs_react_naive_mapping.md` | Mapping the Next.js and React docs to Naive | yes | yes | 2026-10-28, same date in each copy | Mentura `docs/research/NEXTJS_REACT_NAIVE_MAPPING_2026-10-28.md`; Mentura3 `docs/mentura/research/NEXTJS_REACT_NAIVE_MAPPING_2026-10-28.md` `9afdabb5aacc` |
| `docs/reviews/2026-11-02-five-step-review.md` | Five-step review, 2026-11-02 | yes | yes | 2026-11-02, same date in each copy | Mentura `docs/reviews/2026-11-02-five-step-review.md`; Mentura3 `docs/mentura/reviews/2026-11-02-five-step-review.md` `b76415de4145` |
| `docs/reviews/2026-11-02-promised-vs-landed.md` | Promised vs landed: tchjhnsn/everything-ecosystem, Nov 2, 2026 | yes | yes | 2026-11-02, same date in each copy | Mentura `docs/reviews/2026-11-02-promised-vs-landed.md`; Mentura3 `docs/mentura/reviews/2026-11-02-promised-vs-landed.md` `b0545e337a13` |
| `docs/reviews/2026-11-02-unwired-diagnosis.md` | Unwired diagnosis, 2026-11-02 | yes | yes | 2026-11-02, same date in each copy | Mentura `docs/reviews/2026-11-02-unwired-diagnosis.md`; Mentura3 `docs/mentura/reviews/2026-11-02-unwired-diagnosis.md` `5b0f13609282` |
| `docs/reviews/2026-11-03-architecture-inventory.md` | Architecture inventory, 2026-11-03 | yes | yes | 2026-11-03, same date in each copy | Mentura `docs/reviews/2026-11-03-architecture-inventory.md`; Mentura3 `docs/mentura/reviews/2026-11-03-architecture-inventory.md` `9eb3542cee46` |
| `docs/reviews/2026-11-03-preservation/merged-ledger.md` | Merged preservation ledger: Grok Bot audit, Claude memory audit and Claude's export (public copy) | no | yes | no date | Mentura `docs/reviews/2026-11-03-preservation/merged-ledger.md`; Mentura3 `docs/mentura/reviews/2026-11-03-preservation/merged-ledger.md` `686150b331f1` |
| `docs/reviews/2026-11-05-closure.md` | Closure list, 2026-11-05 | yes | yes | 2026-11-05, same date in each copy | Mentura `docs/reviews/2026-11-05-closure.md`; Mentura3 `docs/mentura/reviews/2026-11-05-closure.md` `de88c60004d6` |
| `docs/reviews/ontology-golden/agreement.md` | Agreement between gated labels and Torian's rulings, 2026-11-03 | yes | yes | 2026-11-03, same date in each copy | Mentura `docs/reviews/ontology-golden/AGREEMENT_2026-11-03.md`; Mentura3 `docs/mentura/reviews/ontology-golden/AGREEMENT_2026-11-03.md` `49643c926544` |
| `docs/reviews/ontology-program/reconcile/sample.md` | Sample of gated labels for Torian to rule on | no | yes | no date | Mentura `docs/reviews/ontology-program/reconcile/SAMPLE.md`; Mentura3 `docs/mentura/reviews/ontology-program/reconcile/SAMPLE.md` `27a30f45b431` |

## Design documents in one repo

154 named topics appear in one repo.

| topic | title | dated | identical | newest | copies |
| --- | --- | --- | --- | --- | --- |
| `docs/design/activity_catalog.md` | The activity catalog | yes | yes | 2026-11-25, same date in each copy | Naive `docs/design/ACTIVITY_CATALOG_2026-11-25.md` `6ba24f8fa48a` |
| `docs/design/agent_runtime.md` | Naive runs agents: runtime research and proposal | yes | yes | 2026-11-02, same date in each copy | Naive `docs/design/AGENT_RUNTIME_2026-11-02.md` `858539882f08` |
| `docs/design/agent_spawn_coalition_research.md` | When to spawn, keep, and include agents: a coalition and transaction-cost rule for Naive | yes | yes | 2026-11-02, same date in each copy | Naive `docs/design/AGENT_SPAWN_COALITION_RESEARCH_2026-11-02.md` `c8bacabeb720` |
| `docs/design/agent_stack.md` | Naive across the agent stack | yes | yes | 2026-12-01, same date in each copy | Naive `docs/design/AGENT_STACK_2026-12-01.md` `07d6b64e810b` |
| `docs/design/architecture.md` | Naive's architecture | yes | yes | 2026-11-28, same date in each copy | Naive `docs/design/ARCHITECTURE_2026-11-28.md` `1eef7d120704` |
| `docs/design/bets.md` | Bets: strategy claims written the way requirements are written | yes | yes | 2026-11-26, same date in each copy | Naive `docs/design/BETS_2026-11-26.md` `2eda95d6a50f` |
| `docs/design/blackboard_storage_cost.md` | Storage cost of the blackboard method | yes | yes | 2026-11-02, same date in each copy | Naive `docs/design/BLACKBOARD_STORAGE_COST_2026-11-02.md` `c31c99dd8b35` |
| `docs/design/build_or_integrate.md` | Build or integrate: which business systems Naive builds and which it connects | yes | yes | 2026-11-30, same date in each copy | Naive `docs/design/BUILD_OR_INTEGRATE_2026-11-30.md` `cfb03c5892dd` |
| `docs/design/business_documents.md` | Business documents from records | yes | yes | 2026-12-01, same date in each copy | Naive `docs/design/BUSINESS_DOCUMENTS_2026-12-01.md` `e61e65b5a079` |
| `docs/design/chart_of_accounts.md` | Chart of accounts | yes | yes | 2026-12-03, same date in each copy | Naive `docs/design/CHART_OF_ACCOUNTS_2026-12-03.md` `898850ce624d` |
| `docs/design/competitor_research_owner_and_objects.md` | Who owns competitor research, and the objects it fetches and produces | yes | yes | 2026-11-02, same date in each copy | Naive `docs/design/COMPETITOR_RESEARCH_OWNER_AND_OBJECTS_2026-11-02.md` `85482489ea68` |
| `docs/design/data_quality.md` | Data quality by ISO/IEC 25012 | yes | yes | 2026-12-03, same date in each copy | Naive `docs/design/DATA_QUALITY_2026-12-03.md` `1899c37539f1` |
| `docs/design/dataset_specification_v0.md` | Naive Ventures dataset: specification v0 | yes | yes | 2026-12-02, same date in each copy | Dogfood `docs/design/DATASET_SPECIFICATION_v0_2026-12-02.md` `f3cbeeeda145` |
| `docs/design/debt_program.md` | Clearing all of Naive's debt as one program | yes | yes | 2026-12-08, same date in each copy | Naive `docs/design/DEBT_PROGRAM_2026-12-08.md` `75eaeb1f7408` |
| `docs/design/declared_records_links_triggers.md` | Declared records, links and triggers: two layers, typed questions, blind reproduction, scoped agents and premise rate (revision 4) | yes | yes | 2026-11-02, same date in each copy | Naive `docs/design/DECLARED_RECORDS_LINKS_TRIGGERS_2026-11-02.md` `1614637f64cc` |
| `docs/design/directional_pair_agents.md` | Directional pair agents (X@Y): design and light research | yes | yes | 2026-11-02, same date in each copy | Naive `docs/design/DIRECTIONAL_PAIR_AGENTS_2026-11-02.md` `2d7e897841cb` |
| `docs/design/document_gaps.md` | Document gaps | yes | yes | 2026-12-03, same date in each copy | Naive `docs/design/DOCUMENT_GAPS_2026-12-03.md` `52aef2e6993f` |
| `docs/design/documents.md` | Documents: what gets printed, presented and published, and in what order | yes | yes | 2026-11-26, same date in each copy | Naive `docs/design/DOCUMENTS_2026-11-26.md` `eb7bef7bde71` |
| `docs/design/element_anatomy.md` | Element anatomy | yes | yes | 2026-12-04, same date in each copy | Naive `docs/design/ELEMENT_ANATOMY_2026-12-04.md` `837b74fff263` |
| `docs/design/element_anatomy_spec.md` | Element anatomy spec | yes | yes | 2026-12-04, same date in each copy | Naive `docs/design/ELEMENT_ANATOMY_SPEC_2026-12-04.md` `df532f8a6bd4` |
| `docs/design/events_forecasts_verification.md` | Events, forecasts, and verification without a person in the loop | yes | yes | 2026-12-02, same date in each copy | Dogfood `docs/design/EVENTS_FORECASTS_VERIFICATION_2026-12-02.md` `67f4aa833581` |
| `docs/design/feature_reports.md` | Feature reports | yes | yes | 2026-11-27, same date in each copy | Naive `docs/design/FEATURE_REPORTS_2026-11-27.md` `4b59b2b61e7f` |
| `docs/design/finance_codebook_nvidia.md` | Finance codebook for NVIDIA blocks (draft) | yes | yes | 2026-12-03, same date in each copy | Dogfood `docs/design/FINANCE_CODEBOOK_NVIDIA_2026-12-03.md` `76aabe4752a4` |
| `docs/design/finance_preview.md` | Finance in the ventures dataset: preview (2026-12-02) | yes | yes | 2026-12-02, same date in each copy | Dogfood `docs/design/FINANCE_PREVIEW_2026-12-02.md` `080a110e36e7` |
| `docs/design/finance_sources_and_types.md` | Finance: where each value comes from, and its type (draft, 2026-12-02) | yes | yes | 2026-12-02, same date in each copy | Dogfood `docs/design/FINANCE_SOURCES_AND_TYPES_2026-12-02.md` `ab6164b8e1e2` |
| `docs/design/financial_facts.md` | Financial facts | yes | yes | 2026-12-03, same date in each copy | Naive `docs/design/FINANCIAL_FACTS_2026-12-03.md` `d6e871998fb2` |
| `docs/design/financial_statements.md` | Financial statements | yes | yes | 2026-12-03, same date in each copy | Naive `docs/design/FINANCIAL_STATEMENTS_2026-12-03.md` `d96abafc69c7` |
| `docs/design/fiscal_calendar.md` | Fiscal calendar | yes | yes | 2026-12-03, same date in each copy | Naive `docs/design/FISCAL_CALENDAR_2026-12-03.md` `2945d9b3456a` |
| `docs/design/forecast_lifecycle.md` | Forecast lifecycle | yes | yes | 2026-12-02, same date in each copy | Dogfood `docs/design/FORECAST_LIFECYCLE_2026-12-02.md` `2767a005711b` |
| `docs/design/forecasts_and_machine_verification.md` | Forecasts with a lifecycle, events, and machine verification | yes | yes | 2026-12-02, same date in each copy | Naive `docs/design/FORECASTS_AND_MACHINE_VERIFICATION_2026-12-02.md` `05bdebd54205` |
| `docs/design/function_packages.md` | Function packages | yes | yes | 2026-12-01, same date in each copy | Naive `docs/design/FUNCTION_PACKAGES_2026-12-01.md` `13ad38a27dbe` |
| `docs/design/functions_to_agents.md` | The 13 functions and the agents that serve them | yes | yes | 2026-11-02, same date in each copy | Naive `docs/design/FUNCTIONS_TO_AGENTS_2026-11-02.md` `a1d86efde132` |
| `docs/design/glossary_loop_harness.md` | Glossary loop and harness: clearing the term backlog into vocabulary objects, keeping them current and used | yes | yes | 2026-11-02, same date in each copy | Naive `docs/design/GLOSSARY_LOOP_HARNESS_2026-11-02.md` `be6bec51a1c9` |
| `docs/design/handoff_clear_naive_debt.md` | Handoff: Clear all of Naive's debt (unit waves) | yes | yes | 2026-12-09, same date in each copy | Naive `docs/design/HANDOFF_CLEAR_NAIVE_DEBT_2026-12-09.md` `658e9786b723` |
| `docs/design/headless_harness.md` | A harness of our own, headless first | yes | yes | 2026-12-07, same date in each copy | Naive `docs/design/HEADLESS_HARNESS_2026-12-07.md` `89fe222d3830` |
| `docs/design/headless_reflect.md` | Headless Reflect: one core, two hosts | yes | yes | 2026-11-10, same date in each copy | Mentura3 `docs/design/HEADLESS_REFLECT_2026-11-10.md` `00672e171cf6` |
| `docs/design/hooks_and_loops.md` | Hooks and loops across the 13 functions | yes | yes | 2026-11-26, same date in each copy | Naive `docs/design/HOOKS_AND_LOOPS_2026-11-26.md` `546c8224b97e` |
| `docs/design/hosted_working_copy.md` | Running Naive on a hosted store | yes | yes | 2026-11-07, same date in each copy | Naive `docs/design/HOSTED_WORKING_COPY_2026-11-07.md` `4e4b5f1589d2` |
| `docs/design/how_naive_uses_effect.md` | How Naive uses Effect: the generator, gaps and uses | yes | yes | 2026-12-07, same date in each copy | Naive `docs/design/HOW_NAIVE_USES_EFFECT_2026-12-07.md` `8bf4b5cef7ab` |
| `docs/design/idea_generator.md` | Idea generator: building an idea step by step | yes | yes | 2026-11-30, same date in each copy | Naive `docs/design/IDEA_GENERATOR_2026-11-30.md` `77d52358ec48` |
| `docs/design/impact_tiers_brief.md` | Impact tiers and rule learning: research brief (Nov 1, 2026) | yes | yes | 2026-11-01, same date in each copy | Naive `docs/design/IMPACT_TIERS_BRIEF_2026-11-01.md` `cc15dcdd5bb1` |
| `docs/design/invoices_and_payments.md` | Invoices and payments | yes | yes | 2026-12-03, same date in each copy | Naive `docs/design/INVOICES_AND_PAYMENTS_2026-12-03.md` `87571ab5c294` |
| `docs/design/jev-inventory.md` | Jev inventory for Naive | no | yes | no date | Naive `docs/design/jev-inventory.md` `05c05776f661` |
| `docs/design/jev_build_report.md` | Jev in Naive: build report | yes | yes | 2026-11-28, same date in each copy | Naive `docs/design/JEV_BUILD_REPORT_2026-11-28.md` `aeb4af70504a` |
| `docs/design/jev_in_naive.md` | Jev in Naive: where a classifier replaces generation | yes | yes | 2026-11-28, same date in each copy | Naive `docs/design/JEV_IN_NAIVE_2026-11-28.md` `dd5742cf9918` |
| `docs/design/judge_on_decision_model.md` | Naive's judge on Effect's DecisionModel | yes | yes | 2026-12-07, same date in each copy | Naive `docs/design/JUDGE_ON_DECISION_MODEL_2026-12-07.md` `51f63a41e9f5` |
| `docs/design/language_tags.md` | Language tags | yes | yes | 2026-12-03, same date in each copy | Naive `docs/design/LANGUAGE_TAGS_2026-12-03.md` `36dc54a3cbed` |
| `docs/design/layer_inventory.md` | Layer inventory of Naive (evidence for the top-down reorganization) | yes | yes | 2026-11-30, same date in each copy | Naive `docs/design/LAYER_INVENTORY_2026-11-30.md` `0eff7df8fe28` |
| `docs/design/lead_agents.md` | Lead agents | yes | yes | 2026-11-08, same date in each copy | Naive `docs/design/LEAD_AGENTS_2026-11-08.md` `fd06d46a30df` |
| `docs/design/lean_canvas_shared_kernel.md` | The Lean Canvas as the venture's shared kernel | yes | yes | 2026-11-22, same date in each copy | Naive `docs/design/LEAN_CANVAS_SHARED_KERNEL_2026-11-22.md` `82efff162402` |
| `docs/design/mad_contract.md` | The venture-to-software contract (Naive to MAD) | yes | yes | 2026-11-19, same date in each copy | Naive `docs/design/MAD_CONTRACT_2026-11-19.md` `e9be3ba1b28a` |
| `docs/design/makers_target_baseline_gap.md` | Makers: target, baseline and gap | yes | yes | 2026-11-29, same date in each copy | Naive `docs/design/MAKERS_TARGET_BASELINE_GAP_2026-11-29.md` `158c672e446d` |
| `docs/design/measured_evidence.md` | Measured evidence | yes | yes | 2026-11-19, same date in each copy | Naive `docs/design/MEASURED_EVIDENCE_2026-11-19.md` `602af23ba860` |
| `docs/design/models/audit-2026-12-06/business.report.md` | Business | no | yes | no date | Naive `docs/design/models/audit-2026-12-06/business.report.md` `9250f960dc4f` |
| `docs/design/models/audit-2026-12-06/docrung.report.md` | DocRung | no | yes | no date | Naive `docs/design/models/audit-2026-12-06/docrung.report.md` `88b9b66dc5ad` |
| `docs/design/models/headless-harness/report-session.md` | Session | no | yes | no date | Naive `docs/design/models/headless-harness/report-Session.md` `adda8d9e9051` |
| `docs/design/models/headless-harness/report-sessionlose.md` | Session | no | yes | no date | Naive `docs/design/models/headless-harness/report-SessionLose.md` `571b0f9605d0` |
| `docs/design/models/headless-harness/report-sessionnodrain.md` | Session | no | yes | no date | Naive `docs/design/models/headless-harness/report-SessionNoDrain.md` `23dc25889496` |
| `docs/design/models/record-types/naive-bug.txt` | naive-bug.txt | no | yes | no date | Naive `docs/design/models/record-types/naive-bug.txt` `da62510b0f9c` |
| `docs/design/models/workflows-as-effect/report-fixed.md` | Run | no | yes | no date | Naive `docs/design/models/workflows-as-effect/report-fixed.md` `fae902fd9f0d` |
| `docs/design/models/workflows-as-effect/report-reason.md` | Reason | no | yes | no date | Naive `docs/design/models/workflows-as-effect/report-reason.md` `faddfe5db92a` |
| `docs/design/models/workflows-as-effect/report-runplus-nokey.md` | RunPlus | no | yes | no date | Naive `docs/design/models/workflows-as-effect/report-runplus-nokey.md` `3883651cbfbf` |
| `docs/design/models/workflows-as-effect/report-runplus.md` | RunPlus | no | yes | no date | Naive `docs/design/models/workflows-as-effect/report-runplus.md` `f5afdcd55b98` |
| `docs/design/models/workflows-as-effect/report-shipped.md` | Run | no | yes | no date | Naive `docs/design/models/workflows-as-effect/report-shipped.md` `d208b6f92518` |
| `docs/design/monorepo_layout.md` | One engine, many graphs | yes | yes | 2026-12-09, same date in each copy | Naive `docs/design/MONOREPO_LAYOUT_2026-12-09.md` `a48336ba9093` |
| `docs/design/naive_records_contract.md` | The contract Naive reads: dataset businesses as Naive records | yes | yes | 2026-12-02, same date in each copy | Dogfood `docs/design/NAIVE_RECORDS_CONTRACT_2026-12-02.md` `54c713bb02d9` |
| `docs/design/naive_traces_and_langchain.md` | Traces in the file system, and exactly what Naive takes from LangChain | yes | yes | 2026-11-06, same date in each copy | Naive `docs/design/NAIVE_TRACES_AND_LANGCHAIN_2026-11-06.md` `596cad347522` |
| `docs/design/nouns_verbs_vs_palantir.md` | Naive's nouns and verbs vs Palantir's semantic and kinetic halves | yes | yes | 2026-11-02, same date in each copy | Naive `docs/design/NOUNS_VERBS_VS_PALANTIR_2026-11-02.md` `a67a9dcbc14e` |
| `docs/design/observed_venture_actor.md` | Observed ventures (EE-193) | yes | yes | 2026-11-26, same date in each copy | Naive `docs/design/OBSERVED_VENTURE_ACTOR_2026-11-26.md` `0dfed697026e` |
| `docs/design/observed_ventures.md` | Observed ventures in Naive: claims, relations, sources, cards, refresh and evals | yes | yes | 2026-11-26, same date in each copy | Naive `docs/design/OBSERVED_VENTURES_2026-11-26.md` `7b1f6404cd9a` |
| `docs/design/offline_sync.md` | Offline sync between a working copy and a business store | yes | yes | 2026-11-25, same date in each copy | Naive `docs/design/OFFLINE_SYNC_2026-11-25.md` `da9a1976f5c8` |
| `docs/design/palantir_ontology.md` | Palantir and its Ontology: deep research for Naive | yes | yes | 2026-11-02, same date in each copy | Naive `docs/design/PALANTIR_ONTOLOGY_2026-11-02.md` `de0e5656d508` |
| `docs/design/pcf_coverage.md` | A workflow for every APQC process, a skill for every process group | yes | yes | 2026-11-27, same date in each copy | Naive `docs/design/PCF_COVERAGE_2026-11-27.md` `afc1a6518cac` |
| `docs/design/person_graph.md` | The person graph | yes | yes | 2026-11-10, same date in each copy | Naive `docs/design/PERSON_GRAPH_2026-11-10.md` `04b22cd4cf3e` |
| `docs/design/phase_gate_strength.md` | Phase gate strength | yes | yes | 2026-11-22, same date in each copy | Naive `docs/design/PHASE_GATE_STRENGTH_2026-11-22.md` `7cff7170ad2d` |
| `docs/design/phases_subphases_and_playbooks.md` | Phases, subphases, checkpoints and exit playbooks | yes | yes | 2026-11-30, same date in each copy | Naive `docs/design/PHASES_SUBPHASES_AND_PLAYBOOKS_2026-11-30.md` `c8ed8c5be906` |
| `docs/design/phases_subphases_build_plan.md` | Build plan: subphases, checkpoints, capabilities and exit playbooks | yes | yes | 2026-11-30, same date in each copy | Naive `docs/design/PHASES_SUBPHASES_BUILD_PLAN_2026-11-30.md` `075909b0de55` |
| `docs/design/plugin_setup_and_business_folder.md` | The plugin as the front door, and the business folder a person sees | yes | yes | 2026-12-06, same date in each copy | Naive `docs/design/PLUGIN_SETUP_AND_BUSINESS_FOLDER_2026-12-06.md` `2e9414b83357` |
| `docs/design/plugin_setup_build_plan.md` | Build plan: agents, permissions and the business folder on the stateful graph | yes | yes | 2026-12-06, same date in each copy | Naive `docs/design/PLUGIN_SETUP_BUILD_PLAN_2026-12-06.md` `9ef9495a7b42` |
| `docs/design/pre_registration.md` | Pre-registration: the durable object that comes before the strategy documents | yes | yes | 2026-11-26, same date in each copy | Naive `docs/design/PRE_REGISTRATION_2026-11-26.md` `35c0a631a59b` |
| `docs/design/precog_definition.md` | What "precog" should mean in the Naive ontology | yes | yes | 2026-11-02, same date in each copy | Naive `docs/design/PRECOG_DEFINITION_2026-11-02.md` `c40f093d3974` |
| `docs/design/problem_hierarchy.md` | The customer problem hierarchy | yes | yes | 2026-11-26, same date in each copy | Naive `docs/design/PROBLEM_HIERARCHY_2026-11-26.md` `d2da428889f3` |
| `docs/design/product_classification.md` | Product classification | yes | yes | 2026-12-03, same date in each copy | Naive `docs/design/PRODUCT_CLASSIFICATION_2026-12-03.md` `e61bad67617d` |
| `docs/design/proving_work.md` | Proving work was done, not taking an agent's word for it | yes | yes | 2026-11-27, same date in each copy | Naive `docs/design/PROVING_WORK_2026-11-27.md` `11f7d460ef98` |
| `docs/design/publish_that_deploys.md` | A publish that deploys, 2026-12-08 | yes | yes | 2026-12-08, same date in each copy | Naive `docs/design/PUBLISH_THAT_DEPLOYS_2026-12-08.md` `ed9fa8e7681c` |
| `docs/design/raw_triage.md` | Raw capture and triage | yes | yes | 2026-11-09, same date in each copy | Naive `docs/design/RAW_TRIAGE_2026-11-09.md` `2713f2aeb7c9` |
| `docs/design/readme_docs_conventions.md` | READMEs as the docs: a book-shaped convention for Naive | yes | yes | 2026-11-02, same date in each copy | Naive `docs/design/README_DOCS_CONVENTIONS_2026-11-02.md` `59a0a48c3f0c` |
| `docs/design/record_types.md` | Naive's missing record types: the full list | yes | yes | 2026-12-08, same date in each copy | Naive `docs/design/RECORD_TYPES_2026-12-08.md` `62a7182cf76d` |
| `docs/design/reference_library_app.md` | The reference library as an app: companies and key people, one index, queryable | yes | yes | 2026-12-03, same date in each copy | Naive `docs/design/REFERENCE_LIBRARY_APP_2026-12-03.md` `8eea1194aa10` |
| `docs/design/reflect_domain.md` | Reflect: domain design | yes | yes | 2026-11-12, same date in each copy | Mentura3 `docs/design/REFLECT_DOMAIN_2026-11-12.md` `32d058a9c23e` |
| `docs/design/reflect_framework.md` | Reflect as a framework for a life | yes | yes | 2026-11-19, same date in each copy | Mentura3 `docs/design/REFLECT_FRAMEWORK_2026-11-19.md` `1da34e8f4453` |
| `docs/design/reflect_friendship.md` | Friendship: an ontology and an evaluation tool | yes | yes | 2026-11-21, same date in each copy | Mentura3 `docs/design/REFLECT_FRIENDSHIP_2026-11-21.md` `171911b5bb70` |
| `docs/design/reflect_quotes.md` | Quotes and their tags: the schema for claims and beliefs | yes | yes | 2026-11-20, same date in each copy | Mentura3 `docs/design/REFLECT_QUOTES_2026-11-20.md` `d927b7e2d851` |
| `docs/design/reflect_system.md` | Reflect: system design | yes | yes | 2026-11-12, same date in each copy | Mentura3 `docs/design/REFLECT_SYSTEM_2026-11-12.md` `9af9f0cc31d7` |
| `docs/design/reflect_ui.md` | Reflect: interface design | yes | yes | 2026-11-12, same date in each copy | Mentura3 `docs/design/REFLECT_UI_2026-11-12.md` `12db4b87b05c` |
| `docs/design/requirement_owners.md` | Requirement owners and deletion records | yes | yes | 2026-11-19, same date in each copy | Naive `docs/design/REQUIREMENT_OWNERS_2026-11-19.md` `393e3c1fc501` |
| `docs/design/research_priorities.md` | What research Naive needs, ranked | yes | yes | 2026-11-24, same date in each copy | Naive `docs/design/RESEARCH_PRIORITIES_2026-11-24.md` `a039cd41fd99` |
| `docs/design/rl_method_router_research.md` | Reinforcement Learning Method Router: does it exist? | yes | yes | 2026-11-01, same date in each copy | Naive `docs/design/RL_METHOD_ROUTER_RESEARCH_2026-11-01.md` `6328d7bd4f32` |
| `docs/design/roles_as_agents.md` | Roles as agents, linked to the PCF | yes | yes | 2026-11-28, same date in each copy | Naive `docs/design/ROLES_AS_AGENTS_2026-11-28.md` `027d253948ec` |
| `docs/design/schole_uxcel.md` | Scholē rebuilt after Uxcel, with Aristotle's works as courses (2026-11-21) | yes | yes | 2026-11-21, same date in each copy | Mentura3 `docs/design/SCHOLE_UXCEL_2026-11-21.md` `35f5aa0fd36e` |
| `docs/design/signal_detection.md` | Signal detection in Naive | yes | yes | 2026-11-07, same date in each copy | Naive `docs/design/SIGNAL_DETECTION_2026-11-07.md` `d7996f256add` |
| `docs/design/signed_identity.md` | Signed identity for persons and workers | yes | yes | 2026-12-08, same date in each copy | Naive `docs/design/SIGNED_IDENTITY_2026-12-08.md` `50dc3cb2435c` |
| `docs/design/simulation.md` | Simulating businesses end to end | yes | yes | 2026-11-26, same date in each copy | Naive `docs/design/SIMULATION_2026-11-26.md` `ac946e6b4287` |
| `docs/design/skipped_work_and_specialists.md` | Skipped work and temporary specialists | yes | yes | 2026-11-26, same date in each copy | Naive `docs/design/SKIPPED_WORK_AND_SPECIALISTS_2026-11-26.md` `67f7791a9cbc` |
| `docs/design/source_rubric_and_confidence.md` | Source rubric and confidence tags | yes | yes | 2026-12-02, same date in each copy | Dogfood `docs/design/SOURCE_RUBRIC_AND_CONFIDENCE_2026-12-02.md` `828a433cf7d2` |
| `docs/design/standards_catalog.md` | Catalog of outside standards | yes | yes | 2026-11-19, same date in each copy | Naive `docs/design/STANDARDS_CATALOG_2026-11-19.md` `a2f23b805d59` |
| `docs/design/stateful_graph_every_project.md` | A stateful graph machine for every project | yes | yes | 2026-12-06, same date in each copy | Naive `docs/design/STATEFUL_GRAPH_EVERY_PROJECT_2026-12-06.md` `46e2e1bd690d` |
| `docs/design/stateful_graph_machine.md` | A stateful graph machine for every project | yes | yes | 2026-12-06, same date in each copy | Naive `docs/design/STATEFUL_GRAPH_MACHINE_2026-12-06.md` `46e2e1bd690d` |
| `docs/design/strategy_building_blocks.md` | Strategy building blocks | yes | yes | 2026-12-01, same date in each copy | Naive `docs/design/STRATEGY_BUILDING_BLOCKS_2026-12-01.md` `cc0958956358` |
| `docs/design/strategy_codebook_audit.md` | Strategy codebook audit | yes | yes | 2026-12-02, same date in each copy | Dogfood `docs/design/STRATEGY_CODEBOOK_AUDIT_2026-12-02.md` `933250573579` |
| `docs/design/strategy_contract.md` | Strategy's contract with the other functions | yes | yes | 2026-12-02, same date in each copy | Dogfood `docs/design/STRATEGY_CONTRACT_2026-12-02.md` `47f277aaa035` |
| `docs/design/strategy_dataset.md` | The strategy dataset: what it is, what it is for, how it is built | yes | yes | 2026-12-02, same date in each copy | Dogfood `docs/design/STRATEGY_DATASET_2026-12-02.md` `ea77616deb6f` |
| `docs/design/sustainability_disclosures.md` | Sustainability disclosures | yes | yes | 2026-12-03, same date in each copy | Naive `docs/design/SUSTAINABILITY_DISCLOSURES_2026-12-03.md` `814d0394fdb1` |
| `docs/design/symbolic_system_ontology.md` | Naive as a symbolic system: analogs, ontology, capabilities | yes | yes | 2026-11-02, same date in each copy | Naive `docs/design/SYMBOLIC_SYSTEM_ONTOLOGY_2026-11-02.md` `002f248e2040` |
| `docs/design/systems_as_views.md` | Business systems as views over one record store | yes | yes | 2026-11-30, same date in each copy | Naive `docs/design/SYSTEMS_AS_VIEWS_2026-11-30.md` `1c9eb77718a5` |
| `docs/design/term_grade_names_premise.md` | Attacking "scoped sense" and "invention", and choosing past participles for how we took a term | yes | yes | 2026-11-02, same date in each copy | Naive `docs/design/TERM_GRADE_NAMES_PREMISE_2026-11-02.md` `03c236d189d1` |
| `docs/design/tier_l_spec_change.md` | TIER_L_SPEC_CHANGE_2026-12-02.md | yes | yes | 2026-12-02, same date in each copy | Dogfood `docs/design/TIER_L_SPEC_CHANGE_2026-12-02.md` `5a39d4583a7d` |
| `docs/design/tier_p_selection.md` | Tier P selection: first public company (2026-12-02) | yes | yes | 2026-12-02, same date in each copy | Dogfood `docs/design/TIER_P_SELECTION_2026-12-02.md` `9a9fa2494895` |
| `docs/design/tool_visibility.md` | Tool recommendations that favour visibility and ownership (EE-222) | yes | yes | 2026-11-26, same date in each copy | Naive `docs/design/TOOL_VISIBILITY_2026-11-26.md` `b6710a6562ec` |
| `docs/design/top_down_reorganization.md` | Top-down reorganization: a composable ERP on a version-controlled record store | yes | yes | 2026-11-30, same date in each copy | Naive `docs/design/TOP_DOWN_REORGANIZATION_2026-11-30.md` `2f00f372ab52` |
| `docs/design/transitions_block_shape.md` | The transitions block: the shape, settled and committed | yes | yes | 2026-12-08, same date in each copy | Naive `docs/design/TRANSITIONS_BLOCK_SHAPE_2026-12-08.md` `eb566e425c23` |
| `docs/design/typesafe-docs-notes.md` | Jev by Typesafe: docs notes (read 2026-11-28) | no | yes | no date | Naive `docs/design/typesafe-docs-notes.md` `d84731e4d484` |
| `docs/design/typesafe_jev_vs_llm.md` | TypeSafe Jev vs language models for Naive's functions | yes | yes | 2026-11-02, same date in each copy | Naive `docs/design/TYPESAFE_JEV_VS_LLM_2026-11-02.md` `5039d5404add` |
| `docs/design/typescript_and_effect_runtime.md` | TypeScript everywhere and ventures that run on Effect | yes | yes | 2026-11-22, same date in each copy | Naive `docs/design/TYPESCRIPT_AND_EFFECT_RUNTIME_2026-11-22.md` `b1463ea1b646` |
| `docs/design/upper_ontology.md` | Upper ontology: things, places and product as a role | yes | yes | 2026-11-19, same date in each copy | Naive `docs/design/UPPER_ONTOLOGY_2026-11-19.md` `55ff6f4fc49c` |
| `docs/design/venture_anatomy_matrix.md` | The Venture Anatomy Matrix | yes | yes | 2026-11-22, same date in each copy | Naive `docs/design/VENTURE_ANATOMY_MATRIX_2026-11-22.md` `f469de34c2ab` |
| `docs/design/venture_graph.md` | The venture graph | yes | yes | 2026-12-03, same date in each copy | Naive `docs/design/VENTURE_GRAPH_2026-12-03.md` `1fe643215c51` |
| `docs/design/venture_in_a_box.md` | A venture in a box | yes | yes | 2026-12-03, same date in each copy | Naive `docs/design/VENTURE_IN_A_BOX_2026-12-03.md` `89ea95be3943` |
| `docs/design/venture_org_ontology.md` | Venture vs organization: a sourced ontology for Naive | yes | yes | 2026-11-02, same date in each copy | Naive `docs/design/VENTURE_ORG_ONTOLOGY_2026-11-02.md` `5cf6c7f2b061` |
| `docs/design/ventures_dataset_dimensions.md` | Dimensions for every element (draft) | yes | yes | 2026-12-03, same date in each copy | Dogfood `docs/design/VENTURES_DATASET_DIMENSIONS_2026-12-03.md` `48ab52a89f13` |
| `docs/design/willamette_preview.md` | Willamette Valley Vineyards in the ventures dataset: preview (2026-12-02) | yes | yes | 2026-12-02, same date in each copy | Dogfood `docs/design/WILLAMETTE_PREVIEW_2026-12-02.md` `633e5c53d72d` |
| `docs/design/willamette_strategy_preview.md` | Willamette Valley Vineyards: strategy across 18 annual reports (2009 to 2026) | yes | yes | 2026-12-02, same date in each copy | Dogfood `docs/design/WILLAMETTE_STRATEGY_PREVIEW_2026-12-02.md` `ed1e9681ce8c` |
| `docs/design/workflow_gaps.md` | Gaps in the dataset workflow, and their fixes | yes | yes | 2026-12-02, same date in each copy | Dogfood `docs/design/WORKFLOW_GAPS_2026-12-02.md` `be83fd4949b9` |
| `docs/design/workflows_as_effect_programs.md` | Workflows as Effect programs: the pilot on competitor review | yes | yes | 2026-12-07, same date in each copy | Naive `docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md` `677b83d98cda` |
| `docs/design/workspace_knowledge_repositories.md` | The workspace as GitHub for a business's knowledge work | yes | yes | 2026-11-30, same date in each copy | Naive `docs/design/WORKSPACE_KNOWLEDGE_REPOSITORIES_2026-11-30.md` `f97af2149163` |
| `docs/design/worktrees_branches_research.md` | Worktrees and branches for Naive's agents: research and recommendation | yes | yes | 2026-11-01, same date in each copy | Naive `docs/design/WORKTREES_BRANCHES_RESEARCH_2026-11-01.md` `46317b1eee89` |
| `docs/research/actions_usage.md` | GitHub Actions usage: tchjhnsn/everything-ecosystem (measured November 1, 2026) | yes | yes | 2026-11-01, same date in each copy | Mentura3 `docs/mentura/research/ACTIONS_USAGE_2026-11-01.md` `cf69eb113533` |
| `docs/research/agent_memory_domain_name.md` | Shared memory layers: what the domain is called | yes | yes | 2026-11-24, same date in each copy | Mentura3 `docs/mentura/research/AGENT_MEMORY_DOMAIN_NAME_2026-11-24.md` `4321fcc04c91` |
| `docs/research/dataset-spec/complexity.md` | Forecasting modelling complexity before work begins | no | yes | no date | Dogfood `docs/research/dataset-spec/complexity.md` `240dddc5d091` |
| `docs/research/dataset-spec/composition.md` | Composition, sampling, failure and success definitions | no | yes | no date | Dogfood `docs/research/dataset-spec/composition.md` `8344b99b26af` |
| `docs/research/dataset-spec/datasets.md` | Existing business datasets: what to learn from and draw on | no | yes | no date | Dogfood `docs/research/dataset-spec/datasets.md` `2a0f6db2486f` |
| `docs/research/dataset-spec/paper.md` | Paper review: arXiv 2401.15299v3 (SupplyGraph) | no | yes | no date | Dogfood `docs/research/dataset-spec/paper.md` `6faab7d8bcaa` |
| `docs/research/dataset-spec/quality.md` | Data quality and completeness standards for the Naive business dataset | no | yes | no date | Dogfood `docs/research/dataset-spec/quality.md` `df0c526f3948` |
| `docs/research/dataset-spec/queries.md` | Query modelling for the Naive business dataset | yes | yes | 2026-12-02, same date in each copy | Dogfood `docs/research/dataset-spec/queries.md` `7ec42439c04a` |
| `docs/research/dataset-spec/reg-cf-cohort-rates.md` | Reg CF 2017 to 2019 cohort: what the SEC data says about outcomes | no | yes | no date | Dogfood `docs/research/dataset-spec/reg-cf-cohort-rates.md` `332e91b43260` |
| `docs/research/dataset-spec/registry-check-sample-200.md` | State registry check of 200 silent crowdfunded businesses | yes | yes | 2026-12-02, same date in each copy | Dogfood `docs/research/dataset-spec/registry-check-sample-200.md` `168719ac7039` |
| `docs/research/dataset-spec/scaling.md` | Scaling: forecasting what the dataset unlocks as it grows | no | yes | no date | Dogfood `docs/research/dataset-spec/scaling.md` `f4040ab3211f` |
| `docs/research/langsmith_export_trial.md` | LangSmith export trial (2026-11-26) | yes | yes | 2026-11-26, same date in each copy | Mentura3 `docs/mentura/research/LANGSMITH_EXPORT_TRIAL_2026-11-26.md` `582c43a1146b` |
| `docs/research/puzzle_model_hosting.md` | Puzzle chat: where the question-writing model should run | yes | yes | 2026-11-02, same date in each copy | Mentura3 `docs/mentura/research/PUZZLE_MODEL_HOSTING_2026-11-02.md` `266d53061f1e` |
| `docs/reviews/agent_definitions_review.md` | Review: Naive's agent definitions, skills and workflows | yes | yes | 2026-11-26, same date in each copy | Naive `docs/reviews/AGENT_DEFINITIONS_REVIEW_2026-11-26.md` `553bb13721af` |
| `docs/reviews/debt_ledger.md` | Naive debt ledger, main a7bc237b, 2026-12-08 | yes | yes | 2026-12-08, same date in each copy | Naive `docs/reviews/DEBT_LEDGER_2026-12-08.md` `4d851bd6524f` |
| `docs/reviews/plugin_effect_audit.md` | Plugin setup PRs: Effect and graph audit | yes | yes | 2026-12-07, same date in each copy | Naive `docs/reviews/PLUGIN_EFFECT_AUDIT_2026-12-07.md` `662aed5676b9` |
| `docs/reviews/runtime_view_audit.md` | Runtime view audit of Naive, 2026-12-06 | yes | yes | 2026-12-06, same date in each copy | Naive `docs/reviews/RUNTIME_VIEW_AUDIT_2026-12-06.md` `3e2291fb2647` |
| `docs/reviews/stateful_graph_audit.md` | Stateful graph audit of Naive | yes | yes | 2026-12-06, same date in each copy | Naive `docs/reviews/STATEFUL_GRAPH_AUDIT_2026-12-06.md` `dc2ec4daae95` |

## Preserved artifact dumps

| folder | artifacts | repos | identical topics |
| --- | --- | --- | --- |
| `docs/design/preserved/claude-2026-11-03/artifacts` | 26 | Mentura, Mentura3 | 26 of 26 |

## Conflicts

### EE-023 text differs

The decision text is not the same in Naive, Mentura and Mentura3.

> Start with the end. A venture's purpose layer holds purpose/telos.json (telos.schema.json): the end it exists to reach, its end state and horizon, measures with one primary, the owners' intended outcome (hold, acquisition, IPO and so on) and, per Succession Matrix phase, exit criteria that each serve a measure. schema/check-telos.mjs requires every criterion to trace to a measure, governance/exit.json to prefer the telos path and not rule it out, and warns when a venture past Discovery with more than a hobby ambition has none. Other layers read rather than ask: operations/skills/methodology-selection/derive-answers.mjs derives MAD's governance-tier answers (who decides, funding, agent autonomy, success measure) from the telos, ownership, board, form and decision rights, naming each source, and lists what it cannot derive. The payout script is renamed payouts.mjs and the noun liquidation ...
>
> Source: `Mentura docs/decisions/decisions.json`.

> Start with the end. A venture's purpose layer holds purpose/telos.json (telos.schema.json): the end it exists to reach, its end state and horizon, measures with one primary, the owners' intended outcome (hold, acquisition, IPO and so on) and, per Succession Matrix phase, exit criteria that each serve a measure. schema/check-telos.mjs requires every criterion to trace to a measure, governance/exit.json to prefer the telos path and not rule it out, and warns when a venture past Discovery with more than a hobby ambition has none. Other layers read rather than ask: operations/skills/methodology-selection/derive-answers.mjs derives MAD's governance-tier answers (who decides, funding, agent autonomy, success measure) from the telos, ownership, board, form and decision rights, naming each source, and lists what it cannot derive. The payout script is renamed payouts.ts and the noun liquidation w...
>
> Source: `Naive docs/decisions/EE-023.json`.

### EE-264 text differs

EE-264 is a different decision in Naive and Mentura3. The texts do not share an opening.

> Mentura answers Naive's judge seam in hosted runs with its own TypeSafe client, registered as Naive's judge host hook (Naive EE-252, item 11 of Naive's docs/design/JEV_IN_NAIVE_2026-11-28.md). packages/platform/integrations/typesafe-judge.ts takes Naive's judge request, sends it to TypeSafe's System One endpoint with the key from TYPESAFE_API_KEY and the model pinned in typesafe-judge.json as a versioned id (jev-1.14.0, never jev-latest; a request naming an alias is sent with the pinned model instead), and answers Naive's response shape with each answer read against its question, a malformed answer dropped and a malformed body refused. Each try has a timeout, and only a 429 or a 5xx is retried, at most three times by default with a doubling backoff. No log line or refusal holds the key or the request's text. The bridge registers it on every console call when the key is set and registers ...
>
> Source: `Mentura3 docs/mentura/decisions/decisions.json`.

> Naive adopts the outside standards behind each convention of Specification-Anchored Development, and never SAD's documents, which keeps EE-036 the way EE-236 did: the crosswalk Torian approved on 2026-11-29 names, for each convention, the standard that already says it, and that standard is the authority Naive cites. The first of them is the scope level (the noun scope level, packages/naive/src/core/scope.ts), three levels whose Naive names are the workspace, the venture and local. The workspace is the tenant of ISO/IEC 22123-1, one builder's whole instance of the system, and its record carries scope global. The venture is a resource in a resource hierarchy, which is why a venture holds ventures as a folder holds projects, and its record carries scope project. Local is a working copy or a session, which no record declares, so scopeOf(dir) reads a folder that declares neither as local. A s...
>
> Source: `Naive docs/decisions/EE-264.json`.

### EE-120 is missing from Naive

A record exists in Mentura and Mentura3 and Naive has no file for it.

> This company's own venture records, instance/, move out of the repository into our tenant store, a Postgres database on Neon (step 9 of EE-118). The platform's Postgres connector (platform/connectors/postgres.ts) keeps a tenant's records in one append-only table: every write is a new row, a database trigger refuses UPDATE and DELETE, and each row's hash chains to the tenant's previous row. platform/connectors/store-import.ts loads a folder through it and verifies it. The connection string is read from MENTURA_DATABASE_URL and never stored. Built: the import into Neon ran (300 rows, chain intact) and instance/ is gone from the repository. platform/connectors/store-export.ts writes a tenant's records back out to a folder, and the ontology scripts and Naive's checkers on the company records read that folder, named by --records or MENTURA_RECORDS.
>
> Source: `Mentura docs/decisions/decisions.json`.

### precog, anticipation and Deluminator

The same capability is named precog, anticipation, and by the internal codename Deluminator. EE-104 is cited for the rename and is not a decision record in any repo read.

> Merged ledger row N-112, a confidential row, records EE-104, anticipation replacing precog with the codename Deluminator.
>
> Source: `Mentura docs/design/preserved/framework/pr-158/PRESERVED.md`.

> { "number": 158, "title": "Decision EE-104: anticipation replaces precog in the ontology", "body": "Adds to `docs/ontology.json`: anticipation (Mentura's anticipatory capability after Rosen 1985, narrowed; people decide, nothing commits the venture), impact forecast (narrower than forecast and anticipation), decision prefetch, forecast, scoped senses capability@function (owned by capabilities) and capability@product (owned by products), and a causal `driver-of` relation seeded with three links t...
>
> Source: `Mentura docs/design/preserved/framework/pr-158/pr-158.json`.

> **Precog vs anticipation (R13, C-096).** EE-104 (#158) replaces precog with anticipation.
>
> Source: `Mentura docs/reviews/2026-11-03-preservation/merged-ledger.md`.

### Product boundary, EE-098 and EE-307

EE-098 names the products. EE-307 says Naive owns a workflow harness and replaces the earlier rule that Naive never builds one. AGENT_STACK records that replacement.

> Restates the names of EE-097 with Torian's corrections. Moses David is the parent company. Mentura is a model, in the position Claude holds at Anthropic; what kind of model it is stays open (the comparison with Jev was not a claim that Mentura is a typed decision model). Mentura has two products besides the model: the Mentura app (one app on web, desktop and mobile, as the Claude app is) and the Mentura console (a venture development platform, as the Claude Console is a developer platform, but for running a venture). The console is the platform, so the platform question of EE-097 is settled. Naive is the framework: where people customise their records, their modules and how their agents act on records; it acts the same whichever agents drive it. Precog is a capability of Mentura, not a product; parts of it are records in Naive and delivery in the app.
>
> Source: `Naive docs/decisions/EE-098.json (in-force)`.

> Two rules replace two earlier ones. First, Naive owns a harness for business workflows: the workflow runner, agent sessions and a reasoning loop, built on Effect and the venture graph's machine and acting under the gate. The labs' harnesses (Claude Code, Codex and the others) stay first-class adapters through MCP and plugins, for open-ended work and for people at their own desk. Naive does not race the labs on general coding or browsing and never builds a frontier model. This replaces the rule in docs/design/AGENT_STACK_2026-12-01.md section 4 that Naive never builds a harness competing with the labs' own. Second, a model is reached through the model port by one of three adapters: a person's or business's own API key, held by a gateway and never written into records; a lab's partner sign-in where one exists (Sign in with ChatGPT, since 2026-09-29); or Naive's own keys, only where Naive chooses to carry the cost. Whether early phases run hosted or local is settled by the cheaper-verified-outcomes bet, not assumed. This replaces the 2026-11-06 rule that users run agents only on their own subscriptions through the labs' harnesses.
>
> Source: `Naive docs/decisions/EE-307.json (in-force)`.

> The rule it replaced said Naive ships an interface to every layer it does not own and never builds a harness that competes with the labs' own.
>
> Source: `Naive docs/design/AGENT_STACK_2026-12-01.md`.

### What is the source of truth

These sentences name a source of truth. The November systems note says the venture.json field competes with the log. EE-300 later says a stored status is a projection and is not the source of truth.

> A node kind declares its states (each mapped to one of five stages: absent, proposed, open, done, gone), its events in four classes (act, observation, timer, reaction), its moves as rows with named pure guards, its field rules, and optionally how it shows in a record; one total `step` interprets every kind and one `replay` folds a node's own events in timeline order, so no status is ever the source of truth and a stored status is a projection the...
>
> Source: `Naive docs/decisions/EE-300.json`.

> A venture's functions are declared once in venture.json, which is their source of truth, and the top-level functions/ folder is generated from that declaration.
>
> Source: `Naive docs/decisions/EE-115.json`.

> foundation/… one file per Naive record type named in elements.json, at the path Naive stores that type (STRATEGY_BUILDING_BLOCKS_2026-12-01.md, "The thirteen records"): mission, vision, values, icp/<id>, problem, value-proposition, market-analysis, business-model, swot, goals/<id>, initiatives/<id>; competitors/<id>.json. elements.json names record types; the exporter keeps the type-to-path table beside it, pinned like elements.json
>
> Source: `Dogfood docs/design/NAIVE_RECORDS_CONTRACT_2026-12-02.md`.

> So the code already keeps phase changes as events, which is half of R-12. It has only one time per event, and the mutable field in `venture.json` competes with the log as the source of truth.
>
> Source: `Mentura docs/design/NAIVE_SYSTEMS_2026-11-01.md`.

## Stale references to everything-ecosystem

| repo | path | line | match |
| --- | --- | --- | --- |
| Naive | `docs/design/ARCHITECTURE_2026-11-28.md` | 400 | `tchjhnsn/everything-ecosystem` |
| Naive | `docs/design/BLACKBOARD_STORAGE_COST_2026-11-02.md` | 11 | `tchjhnsn/everything-ecosystem` |
| Naive | `docs/design/BLACKBOARD_STORAGE_COST_2026-11-02.md` | 230 | `tchjhnsn/everything-ecosystem` |
| Naive | `docs/design/BLACKBOARD_STORAGE_COST_2026-11-02.md` | 231 | `tchjhnsn/everything-ecosystem` |
| Naive | `docs/design/CLAUDE_HANDOFF_ONTOLOGY_PROGRAM.md` | 3 | `tchjhnsn/everything-ecosystem` |
| Naive | `docs/design/COMPETITOR_RESEARCH_OWNER_AND_OBJECTS_2026-11-02.md` | 11 | `tchjhnsn/everything-ecosystem` |
| Naive | `docs/design/DECLARED_RECORDS_LINKS_TRIGGERS_2026-11-02.md` | 12 | `tchjhnsn/everything-ecosystem` |
| Naive | `docs/design/DIRECTIONAL_PAIR_AGENTS_2026-11-02.md` | 376 | `tchjhnsn/everything-ecosystem` |
| Naive | `docs/design/DIRECTIONAL_PAIR_AGENTS_2026-11-02.md` | 377 | `tchjhnsn/everything-ecosystem/pull/154` |
| Naive | `docs/design/FUNCTIONS_TO_AGENTS_2026-11-02.md` | 124 | `tchjhnsn/everything-ecosystem` |
| Naive | `docs/design/GLOSSARY_LOOP_HARNESS_2026-11-02.md` | 18 | `tchjhnsn/everything-ecosystem` |
| Naive | `docs/design/NOUNS_VERBS_VS_PALANTIR_2026-11-02.md` | 7 | `tchjhnsn/everything-ecosystem` |
| Naive | `docs/design/PRECOG_DEFINITION_2026-11-02.md` | 7 | `tchjhnsn/everything-ecosystem` |
| Naive | `docs/design/PRECOG_DEFINITION_2026-11-02.md` | 211 | `tchjhnsn/everything-ecosystem` |
| Naive | `docs/design/PRECOG_DEFINITION_2026-11-02.md` | 212 | `tchjhnsn/everything-ecosystem` |
| Naive | `docs/design/README_DOCS_CONVENTIONS_2026-11-02.md` | 7 | `tchjhnsn/everything-ecosystem` |
| Naive | `docs/design/RESEARCH_PRIORITIES_2026-11-24.md` | 1 | `tchjhnsn/everything-ecosystem` |
| Naive | `docs/design/RESEARCH_PRIORITIES_2026-11-24.md` | 5 | `tchjhnsn/everything-ecosystem` |
| Naive | `docs/design/RESEARCH_PRIORITIES_2026-11-24.md` | 191 | `tchjhnsn/everything-ecosystem` |
| Naive | `docs/design/TERM_GRADE_NAMES_PREMISE_2026-11-02.md` | 7 | `tchjhnsn/everything-ecosystem` |
| Naive | `docs/design/TERM_GRADE_NAMES_PREMISE_2026-11-02.md` | 292 | `tchjhnsn/everything-ecosystem` |
| Naive | `docs/design/TYPESAFE_JEV_VS_LLM_2026-11-02.md` | 193 | `tchjhnsn/everything-ecosystem` |
| Naive | `docs/design/TYPESAFE_JEV_VS_LLM_2026-11-02.md` | 194 | `tchjhnsn/everything-ecosystem` |
| Mentura | `docs/design/CLAUDE_HANDOFF_ONTOLOGY_PROGRAM.md` | 3 | `tchjhnsn/everything-ecosystem` |
| Mentura | `docs/memory/claude/MEMORY.md` | 42 | `tchjhnsn/everything-ecosystem` |
| Mentura | `docs/memory/claude/ee-framework-platform-split.md` | 19 | `tchjhnsn/everything-ecosystem#14` |
| Mentura | `docs/memory/claude/ee-knowledge-connectors.md` | 16 | `tchjhnsn/everything-ecosystem#11` |
| Mentura | `docs/memory/claude/ee-merge-queue.md` | 9 | `tchjhnsn/everything-ecosystem` |
| Mentura | `docs/memory/claude/ee-self-validation.md` | 37 | `tchjhnsn/everything-ecosystem#17` |
| Mentura | `docs/memory/claude/ee-spheres-model.md` | 19 | `tchjhnsn/everything-ecosystem#2` |
| Mentura | `docs/memory/claude/mentura-discovery-workflow.md` | 9 | `tchjhnsn/everything-ecosystem` |
| Mentura | `docs/memory/claude/naive-phases-functions.md` | 30 | `tchjhnsn/everything-ecosystem#125` |
| Mentura | `docs/memory/claude/problem-loop.md` | 10 | `tchjhnsn/everything-ecosystem#139` |
| Mentura | `docs/memory/claude/readmes-docs-as-code.md` | 20 | `tchjhnsn/everything-ecosystem#122` |
| Mentura | `docs/memory/claude/venture-console-plan.md` | 17 | `tchjhnsn/everything-ecosystem#121` |
| Mentura | `docs/research/NEXTJS_REACT_NAIVE_MAPPING_2026-10-28.md` | 38 | `tchjhnsn/everything-ecosystem` |
| Mentura | `docs/reviews/2026-11-02-promised-vs-landed.md` | 1 | `tchjhnsn/everything-ecosystem` |
| Mentura | `docs/reviews/2026-11-02-promised-vs-landed.md` | 7 | `tchjhnsn/everything-ecosystem/commit/9faf5b8af0134d46c8fa36c3270b27afc57dcb2b` |
| Mentura | `docs/reviews/2026-11-02-promised-vs-landed.md` | 13 | `tchjhnsn/everything-ecosystem/pull/148` |
| Mentura | `docs/reviews/2026-11-02-unwired-diagnosis.md` | 13 | `tchjhnsn/everything-ecosystem/pull/135` |
| Mentura | `docs/reviews/2026-11-02-unwired-diagnosis.md` | 21 | `tchjhnsn/everything-ecosystem/pull/152` |
| Mentura | `docs/reviews/2026-11-02-unwired-diagnosis.md` | 84 | `tchjhnsn/everything-ecosystem/pull/164` |
| Mentura | `docs/reviews/ontology-golden/README.md` | 32 | `tchjhnsn/everything-ecosystem/issues/1#issuecomment-1` |
| Mentura3 | `docs/mentura/design/CLAUDE_HANDOFF_ONTOLOGY_PROGRAM.md` | 3 | `tchjhnsn/everything-ecosystem` |
| Mentura3 | `docs/mentura/memory/claude/MEMORY.md` | 42 | `tchjhnsn/everything-ecosystem` |
| Mentura3 | `docs/mentura/memory/claude/ee-framework-platform-split.md` | 19 | `tchjhnsn/everything-ecosystem#14` |
| Mentura3 | `docs/mentura/memory/claude/ee-knowledge-connectors.md` | 16 | `tchjhnsn/everything-ecosystem#11` |
| Mentura3 | `docs/mentura/memory/claude/ee-merge-queue.md` | 9 | `tchjhnsn/everything-ecosystem` |
| Mentura3 | `docs/mentura/memory/claude/ee-self-validation.md` | 37 | `tchjhnsn/everything-ecosystem#17` |
| Mentura3 | `docs/mentura/memory/claude/ee-spheres-model.md` | 19 | `tchjhnsn/everything-ecosystem#2` |
| Mentura3 | `docs/mentura/memory/claude/mentura-discovery-workflow.md` | 9 | `tchjhnsn/everything-ecosystem` |
| Mentura3 | `docs/mentura/memory/claude/naive-phases-functions.md` | 30 | `tchjhnsn/everything-ecosystem#125` |
| Mentura3 | `docs/mentura/memory/claude/problem-loop.md` | 10 | `tchjhnsn/everything-ecosystem#139` |
| Mentura3 | `docs/mentura/memory/claude/readmes-docs-as-code.md` | 20 | `tchjhnsn/everything-ecosystem#122` |
| Mentura3 | `docs/mentura/memory/claude/venture-console-plan.md` | 17 | `tchjhnsn/everything-ecosystem#121` |
| Mentura3 | `docs/mentura/research/ACTIONS_USAGE_2026-11-01.md` | 1 | `tchjhnsn/everything-ecosystem` |
| Mentura3 | `docs/mentura/research/NEXTJS_REACT_NAIVE_MAPPING_2026-10-28.md` | 38 | `tchjhnsn/everything-ecosystem` |
| Mentura3 | `docs/mentura/reviews/2026-11-02-promised-vs-landed.md` | 1 | `tchjhnsn/everything-ecosystem` |
| Mentura3 | `docs/mentura/reviews/2026-11-02-promised-vs-landed.md` | 7 | `tchjhnsn/everything-ecosystem/commit/9faf5b8af0134d46c8fa36c3270b27afc57dcb2b` |
| Mentura3 | `docs/mentura/reviews/2026-11-02-promised-vs-landed.md` | 13 | `tchjhnsn/everything-ecosystem/pull/148` |
| Mentura3 | `docs/mentura/reviews/2026-11-02-unwired-diagnosis.md` | 13 | `tchjhnsn/everything-ecosystem/pull/135` |
| Mentura3 | `docs/mentura/reviews/2026-11-02-unwired-diagnosis.md` | 21 | `tchjhnsn/everything-ecosystem/pull/152` |
| Mentura3 | `docs/mentura/reviews/2026-11-02-unwired-diagnosis.md` | 84 | `tchjhnsn/everything-ecosystem/pull/164` |
| Mentura3 | `docs/mentura/reviews/ontology-golden/README.md` | 32 | `tchjhnsn/everything-ecosystem/issues/1#issuecomment-1` |

## Stale relative links

91 relative links point at a path that is not in that repo. Preserved artifact dumps are not link-checked.
| repo | file | target |
| --- | --- | --- |
| Naive | `docs/design/DEBT_PROGRAM_2026-12-08.md` | `not-built-triage-2026-12-08.json` |
| Naive | `docs/design/README_DOCS_CONVENTIONS_2026-11-02.md` | `../README.md` |
| Naive | `docs/design/README_DOCS_CONVENTIONS_2026-11-02.md` | `../README.md` |
| Naive | `docs/design/STANDING_RULE_LEARNING_2026-11-02.md` | `../../lean/Naive/StandingRules.lean` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./docs/design/VENTURE_IN_A_BOX_2026-12-03.md` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `../README.md` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./check-seams.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./check-route-not-path.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./check-derivation.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./scope.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `../engine/README.md` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./code-over-docs.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./config.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./element-anatomy.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./harness-sandbox.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./runtime-policy.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./unattributed.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./step-judge.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./feed-decisions.questions.json` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./cascade.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./cascade-check.questions.json` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./element-owners.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./element-graph.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./element-state.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `../../lean/Naive/Elements.lean` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./recipes/README.md` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `../../../create-venture/index.mjs` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./lean-canvas.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `../functions/strategy/lean-canvas.json` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./foundation.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./problems.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./feature-report.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./venture-anatomy.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `../functions/strategy/venture-anatomy.json` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./phase-gate.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `../phases/gate-policies.json` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./gate-calibration.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `../phases/gate-calibration.json` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./decisions.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./spec-gates.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `../phases/spec-gates.json` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./staffing.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./element-graph.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `../roles/roles.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./anatomy/README.md` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./anatomy/business.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./openshell-bridge.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./assignments.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./framework.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `../../checks/README.md` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./audiences.json` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./anatomy-parts.json` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./skills/develop-and-manage-it-customer-relationships` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./skills/develop-and-manage-it-business-strategy` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./skills/develop-and-manage-it-resilience-and-risk` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./elements.json` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./anatomy/1.0.json` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./mcp` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `../engine/agents/README.md` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `../engine/harness-sandbox.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `../engine/runtime-policy.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `../engine/anatomy/framework.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./harness/obsidian.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./spec-gates.json` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./check-write-scope.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./admit.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./admit.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `../../engine/kinds/README.md` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `../../engine/kinds/gap.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `../../engine/agents/workers.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./router.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `../platform/graph/admit.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `../engine/agents/workers.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./reads-as-of.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./signals.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `../../engine/signals.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `../../core/effect/node-sqlite.ts` |
| Naive | `docs/reviews/DEBT_LEDGER_2026-12-08.md` | `./ontology.json` |
| Mentura | `docs/design/EVERYTHING_ECOSYSTEM_DOMAIN_DESIGN_PUBLIC.md` | `/research/` |
| Mentura | `docs/design/EVERYTHING_ECOSYSTEM_DOMAIN_DESIGN_PUBLIC.md` | `/questions/` |
| Mentura | `docs/design/EVERYTHING_ECOSYSTEM_DOMAIN_DESIGN_PUBLIC.md` | `/catalog/` |
| Mentura | `docs/design/EVERYTHING_ECOSYSTEM_DOMAIN_DESIGN_PUBLIC.md` | `/artifact-types/` |
| Mentura | `docs/design/STANDING_RULE_LEARNING_2026-11-02.md` | `../../lean/Naive/StandingRules.lean` |
| Mentura | `docs/reviews/ontology-golden/README.md` | `../../../instance/people/p-54697df9/ideas/` |
| Mentura | `docs/reviews/ontology-golden/README.md` | `../../../schema/golden-ruling.schema.json` |
| Mentura | `docs/reviews/ontology-golden/README.md` | `../../../schema/examples/ontology-golden/n-001.scope.json` |
| Mentura3 | `docs/mentura/design/EVERYTHING_ECOSYSTEM_DOMAIN_DESIGN_PUBLIC.md` | `/research/` |
| Mentura3 | `docs/mentura/design/EVERYTHING_ECOSYSTEM_DOMAIN_DESIGN_PUBLIC.md` | `/questions/` |
| Mentura3 | `docs/mentura/design/EVERYTHING_ECOSYSTEM_DOMAIN_DESIGN_PUBLIC.md` | `/catalog/` |
| Mentura3 | `docs/mentura/design/EVERYTHING_ECOSYSTEM_DOMAIN_DESIGN_PUBLIC.md` | `/artifact-types/` |
| Mentura3 | `docs/mentura/design/STANDING_RULE_LEARNING_2026-11-02.md` | `../../lean/Naive/StandingRules.lean` |

<!-- live -->

## Open pull requests

Naive pull requests that are open and whose files include a design document or a decision record.

| PR | title | files |
| --- | --- | --- |
| [#540](https://github.com/tchjhnsn/Naive/pull/540) `9753140974d0` | docs(inventory): list decisions and design docs across four repos | `docs/inventory/DOC_AND_DECISION_INVENTORY_2026-12-10.md` |
| [#528](https://github.com/tchjhnsn/Naive/pull/528) `a23b2eb7304d` | docs(knowledge): design the dynamic knowledge layer | `docs/design/DYNAMIC_KNOWLEDGE_LAYER_2026-12-09.md` |
| [#526](https://github.com/tchjhnsn/Naive/pull/526) `93cb25383dca` | feat(identity): count a person's proof line only when its signature verifies | `docs/decisions/EE-313.json`, `docs/decisions/decisions.json`, `docs/design/LAYERS_AND_KITS_2026-10-27.md`, `docs/design/SIGNED_IDENTITY_2026-12-08.md`, `docs/design/models/identity/NoKeepLast.cfg`, `docs/design/models/identity/NoLock.cfg`, `docs/design/models/identity/NoRootGuard.cfg`, `docs/design/models/identity/SigningKey.cfg`, and 1 more |
| [#523](https://github.com/tchjhnsn/Naive/pull/523) `d9878e51d74a` | feat(kinds): recipe as a node kind, asked by recipes/<pattern> | `docs/design/models/recipe/Chart.cfg`, `docs/design/models/recipe/README.md`, `docs/design/models/recipe/Recipe.cfg`, `docs/design/models/recipe/Recipe.tla`, `docs/design/models/recipe/ShippedGate.cfg`, `docs/design/models/recipe/ShippedMask.cfg`, `docs/design/models/recipe/ShippedRollback.cfg`, `docs/design/models/recipe/chart.mmd`, and 2 more |
| [#492](https://github.com/tchjhnsn/Naive/pull/492) `5cbb582cb4bc` | feat(engine): parallel step groups, child runs and rerun from a step | `docs/design/models/workflow-run/WorkflowWait.cfg`, `docs/design/models/workflow-run/WorkflowWait.tla`, `docs/design/models/workflow-run/WorkflowWaitDurable.cfg`, `docs/design/models/workflow-run/WorkflowWaitNoAnswerFirst.cfg`, `docs/design/models/workflow-run/WorkflowWaitSkip.cfg` |
| [#484](https://github.com/tchjhnsn/Naive/pull/484) `816869bd4b3b` | feat(sandbox): install Claude Code settings, mcp network rules, a lead's portfolio tools | `docs/design/AGENT_STACK_2026-12-01.md` |
| [#482](https://github.com/tchjhnsn/Naive/pull/482) `8984069a5255` | feat(phases): gate items for every phase and a person's own order of the decision queue | `docs/design/LAYERS_AND_KITS_2026-10-27.md` |
| [#481](https://github.com/tchjhnsn/Naive/pull/481) `0433a1b79405` | feat(idea): the idea slot as a node kind, naive idea commands, seeding on resolve | `docs/design/IDEA_GENERATOR_2026-11-30.md` |
| [#476](https://github.com/tchjhnsn/Naive/pull/476) `cf46a85fe831` | feat(records): serve the business's own record through the router in every layout | `docs/design/LAYERS_AND_KITS_2026-10-27.md` |
| [#464](https://github.com/tchjhnsn/Naive/pull/464) `1a429970447e` | feat(records): 87 record types from function catalogs, each with a transitions block | `docs/design/LAYERS_AND_KITS_2026-10-27.md` |
| [#395](https://github.com/tchjhnsn/Naive/pull/395) `9f07703673ad` | docs(design): industrial stack design and multi-PR plan | `docs/design/INDUSTRIAL_STACK_2026-12-06.md`, `docs/design/INDUSTRIAL_STACK_PLAN_2026-12-06.md`, `docs/design/README.md` |

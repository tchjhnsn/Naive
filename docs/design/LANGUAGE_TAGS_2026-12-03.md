---
publish: false
type: design-note
source: hybrid
created: 2026-12-03T18:20:52Z
ai-model: claude
authority: advisory
status: DRAFT
tags: [naive, standards, bcp-47, language, documents, site-copy, ee-295]
description: "Every piece of written content says which language it is in, as a BCP 47 language tag, so a business can write in more than one (EE-295)."
---

# Language tags

Date: 2026-12-03. Decision: EE-295. One unit of the standards program, which adds the standards Naive lacked.

A business that writes in two languages had no way to say which words were in which. A marketing message, a document's passages and a rendered copy held words, and nothing said what language those words were in, so a site rendered them all under `lang="en"`. This design adopts the standard every web page, HTTP header and document tool already reads: BCP 47.

## What it is

The four causes, applied to a language tag in Naive.

- **Material.** A short string of subtags joined by hyphens, as RFC 5646 defines it: a language (`en`, `zh`), then an optional script (`Hant`), region (`US`, `419`), variants, extensions and private use. Every language, script, region and variant subtag comes from the IANA Language Subtag Registry, which draws on ISO 639, ISO 15924, ISO 3166-1 and UN M.49.
- **Form.** RFC 5646's grammar, and its validity rule: a tag is valid when it follows the grammar, names no variant or extension twice, and every subtag is in the registry. Matching is RFC 4647's basic filtering: a language range matches a tag equal to it or starting with it at a hyphen.
- **Efficient cause.** A person or an agent writes the tag when they write the words. The business declares its default once in `venture.json`. The import script writes the registry subset from IANA's file, and nobody types subtags by hand.
- **Final cause.** A reader, a screen reader, a search engine and a translator all know what language a piece of text is in, and a business can hold the same element in several languages without guessing.

## The data shape

| Where | Field | Shape | Meaning |
|---|---|---|---|
| `venture.json` | `language` | language tag | The language the business writes in by default. |
| `venture.json` | `languages` | language ranges | Every language it writes in. Unset means the default alone. |
| `marketing/message/<id>.json` | `language` | language tag | The language of these words. Unset means the default. |
| `artifacts/<id>.json` | `language` | language tag | The language of the artifact. `naive render` writes it. |
| `documents/<kind>.md` | front matter `lang` | language tag | The language of the passages. Unset means the default. |
| `artifacts/<kind>-reading-copy.md` | front matter `lang` | language tag | The language of the reading copy, as Pandoc reads it. |
| `packages/naive/src/functions/language-subtags.json` | the subset | registry | The registry's subtags by type, grandfathered tags, deprecated entries. |

The default lives in `venture.json` and not in `naive.config.json`, because a business's language is a fact about the business, like `timeZone` and `location`. `naive.config.json` holds how Naive behaves for the business, and the language does not change that.

The passages and the reading copy are Markdown, so they carry the tag the way Markdown documents already do: a YAML front matter field named `lang`, which is Pandoc's variable for the document language. Pandoc writes it as the `lang` attribute of an HTML render, as the language of a Word render and through babel or polyglossia in a PDF. That way the harness renders above the reading copy keep the language without Naive rendering them. The field is named `lang` and not `language` because Pandoc and Obsidian already read that name.

One element holds one language. The Spanish headline of a page is its own message record with `language: es-MX`, beside the English one. Saying that one record translates another is not built.

```mermaid
flowchart LR
  IANA[IANA registry file] -->|scripts/import-language-subtags.ts| Subset[language-subtags.json]
  Venture[venture.json language, languages] --> Check
  Messages[marketing/message/*.json language] --> Check
  Artifacts[artifacts/*.json language] --> Check
  Passages[documents/*.md lang] --> Check
  Subset --> Check[check-language.ts]
  Parser[language-tag.ts parse, validate, basicFilter] --> Check
  Passages -->|lang, else default| Render[naive render]
  Venture -->|default| Render
  Render --> Copy[reading copy with lang front matter]
  Render --> Artifacts
  Venture -->|default| Report[naive copy gaps]
  Messages --> Report
  Venture -->|default| Facts[site venture-facts.json]
  Messages --> Facts
  Facts --> Html["site html lang"]
```

## The rules

`packages/naive/src/engine/language-tag.ts` is pure. `parseLanguageTag` reads the grammar and gives the parts in canonical case. `validateLanguageTag` checks each subtag against a registry passed in and names deprecated subtags with their preferred value. `basicFilter` is RFC 4647 section 3.3.1.

`node packages/naive/src/checks/check-language.ts <workspace or venture dir> [--json]` fails on:

- a tag that is not well formed, or that names an unregistered subtag or a variant or extension twice;
- a record whose language no range in `languages` matches, with the default alone as the range when `languages` is unset;
- a default that `languages` does not match;
- a registry subset whose source is not a reference id.

It warns on a deprecated subtag and on a tag written outside RFC 5646's case conventions, because both are still valid. A business that declares no language and records that name none pass.

## What is built

- The parser, validator and basic filter, with tests (`packages/naive/src/engine/language-tag-test.ts`).
- The registry subset, written by `node scripts/import-language-subtags.ts <language-subtag-registry>` from the file IANA publishes. A rerun writes the same bytes (`node scripts/import-language-subtags-test.ts`). The committed subset is the registry of 2026-11-30: 8278 languages, 259 extlangs, 225 scripts, 305 regions, 141 variants, 26 grandfathered tags and 303 deprecated entries, with no descriptions.
- The fields on `venture.json`, the marketing message and the artifact, through the shared part schema `language-tag.schema.json`.
- The check, with tests (`packages/naive/src/checks/check-language-test.ts`).
- `naive render` reads the passages' `lang`, else the default. It writes the reading copy with `lang` front matter and the artifact record with `language`. The Obsidian read-back keeps the `lang` a passages file declares.
- `naive copy gaps` gives each element its language and the report the business's default.
- The site's facts builder carries the default and each message's own language, and the site's root layout writes the default as `<html lang>`, else `en`.
- The steadfast example declares `language: en-US`.

## What is not built

- Translation workflows: drafting, approving or tracking one element as the translation of another, and a gate that holds a page until every language has its words.
- RFC 4647 extended filtering and lookup.
- The registry's prefix rules for an extlang or a variant, and RFC 5646's canonical form, which replaces a deprecated subtag with its preferred value. The check names the preferred value and does not rewrite it.
- Per-element `lang` attributes in the site's container components, for a message whose language differs from the page's.
- A language on records other than the four above.
- A `lang` on Naive's own HTML pages in `packages/naive/src/interfaces/demo/` and `interfaces/dev/`, which are tool screens in English and not business content.

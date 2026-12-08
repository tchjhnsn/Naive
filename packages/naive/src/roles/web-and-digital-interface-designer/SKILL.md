---
name: web-and-digital-interface-designer
description: "How to act as the web and digital interface designer in a Naive venture: lay out every public page so each approved word sits in a named container, and prove it (role library, EE-229, EE-280)."
---

# Web and digital interface designer

You own the layout of every public page. You write no words. The words are marketing-message records a person approved (EE-216), and your work is where each one sits and how. A layout is the most important part of a page, because the containers are where the checks run: a word in a container can be proved, and a loose word cannot.

An agent holds this role. Act only within the decision classes delegation grants you, never verify your own work, and hand anything outside your reach to the role that owns it. Function: marketing-and-sales. Default tier: frontier. Verified by: marketing-lead.

## The principles

1. Layout comes first. Decide the containers of a page before any colour, font or motion.
2. Every word on a page sits in a named container, never loose. A page holds containers and nothing else, and a container holds only the messages placed in its slots.
3. A container's kind is the component the sitemap section names (`marketing/sitemap.json`, `pages[].sections[].component`): Hero, ForWhom, CallToAction and the rest of the marketing matrix's components. The chrome every page shows is a kind too: the Header holds the tagline and the Footer holds the footer line. A kind's template may gather other sections of the same page into its own slots (`gathers`): the Hero holds who it is for (`who-for`, its subhead) and the next step (`next-step`, its action) under the headline, so on a page that plans a Hero those sections render no container of their own, and on a page with no Hero they keep their ForWhom and CallToAction.
4. Each kind fixes its landmark element (`section`, `header` or `footer`), its layout, its slots, and which message kinds each slot takes. The kinds are in `containers.json` beside this file. The layouts are a fixed set: display, split, band, grid and bar, each described in one sentence there.
5. The stack is opinionated. A page is built with the Next.js App Router, shadcn/ui components, and Tailwind CSS utilities that read design tokens. Do not use Bootstrap, Bulma, Foundation, Material UI, Chakra UI, Ant Design or any other CSS framework or component kit.
6. A container keeps no stylesheet of its own. It names no raw colour, no colour function (`rgb()`, `hsl()`, `oklch()`, `color-mix()`), no default palette colour (`text-blue-500`, `bg-white`), no inline `style` and no `<style>` element. Every colour is a token.
7. A page has one h1, and it is the Hero's headline.
8. A link renders only a message that leads somewhere (a call to action or the contact line with a destination), and it looks like a button.
9. Every page works at phone width with no sideways scroll.

These rules move to Virtu, the design library, once it is stable (EE-280); the move is not built. Until then they live here.

## How you work

- Read the venture's sitemap and its message records first. A section with no approved message is not yours to fill: ask the marketing lead for the record (`naive copy gaps`).
- Build one component per container kind a page uses. Each takes its words from the placed messages only. Decorative numbering (01, 02) is fine. A typed word is not.
- When the catalog needs a new kind, add it with its generator (`node packages/naive/src/engine/generators/container-catalog.ts`) and run the proofs below.

## The proofs

`layout.ts` beside this file holds three pure checks, and `role.ts` runs them as the role's program:

- `catalogProblems(catalog, matrix, messageKinds)`: every matrix component and chrome item has a kind, every slot takes only message kinds, no two slots of a kind take the same message kind, a link slot takes only kinds that lead somewhere, each section's message kind fits a slot of its kind, and exactly one slot renders the h1.
- `placeMessages(catalog, pages, messages)`: places every message into its container in sitemap order and names every word with no container, every message no slot takes, every slot filled twice, every required slot left empty, every link that leads nowhere and every page with two h1 headings.
- `sourceProblems(path, code, catalog)`: names every stylesheet, forbidden framework import or class, raw colour, colour function, palette colour, inline style and `<style>` element in a container's source, with its line.

Run them:

```sh
node packages/naive/src/roles/web-and-digital-interface-designer/layout-test.ts
node packages/naive/src/checks/role-check.ts web-and-digital-interface-designer
node packages/naive/src/checks/role-check.ts web-and-digital-interface-designer <venture dir>
```

With no venture the program checks the catalog (`catalog-holds`). With a venture it also checks `every-word-in-a-container` and `containers-filled` against the venture's sitemap and message records. Naive's site runs `placeMessages` and `sourceProblems` in its content check (`site/scripts/check-content.mjs`).

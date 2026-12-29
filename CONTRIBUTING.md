# Contributing

Thanks for helping. This repo is set up for first contributions: most changes are one calculator file or one rule value plus a test, and every pull request gets a review.

## Before you start: claim an issue

1. Pick an open issue labelled **good first issue** or **help wanted**.
2. Comment `/take` on the issue (or "I'd like to take this"). The repo's bot assigns it to you and replies with the next steps.
3. Work on one issue at a time: the bot asks you to finish or give back your current issue before claiming another.
4. Changed your mind? Comment `/unassign` to give the issue back.
5. If you go quiet for 7 days, the issue may be reassigned so someone else can pick it up. A draft pull request with `Closes #<number>` shows you're on it.

Have an idea that isn't listed? Open an issue first with the **New calculator**, **Rule update** or **Bug in a result** template, so nobody does the same work twice.

## Setup

You need Node 20 or newer.

```bash
git clone https://github.com/<your-username>/india-money-calc
cd india-money-calc
npm ci
npm run typecheck   # TypeScript, strict mode
npm test            # all calculator tests (Vitest)
npm run build       # compiles to dist/
```

If you change the contributor bot in `.github/scripts/`, also run `npm run test:bot`.

## Project layout

```
src/
  calc/        one file per calculator (pure functions, no I/O)
  rules/       tax slabs, government rates and limits, each with its official source
  types/       shared types (e.g. the shape of bank rate records)
  format.ts    Indian number and rupee formatting
  index.ts     the public API
tests/         one test file per calculator or topic
```

Calculators never hard-code a statutory number. They import it from `src/rules/`, so a rate change is one edit in one place.

## Adding a calculator

1. Create `src/calc/<name>.ts` (camelCase, e.g. `sovereignGoldBond.ts`). Export plain functions that take an input object and return a result object, with JSDoc on every input field (units: rupees, percent per year, months or years).
2. Import any statutory figure from `src/rules/`. If the figure is new, add it to the right rule file with its source (see below).
3. Guard bad input: negative, `NaN` or `Infinity` should give a safe result (usually zeros), never `NaN` in the output.
4. Export it from `src/index.ts`:
   ```ts
   export * as sovereignGoldBond from "./calc/sovereignGoldBond.js";
   ```
   Imports inside `src/` use relative paths ending in `.js`, as above.
5. Add `tests/<name>.test.ts` with at least one **worked example**: real inputs and the exact result, worked by hand or taken from an official example. Put a comment above it with the working and a link to the official source (the Act, scheme rules, circular or notification). Add edge cases too (zero, very large values, bad input).
6. Add a row to the calculator list in `README.md` and a line to `CHANGELOG.md` under Unreleased.

## Updating a rule

Rates and slabs change: small savings rates every quarter, tax slabs with each Finance Act, DA twice a year.

1. Find the value in `src/rules/` (search for the current number).
2. Change it, and update the source next to it: the document's name and number, its URL on an official site (`*.gov.in`, `rbi.org.in`, `sebi.gov.in`, `pfrda.org.in`, `irdai.gov.in`, `epfindia.gov.in` and similar), the effective date and the date you checked it.
3. **Cite the official circular, notification, gazette or Act.** News articles, blogs, bank marketing pages and AI answers are not sources. If you could not open the official page, say so in the comment and in the pull request.
4. Update or add a test that shows the new value in use, with a worked example.
5. For a new financial year, change `src/rules/tax-year.ts` and check every slab in `src/rules/tax-rules.ts` against the new Finance Act.

## Commit style

Short, present tense, saying what changed, for example:

```
Add Sovereign Gold Bond calculator
Update small savings rates for Q4 FY 2026-27
Fix HRA exemption when rent is below 10% of salary
```

One logical change per pull request. If an AI tool helped write the change, add a trailer to the commit:

```
Assisted-by: AI
```

## Pull requests

- Use the template and link the issue with `Closes #<number>`.
- Keep **one open pull request per contributor**. If you open a second one, the bot closes it automatically; once your first pull request is merged or closed, open a new one with that change (or ask a maintainer to reopen it).
- The `ci` workflow runs `npm run typecheck`, `npm test` and `npm run build` on Node 20 and 22. If this is your first contribution, a maintainer has to approve the run before it starts.

## AI-assisted contributions

Welcome, with two rules:

1. **Disclose it.** Say in the pull request that an AI tool helped (the template has a box for it) and add the `Assisted-by: AI` trailer to the commit.
2. **You are the author.** Read and understand every line before you open the pull request, run the tests yourself, and check every number against the official source. AI tools often invent rates, section numbers and URLs; a pull request with an unchecked figure will be closed.

## Pull request checklist

- [ ] `npm run typecheck` passes
- [ ] `npm test` passes
- [ ] I added or updated tests with a worked example
- [ ] Every new or changed rate, slab or limit cites an official source
- [ ] The README calculator list is updated (new calculators only)
- [ ] If an AI tool helped, I said so here and reviewed every line myself

## Code of conduct

Be kind and assume good faith. See [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).

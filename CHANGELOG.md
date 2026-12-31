# Changelog

## Unreleased

- Harden term insurance inputs against non-finite values and cover age-tier edge cases.

## 0.1.0 (2026-12-29)

- Initial release: the Indian personal finance calculation engine extracted into a standalone library.
- 57 calculator modules in `src/calc/`: loans and EMI, income tax (new and old regime) and salary, investments and deposits, government and post office schemes, retirement and pension, insurance, goals, property and general maths.
- Rule data in `src/rules/` with official sources and check dates: tax year FY 2026-27, small savings rates for October–December 2026, stamp duty, trading charges and more.
- Indian number and rupee formatting helpers.
- Bank-comparison calculators take rate records as input; no bank rate data is bundled.
- Contributor bot (GitHub Actions): claim an issue with `/take`, give it back with `/unassign`, an automatic checklist comment on each pull request after `ci` finishes, one open pull request per contributor, and next-issue suggestions after a merge. The pull request workflows run on `workflow_run` and `push`, and never run pull request code.

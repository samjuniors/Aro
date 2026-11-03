# Onboarding Codex UI and OpenAI SDK cleanup - 2026-11-03

Intervening owner request executed and verified under PROGRAM.md section 18.
Branch: codex/notion-roadmap-continuation @ 0c9d610b9c3c29fbf9da1ccefc26f4a3a8ca88ce on Windows.
All existing uncommitted work across Settings and previous slices is preserved.

## Scope of changes
1. Removed non-standard Sumerian cuneiform character scrambling (`SCRAMBLE_GLYPHS = [...'𒀀𒀁...']`),
   ascii random glitch churn, blinking dither cursor, and pseudo-terminal brackets in `glyph.tsx`.
   Replaced with quiet, clean, calm, and professional labels (`DecodedLabel`, `GlyphText`, `useScramble`)
   and a standard design system CTA button (`HackeryButton` wrapping `@/components/ui/button`).
2. Cleaned `FeaturedProviderRow` in `providers.tsx`:
   Removed `arc-border arc-reverse arc-nous` and `dither` retro graphics; added clean hairline borders
   and subtle hover feedback matching Codex UI (`border-border/80 bg-accent/25 hover:border-primary/40`).
3. Cleaned `DesktopOnboardingOverlay` card chrome in `index.tsx`:
   Replaced raw `border-(--stroke-nous) shadow-nous` with standard `border-border/80 shadow-lg`.
4. Prioritized OpenAI in `API_KEY_OPTIONS` in `index.tsx`:
   OpenAI (`OPENAI_API_KEY`) is now the leading curated key provider, directly supporting OpenAI /
   OpenAI SDK setups alongside self-hosted/local OpenAI-compatible endpoints (`OPENAI_BASE_URL`).
5. Corrected rebranded onboarding header expectation in `skip-gate.test.tsx` (`"Let's get you setup with Aro Agent"`).

## Verification
- Vitest onboarding test suite (from `apps/desktop`):
  `node ../../node_modules/vitest/vitest.mjs run --project ui src/components/onboarding/ src/store/onboarding.test.ts --maxWorkers=2`
  **PASS**: 6 test files, 46 tests passed (exit code 0).
- Vitest doctor / onboarding strip:
  `node ../../node_modules/vitest/vitest.mjs run --project ui src/aro/OnboardingDoctorView.test.tsx`
  **PASS**: 1 test file, 9 tests passed (exit code 0).
- TypeScript full typecheck:
  `npm run typecheck` (tsc . + electron + e2e + config)
  **PASS**: zero type errors (exit code 0).
- Scoped ESLint:
  `npx eslint src/components/onboarding/`
  **PASS**: zero errors, zero warnings (exit code 0).


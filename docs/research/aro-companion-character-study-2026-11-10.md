# Aro Companion character research and implementation decision

**2026-11-10 — Source-informed implementation; draft, not Windows QA-approved.**
**Parent track:** [Aro Settings S0–S6 #26](https://github.com/samjuniors/Aro/issues/26), stacked after [Settings UI PR #35](https://github.com/samjuniors/Aro/pull/35).
**Aro identity:** Aro remains the product/agent; Hermes is an integration/backend source, not the brand. The approved silver ribbon logo is **not** replaced by this optional Companion skin.

## Research, suitability and rights

| Reference | Verified license/implementation boundary | Decision |
| --- | --- | --- |
| [Coucou](https://github.com/Louis-CFM/coucou) | [LICENSE-ASSETS.md](https://github.com/Louis-CFM/coucou/blob/main/LICENSE-ASSETS.md) reserves the Coucou/Mochi names, the Mochi character, expressions, animations, icons, sounds and design/media assets. The non-asset code is MIT. Desktop/top-edge agent monitoring, permissions and push-to-talk are useful UX references; implementation is largely Swift and has platform-specific features. | **Interaction patterns only.** Do not copy Mochi's silhouette, eyes, sounds or source assets. |
| [Mochi Avatar](https://github.com/xiaolai/mochi) | [LICENSE.md](https://github.com/xiaolai/mochi/blob/main/LICENSE.md) and [BRAND.md](https://github.com/xiaolai/mochi/blob/main/BRAND.md) split the MIT animation/geometry engine from the reserved Mochi character identity/parameterized appearance. Procedural state/emotion and reduced-motion are relevant. | Study the technique, not the named character. No dependency installed or character copied. |
| [Cuicui](https://github.com/damien-schneider/cuicui) | MIT React/TypeScript animated components. Aro already has a consistent UI design system and small motion needs. | Prefer existing controls plus CSS animation; **don't import** a separate motion component framework for a single mascot. |
| [OpenPets](https://github.com/OpenPetsHQ/openpets) | Pet-packs use a manifest and spritesheet format, with asset/license provenance. Aro already has Petdex sprite rendering and runtime state mapping. | Preserve Petdex; audit individual pet artwork permissions before distributing. No third-party pet art is bundled in this change. |
| [pet-mochi](https://github.com/cskwork/pet-mochi) | Sprite-based Tauri/Svelte desktop pet with local-first behavior, overlay and opt-in AI. | Research only; replacing Aro's Electron/React runtime would add unnecessary complexity. |

## Implemented decision: Aro Wisp + optional Petdex

**Aro Wisp** is an original asymmetric folded silver leaf/wing with a distinct diagonal inner fold and subtle face. It is not the Coucou squircle, the Mochi ovoid, or a fork of either character. It is a presentation skin, **not** the Aro application logo.

- Default **Automatic**: display the selected Petdex pet when enabled and loaded; otherwise display Aro Wisp. Existing Petdex users retain their installed character.
- Explicit **Aro Wisp**, **Classic orb** and **My Petdex pet** choices. The Petdex choice falls back to Wisp when the spritesheet isn't available; no empty avatar.
- Original local SVG/CSS with no dependency or copied assets. No timers, canvas driver or third-party character library. Only real voice/agent status drives motion: idle, listening, thinking, speaking, completed, error.
- Reduced motion disables looping and one-shot animation. Text status and existing microphone visibility remain independent of color/animation.
- Appearance is device-local in `aro.companion.appearance`; it does not change the voice provider, audio capture, agent, pet installation or approval policy.
- User selection syncs across multiple windows through `storage`. Voice and pet gallery remain separate internal modules but one visible Companion.
- Existing `conductor.voice.orb`, `hermes.desktop.voice.orb.visible`, Petdex profile storage, overlay IPC and agent state signals are **unchanged**.

## Source files

- `apps/desktop/src/components/pet/aro-wisp.tsx` and `aro-wisp.css` — original Wisp SVG/CSS.
- `apps/desktop/src/store/companion-appearance.ts` — persisted explicit appearance preference and pet fallback.
- `apps/desktop/src/app/chat/voice-agent-orb.tsx` — single presenter selects original Wisp / Petdex / classic Orb.
- `apps/desktop/src/app/settings/companion-presentation-settings.tsx` — four choices in the existing Companion page, voice controls still independently linked.
- Regression tests in the corresponding test files.

## Remaining validation and risks

**NOT RUN / NOT CLAIMED:** `typecheck`, lint, relevant Vitest, Electron/Windows rendering, real microphone, Petdex spritesheet, click-through/drag focus, screen reader, 100/125/150% scaling, GPU performance, accessibility, bundling, installer/release. CI runner was unavailable in prior Settings runs.

Before merge:
1. Real test runs; inspect original character at both 46px minimized and 118px hero. Evaluate eye legibility/light-dark and reduced-motion.
2. Verify old Petdex auto selection, Petdex removal fallback, profile switching, no two floating presenters, and no microphone capture from changing appearance.
3. Ensure original SVG shape receives product design/founder review and does not visually impersonate the approved Aro ribbon logo.
4. Record optional renderer chunk size only after a pinned production build. No claimed size reduction.
5. Review any future third-party pets individually for license, animation formats and export/distribution rights.

**Branch is a draft review slice, not a merged or released artifact.**

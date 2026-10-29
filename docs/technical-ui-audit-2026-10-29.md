# Technical UI audit — 2026-10-29

## Implementation integrity verdict: PASS

The active site expresses a coherent, product-specific system: real films, the WAWE badge, a deliberately dark surface, Archivo Narrow headings, shared semantic tokens, and a separate accepted ASCII renderer. No systemic visual drift was verified. This is **not a release approval or a WCAG conformance statement**.

The detector returned 21 raw notices across `src/`. These are not 21 confirmed UI issues: most concern retained, unmounted implementations or explicitly documented exceptions. Plex in the accepted intro, registered legacy Pilcrow, black native-film backing, and the Project media's 14px radius are intentional. The template-only black-body notice does not describe the rendered `.site-shell`. Do not recolour the intro or remove these exceptions just to silence the detector.

## Executive summary

**Health: 16/20 — Good; address accessibility and text-resize weaknesses.**

| Dimension | Score | Key finding |
|---|---:|---|
| Accessibility | 2/4 | Opaque intro hides keyboard focus; enabled input boundaries are below 3:1. |
| Performance | 3/4 | Shared navigation downloads an oversized mask; catalogue changes refetch stable content. |
| Theming | 4/4 | Active shared UI consistently uses intentional dark-surface/type tokens. |
| Responsive design | 3/4 | Standard mobile layouts fit; 200% text stress overflows narrow screens. |
| Implementation integrity | 4/4 | Coherent system; detector notices are predominantly intentional/legacy exceptions. |
| **Total** | **16/20** | **Good** |

**Confirmed findings: 7 — P0: 0, P1: 2, P2: 5, P3: 0.** Caption content and local contact configuration are separate limitations, not additional confirmed production failures.

Priorities:
1. Prevent keyboard/pointer interaction with visually obscured controls during the intro.
2. Raise enabled contact-field boundary contrast.
3. Fix narrow-screen text enlargement and the small company-link hit area.
4. Reduce repeated catalogue requests and oversized shared navigation artwork.
5. Complete media-level caption plumbing before publishing captioned secondary films.

## Scope and evidence

- Commit audited: `5c26479`.
- Local SvelteKit dev server, `http://127.0.0.1:4198`, reading the configured CMS catalogue. No production-site audit or CMS writes.
- Routes: `/`, expanded All Projects, open navigation, `/contact`, `/project/culture-circle`.
- Chromium automation, desktop 1512×900 and mobile 390×844; additional 320px viewport with 200% root text sizing.
- Pointer clicks and keyboard input were exercised. Viewport emulation is **not** physical-device or synthesized-touch gesture evidence. Safari/iOS, Android hardware, screen-reader speech, and real-device frame pacing remain untested.
- Eight axe-core 4.12.1 audits: home/contact/detail at desktop and mobile, expanded mobile archive, and open mobile navigation. **Zero automatic violations**. Video-caption checks require manual review. A few image/background contrast checks were inconclusive, not failures; the inspected card text is on the solid dark shell rather than over its thumbnail.
- The current commit already passed 78 unit tests, type checking with zero errors, the production build, intro/fallback browser checks, and navigation/filter/history browser checks. These checks were run during the immediately preceding implementation, not repeated as a new benchmark here. Thirteen existing warnings remain in the retained `Intro.svelte` implementation.
- Runtime request timing below is a **local development observation**, not a production Core Web Vitals or mobile-network measurement. Build asset sizes come from the production build output.
- No UI source was changed, no contact message was submitted, and no credentials were inspected.

## P1 — Major

### [P1] A1. Keyboard focus can be entirely obscured by the ASCII overlay

- **Location:** `src/lib/home/AsciiIntro.svelte:21–23,30–43`; `src/lib/home/intro-runtime.ts:28–33,55–60`.
- **Category:** Accessibility.
- **Evidence:** On the local homepage, while `.intro.active` had computed opacity `1`, two actual Tab presses focused `.film-toggle`; `:focus-visible` was true. The opaque, viewport-fixed intro sits above that control. The overlay passes pointer events through and does not make the underlying page inert. Escape works, but focus can move behind it first.
- **Impact:** Keyboard users cannot see which control has focus. Touch/pointer users can also activate controls whose appearance is obscured. The normal intro is about 2.3 seconds; loading can extend the exposure up to the existing fail-open deadline.
- **Standard:** WCAG 2.2, 2.4.11 Focus Not Obscured (Minimum).
- **Recommendation:** Preserve the requested short wave, but dismiss it when keyboard navigation or an intentional pointer interaction begins, before underlying activation. Alternatively, isolate underlying interactions and provide an accessible exit. Do not automatically reintroduce the previously rejected visible Skip button without agreement.
- **Suggested command:** `$impeccable harden`.

### [P1] A2. Enabled contact-field boundaries are below 3:1 contrast

- **Location:** `src/app.css:57`; `src/routes/contact/+page.svelte:91`.
- **Category:** Accessibility / non-text contrast.
- **Evidence:** `--color-border-control` is paper at 35% over midnight. Compositing `#f0e3d1` over `#040e19` gives approximately RGB(86.6,88.55,89.4), or **2.74:1** against the surface. Contact inputs are transparent and depend on this border for their visible shape. Their enabled CSS has no alternate fill or stronger boundary.
- **Impact:** Low-vision users have difficulty locating the input area before focus.
- **Standard:** WCAG 1.4.11 Non-text Contrast, for identifying enabled input components.
- **Important qualification:** The form was intentionally disabled by missing local provider configuration. Inactive controls are exempt; this finding concerns the enabled form's source-defined style, not a claimed contrast violation by those disabled local controls.
- **Recommendation:** Increase the control-border token to a verified ≥3:1 composite; 40% paper is approximately 3.23:1. Recheck enabled, invalid, focused, and disabled states separately.
- **Suggested command:** `$impeccable harden`.

## P2 — Minor

### [P2] R1. Narrow-screen text enlargement creates horizontal overflow

- **Location:** `src/lib/projects/ProjectBrowser.svelte:182–203` (`.count`, `.toggle`, `.toggle-row`); `src/lib/components/ContactCta.svelte:13`.
- **Category:** Responsive design.
- **Evidence:** At 320px with root text at 200%, the homepage's document width became **398px**. “View all 24 projects” measured **357.7px** wide inside a 240px content container, extending to x≈398. The count's no-wrap treatment also overflowed. The CTA extended to x≈327 on home/detail. At ordinary text sizing, the checked mobile routes had no horizontal overflow.
- **Impact:** Enlarged-text users must pan horizontally to read or operate controls.
- **Standard:** Text-resizing/reflow robustness related to WCAG 1.4.4 and 1.4.10. This combined narrow-viewport plus enlarged-text stress is not, by itself, a formal WCAG failure determination.
- **Recommendation:** Allow toggle/count wrapping, constrain the toggle row to its container, and allow the CTA's label/icon composition to shrink or wrap without clipping.
- **Suggested command:** `$impeccable adapt`.

### [P2] R2. Current-company navigation has a short touch target

- **Location:** `src/lib/components/Nav.svelte:61–62,77–80`.
- **Category:** Responsive design / touch ergonomics.
- **Evidence:** The linked company slot on the mobile homepage measured approximately **188×20px**. Menu and footer links, video tools, filters, and form inputs meet the project's 44px target-height convention.
- **Impact:** The company/project link is less forgiving to tap than adjacent navigation controls.
- **Standard:** Project 44px touch-target convention. Do not infer a WCAG 2.5.8 failure: spacing exceptions may apply, and its minimum is not universally 44px.
- **Recommendation:** Give the company anchor a ≥44px hit area without enlarging or distorting the logo artwork.
- **Suggested command:** `$impeccable adapt`.

### [P2] PERF1. Shared navigation imports a disproportionately large mask asset

- **Location:** `src/lib/components/Nav.svelte:6`; `src/lib/landing/assets/badge-mask.png`.
- **Category:** Performance.
- **Evidence:** The production build emits the mask at **417.65kB**, and the source is **1973×1973px**. Navigation displays it at roughly 48–80 CSS pixels. This shared navigation appears on home, contact, and Project pages; the original large mask also supports the accepted intro.
- **Impact:** Even routes without the animation needlessly pay for high-resolution artwork to display a small badge, particularly on a cold mobile visit.
- **Recommendation:** Derive a lossless, appropriately sized navigation-only mask, preserving exact shape/alpha. Keep the original accepted intro asset where its resolution is needed; do not substitute a visually different logo.
- **Suggested command:** `$impeccable optimize`.

### [P2] PERF2. Catalogue selections refetch stable CMS data

- **Location:** `src/lib/projects/ProjectBrowser.svelte:63–72`; `src/routes/+page.server.ts:5–16`; `src/lib/server/payload.ts:20–25,55–57,73–75,85–92,114–116`; `src/lib/server/cms-fetch.ts:3–8`.
- **Category:** Performance.
- **Evidence:** A catalogue change uses `goto`, and the query-dependent page loader calls the catalogue, tags, clients, domains, and Showreel readers together. These readers use server-global `fetch`, with no application-level content cache in this path. Opening the archive produced a local `__data.json` request taking **674ms**. The timeout budget for an upstream read is 8 seconds.
- **Impact:** Already-loaded local filtering/sorting depends again on CMS availability and keeps controls pending during redundant content fetches.
- **Recommendation:** Reuse/cache stable catalogue content independently from query parsing, while retaining the corrected URL, SSR and Back behavior. Do not simply revert to the earlier shallow-history approach that lost restored query URLs.
- **Suggested command:** `$impeccable optimize`.

### [P2] A3. Secondary Project films have no caption handoff path

- **Location:** `src/lib/projects/detail.ts:37–45`; `src/lib/components/ProjectMedia.svelte:17–19`.
- **Category:** Accessibility / implementation capability.
- **Evidence:** The primary film receives `projectCaptionTracks(project.slug)`. The additional-media and part-media mapping constructs `DetailMedia` items without captions, although `ProjectMedia` only emits tracks supplied by `item.captions`.
- **Impact:** Adding approved caption files to the current Project-level manifest cannot make a secondary film expose its captions. This is a verified integration gap, not a claim about the audio of every currently published secondary film.
- **Standard:** Supports WCAG 1.2.2 when a particular prerecorded film requires captions.
- **Recommendation:** Associate approved tracks with individual media assets and pass them into both secondary-media collections; retain URL/language validation and native track controls.
- **Suggested command:** `$impeccable harden`.

## Separate content/configuration checks

These are not included in the seven confirmed implementation findings:

- **Captions:** `src/lib/media/captions.ts:10–13` contains empty approved manifests. Axe requested manual caption review for the Showreel and Culture Circle. Audio content was not transcribed or assessed, so caption applicability and any content-level WCAG violation remain unverified. Review meaningful speech/sound, supply approved WebVTT where required, and never fabricate a transcript.
- **Contact availability:** The local contact page correctly reports unavailable configuration and disables submission. A configured provider-success path, spam challenge, delivery, and production availability were not tested. This is not evidence that production contact is broken. Real QA mail still needs separate authorization.
- **Media cost:** The local homepage auto-playing Showreel eventually transferred about 14.7MB in one observed video resource. No network throttling or data-saver behavior was tested; this is context for performance budgeting, not an additional confirmed defect.
- **Physical devices:** Real Safari/iPhone, Android touch behavior, screen-reader announcements and device animation performance remain release checks.

## Patterns and positive findings

### Patterns

- Shared component geometry is robust at default text size but not consistently constrained for enlarged text.
- The intro's visual layer and the page's interaction layer are not coordinated.
- Stable content loading and catalogue query state are coupled even though filtering already happens locally.
- Media caption support is present at the rendering boundary but incomplete at the content/handoff boundary.

### Preserve

- Viewport-bounded, upward-opening menu; native links/buttons; inert closed menu; Escape focus return.
- Immediate filter/sort choices, validated Company IDs, intersected relationships, clear/collapse resets and working Back/SSR regression coverage.
- Explicit contact labels, autocomplete, native validation, linked inline errors, live feedback, focus routing, and failed-submission preservation.
- Shared strong foreground contrast, named typography, visible focus styling, intentional dark `color-scheme`, and branded selection/caret styles.
- Native Project media controls, reserved aspect ratios, lazy secondary images, bounded preload and honest failure fallbacks.
- Reduced-motion handling, offscreen/background playback suspension, one native Showreel player, and bounded intro cleanup/failure paths.
- Lean production JavaScript: the largest emitted client chunk in the inspected build was about 52kB raw / 20kB gzip. Retained source modules are not automatically evidence of shipping dependency bloat.

## Recommended actions

1. **[P1] `$impeccable harden`** — Coordinate intro focus/pointer behavior and correct enabled input boundary contrast; then complete per-media caption plumbing.
2. **[P2] `$impeccable adapt`** — Repair enlarged-text control wrapping and the company-link hit area.
3. **[P2] `$impeccable optimize`** — Split the small navigation mask from intro artwork and avoid refetching unchanged catalogue content on every choice.
4. **[Final] `$impeccable polish`** — One bounded cross-device confirmation after the targeted fixes.

You can ask me to run these one at a time, all at once, or in any order you prefer. Re-run `$impeccable audit` after fixes to compare the score.

## Evidence artifacts

Temporary local artifacts (not committed and not guaranteed to persist):

- `/tmp/wawe-audit-detector.json` — raw detector output.
- `/tmp/wawe-audit-{home,contact,project}-{desktop,mobile}.json` — six axe reports.
- `/tmp/wawe-audit-archive-mobile.json`, `/tmp/wawe-audit-menu-mobile.json` — archive/menu axe reports.
- `/tmp/wawe-audit-{home,contact,project}-{desktop,mobile}.png`, `/tmp/wawe-audit-archive-mobile.png` — screenshots.
- `/tmp/wawe-audit-text-resize.png` — narrow-screen text enlargement capture.

Only this report is intended to be committed. No fixes, push or deployment are part of this audit.

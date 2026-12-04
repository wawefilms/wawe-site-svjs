# Plan: homepage opening and contact form

## 1. Make the homepage opening one-way

**Evidence.** The supplied recording shows the Showreel around 3.5s, the ASCII overlay around 5s, and the Showreel again around 7.5s (recording timestamps). A browser probe installed before navigation reproduced `film → intro → film` on `wawefilms.com`: on one load the film/poster was eligible to paint at 928ms, the overlay appeared at 1678ms with the video already playing, and the film returned at 4428ms. Two reloads also failed the ordering assertion. The existing intro browser checks pass because they start observing after `.intro` mounts.

**Cause.** `src/lib/home/ShowreelHero.svelte` delivers the native Showreel in server HTML, but creates `AsciiIntro` only after hydration. `src/lib/home/AsciiIntro.svelte` starts hidden, then imports `intro-runtime.ts`. The runtime calls `onopening` only after field setup, including badge and font loading. The video need not stall for the late overlay to appear.

**Implementation.**

1. Install a frame-order regression in `scripts/test-intro-browser.mjs` before changing the components. Start sampling before navigation; fail on either a visible poster/film or landing controls followed by the intro. Observe the first painted wave and final reveal as well as DOM state. Delay the intro module/font deliberately in a built preview to cover slow startup deterministically.
2. Use a homepage-only, pre-paint gate (small bootstrap in `src/app.html`, coordinated with early CSS and the home components). For an eligible top-of-page load, reserve the fixed dark opening surface from first paint; let the existing ASCII canvas take it over without a transparency gap. Keep the single SSR player in place and preserve the accepted wave, first lap and reveal geometry. Do not gate direct section links, restored history positions or reduced-motion loads. Without JavaScript or if the bootstrap is blocked, the native page stays visible and the intro must not start later.
3. Give startup a short, separate deadline (start with ~1.5s from the gate being armed; validate on a cold mobile load). If the first wave frame cannot take over by then, reveal the page and skip the intro for that visit. Make that decision terminal: late imports, fonts, source changes and callbacks must not re-cover the page. Preserve Escape, focus handoff, offscreen/hidden-tab cancellation and media-error fallback. Keep the existing runtime deadline as a separate upper bound once the wave is underway. Do not hide page content behind a cover indefinitely or leave controls hidden by the cover in the tab order.

**Acceptance.** Cold and warm desktop/mobile runs show either `opening → wave → Showreel` or the Showreel directly, never the Showreel followed by the wave. Check deliberately slow/missing intro assets, reduced motion before navigation, JavaScript disabled, Escape, media failure, deep links and browser Back. Confirm one player, working controls, and a visually aligned reveal. Repeat on iPhone Safari and Android before release.

## 2. Put direct contact links below the form

In `src/routes/contact/+page.svelte`, add `sahal@wawefilms.com · +91 80883 05855` immediately after `</form>`, outside the disabled fieldset and all availability conditions. Use `mailto:sahal@wawefilms.com` and `tel:+918088305855`, the existing typography/focus styles, and allow the two links to wrap cleanly on narrow screens. Point the unavailable message to these links rather than only asking people to retry. Verify copy, link destinations, wrapping and keyboard access with the form enabled and disabled. This change can ship independently of mail setup.

## 3. Restore production form delivery

**Evidence.** The live `/contact` GET renders disabled controls and does not mount Turnstile. `src/routes/contact/+page.server.ts` and `src/lib/contact/service.ts` already use the Resend SDK and the same three Resend variable names as `anushkatidgam/experiments/at-site-svjs`. WAWE deliberately disables the form if any of five required values is empty at runtime. The Anushka project uses `PUBLIC_TURNSTILE_SITE_KEY` and can simulate success when Resend is missing; do not port either convention. The page only tells us a runtime prerequisite is absent, not which one. Wrangler could not find `wawe-site-svjs` in the current Cloudflare account context; the actual Worker serving the domain and its bindings still need confirmation.

1. Find the deployment attached to `wawefilms.com` in the owning Cloudflare account. Compare its **runtime** Variables & Secrets with the following, by presence only. Check the correct environment/version, not just GitHub/Workers build variables. If all are populated and the page still renders disabled, verify the route is served by that version and that SvelteKit receives them through `$env/dynamic/private` before changing the integration.

   | Setting | Production check |
   | --- | --- |
   | `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Matched WAWE widget pair; production hostname allowed; store the secret encrypted. |
   | `TURNSTILE_HOSTNAMES` | Optional in code; set to the hostnames actually serving the form. The action also requires `contact`. |
   | `RESEND_API_KEY` | Encrypted WAWE sending key with permission for the verified WAWE domain. Do not reuse the Anushka key. |
   | `RESEND_EMAIL_SENDER` | A sender on a domain verified in the Resend account that issued the key. |
   | `RESEND_EMAIL_RECEIVER` | Confirm the monitored enquiries inbox; suggest `sahal@wawefilms.com`. |

2. Correct missing or mis-scoped bindings in the confirmed deployment. Keep the existing fail-closed behavior, validated visitor `Reply-To`, and no simulated sends or message logging. Update the stale contact warning in `docs/cloudflare-workers.md` to reflect what the code does today.
3. Verify the form enables and the widget renders with the correct action/hostname. Use mocked providers to exercise validation, rejected tokens, delivery failure and success. A staging or production inbox smoke test is separate and requires approval: send one clearly identified test, verify Resend acceptance and actual inbox receipt, and verify Reply-To. No live email was sent during this investigation.

**Release gates:** `pnpm check`, `pnpm test`, `pnpm build`, and the updated browser checks against a built preview. The targeted contact and intro timing suites passed 12 tests on the current code; that does not prove live email delivery. No application code or deployment settings were changed for this plan.

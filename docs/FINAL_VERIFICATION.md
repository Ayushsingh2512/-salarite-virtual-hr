# Final verification

## Release scope

The release adds a centered sign-in card with original CSS artwork, personalized welcome banners, and separate Employer and Virtual HR dashboard cues. Light, Dark, and System still use the shared theme system. Backend, deployment, and database configuration remain as established in the [implementation plan](IMPLEMENTATION_PLAN.md).

Desktop-only artwork responds to the pointer and keeps the login card in place. Artwork motion pauses under reduced motion and at mobile widths. Dashboard refresh status follows the existing five-second summary query in active tabs. It distinguishes an in-flight request, a successful refresh, stale cached results, repeated connection failures, offline state, and authentication errors.

## Browser verification

The browser checks use separate Employer and Virtual HR contexts and an isolated seeded SQLite database. The design checkpoint verified the 448 px centered sign-in card, account selection, visibility toggle, role greetings, quick actions, theme switching, theme persistence, and pre-hydration styling. Login and both dashboards were checked at 320, 390, 768, 1280, and 1440 px. Sampled login button text measured 4.66:1 in Light and 7.46:1 in Dark. Login input boundaries measured 3.56:1 and 3.13:1.

Controlled responses exercised Syncing, Synced, Stale, Disconnected, offline recovery, access restriction after a 403, and session redirection after a 401. Cached metric values stayed visible during failed refreshes, and unchanged metric nodes stayed mounted during polling. The motion check verified that the login card stayed stationary and decorative movement was suppressed for mobile and reduced motion.

The final route audit passed **96 page, viewport, and theme combinations** and **44 open-dialog checks**. It covered both roles, keyboard dismissal, native date pickers, loading, empty, and error states, and all three simulated interview modes. A candidate-form audit exposed a low-contrast border while opening options loaded. The form now retains its input boundary during loading, and the rerun reported zero sampled contrast failures, unexpected horizontal overflow, or hydration errors.

## Quality checks and workflow regression

| Check | Result |
| --- | --- |
| Pytest | 22 passed |
| Ruff lint and format | Passed. All 31 files already formatted. |
| Mypy | Passed. No issues in 31 source files. |
| ESLint and TypeScript | Passed |
| Next.js production build | Passed with Webpack on Windows |
| Existing ATS and role browser scenarios | Passed with isolated SQLite fixtures |

The Employer created a job opening and assigned a linked task. Virtual HR updated the task and the Employer saw the change through polling. Virtual HR added a candidate, advanced screening and shortlisting, scheduled an interview, completed a simulated session, and submitted feedback. The Employer reviewed that feedback and recorded a final decision. The route audit exercised Voice, Video, and Chat individually. Backend checks covered role enforcement, and browser checks covered signed-out route protection and logout.

## Performance

Phase 1 recorded the deployed baseline at `ec29e8e`. For the local comparison, that exact commit and the optimized Phase 4 checkpoint were rebuilt as production Webpack builds. Both ran in headless Edge 158 with a 1440 × 1000 viewport, light mode, matched seeded data, active tabs, and no artificial throttling. The final comparison used seven navigations per page and build. The production Phase 1 values are included for context because they used the hosted stack.

| Page | Phase 1 hosted FCP | Rebuilt baseline FCP | Final local FCP | Local change | Local page-ready median |
| --- | ---: | ---: | ---: | ---: | ---: |
| Login | 440 ms | 300 ms | 292 ms | −2.7% | 454 → 378 ms |
| Employer | 464 ms | 272 ms | 240 ms | −11.8% | 838 → 942 ms |
| Virtual HR | 448 ms | 236 ms | 264 ms | +11.9% | 672 → 635 ms |

Page ready measures the time until the heading and either the sign-in form or a metric are visible. An initial three-navigation run produced login medians of 304 ms and 384 ms. A follow-up showed substantial run-to-run variation, including 652 ms with default motion and 680 ms with reduced motion on the same candidate build. The artwork was simplified to one delayed moving layer, a single canvas gradient, and a smaller shadow. On the final seven-navigation run, no route exceeded the 20% FCP investigation threshold.

Both builds emitted 42 JavaScript chunks. The aggregate uncompressed size increased from **1,332,220 to 1,344,458 bytes** (+0.9%). Per-file gzip estimates increased from **420,378 to 424,979 bytes** (+1.1%). These are totals for the emitted chunks. The audit used browser timing entries for FCP and did not collect Lighthouse scores or field Core Web Vitals.

## Screenshots

| Surface | Captures |
| --- | --- |
| Sign-in | [Light](screenshots/final/login-light.png) · [Dark](screenshots/final/login-dark.png) |
| Employer dashboard | [Light](screenshots/final/employer-light.png) · [Dark](screenshots/final/employer-dark.png) |
| Virtual HR dashboard | [Light](screenshots/final/hr-light.png) · [Dark](screenshots/final/hr-dark.png) · [390 px](screenshots/final/mobile-hr-dark.png) |
| Recruitment pipeline | [Dark](screenshots/final/pipeline-dark.png) |
| Interview simulations | [Voice](screenshots/final/voice-dark.png) · [Video](screenshots/final/video-dark.png) · [390 px Chat](screenshots/final/chat-mobile-dark.png) |

## Hosted demonstration

Production uses the [Vercel frontend](https://salarite-virtual-hr-six.vercel.app), its same-origin API proxy, and the [Render backend](https://salarite-virtual-hr-api-7zbk.onrender.com/api/v1/health). Use the dedicated public accounts in the [README demo table](../README.md#live-demo). The hosted smoke checks use sign-in, role navigation, theme changes, and sign-out. The full workflow regression uses the isolated database.

Render Free can take time to wake and discard its SQLite file on spin-down, restart, or deploy. The hosted demo uses fictional data and recreates sample records when needed. Polling gives near-real-time updates while tabs are active. Interview controls are simulations. Edge may display its native calendar popup in Light when the app is explicitly Dark. The date field follows the selected theme. Native popup appearance on other browsers and operating systems remains unverified.

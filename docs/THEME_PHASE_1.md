# Theme foundation and baseline

## Before the change

The baseline is commit `ec29e8e` and its [Vercel production deployment](https://salarite-virtual-hr-six.vercel.app). The [GitHub Actions run for that commit](https://github.com/Ayushsingh2512/-salarite-virtual-hr/actions/runs/46867448091) passed the frontend production build with Node.js 24.23.0. A local rebuild from that commit also passed using Turbopack in Linux with the same Node version and Vercel output mode.

- [Login](screenshots/theme-baseline/login.png)
- [Employer dashboard](screenshots/theme-baseline/employer.png)
- [Virtual HR dashboard](screenshots/theme-baseline/virtual-hr.png)

The screenshots and measurements were captured on 2 December 2026 before editing frontend source. Playwright used headless Microsoft Edge with a 1440 × 1000 viewport, light mode, separate authenticated demo sessions, and no artificial network or CPU throttling. The health endpoint was called first to wake the backend.

| Page | DOMContentLoaded (ms) | First Contentful Paint (ms) | Page ready (ms) |
| --- | ---: | ---: | ---: |
| Login | 437 | 440 | 1,333 |
| Employer dashboard | 440 | 464 | 1,555 |
| Virtual HR dashboard | 432 | 448 | 1,481 |

Each value is the median of three navigations. Page ready measures elapsed time until the heading and either the login form or a dashboard metric were visible. Dashboard navigation was measured after sign-in. The first login navigation took 3,092 ms to reach that condition. These are browser timings from one machine. Lighthouse scores and field Core Web Vitals are unavailable for this audit.

## Foundation

The frontend uses Next.js 16.4.6 and Tailwind CSS 4.3.5 with the shadcn/ui New York style, React Server Components, TypeScript, and CSS variables. The root layout retains Geist Sans, metadata, and the existing TanStack Query provider. `next-themes` 0.4.6 applies the selected theme to the root before hydration and stores the preference under `salarite-theme`. System is the default and follows the browser’s color-scheme preference. [next-themes App Router guidance](https://github.com/pacocoursey/next-themes#with-app)

The nine requested colors live in `--theme-*` tokens. The existing shadcn/ui aliases and Tailwind utilities resolve to those tokens. The same keyboard-accessible native selector appears in the login header and workspace navigation. Shared surfaces, text, inputs and focus styling use the palette.

## Browser verification

Frontend lint, type checking, and the production Webpack build passed on Windows with Node.js 24.18.0. The standard production build also passed with Turbopack on Linux with Node.js 24.23.0. Both local builds used the repository’s existing Vercel output mode.

Playwright in Microsoft Edge 158 verified Light, Dark, live System changes, keyboard selection, and persistence through refresh, login and logout. Separate Employer and Virtual HR sessions authenticated against a local backend with an isolated seeded database. Protected routes returned signed-out sessions to login. Both dashboards fit a 320 px viewport. The saved dark palette applied with external hydration scripts blocked. The tested pages reported zero hydration errors.

Computed styles on the tested pages produced these contrast ratios.

| Component | Light | Dark |
| --- | ---: | ---: |
| Primary button text | 4.66:1 | 7.46:1 |
| Login secondary text on card | 5.39:1 | 6.52:1 |
| Login input boundary against card | 3.56:1 | 3.13:1 |
| Login theme selector boundary against canvas | 3.33:1 | 3.59:1 |
| Active navigation text | 6.63:1 | 4.80:1 |

## Phase 2 dark-mode inventory

| Area | Remaining work |
| --- | --- |
| Login and workspace navigation | Review the brand wordmark treatment against both backgrounds and the fixed brand tints on the prototype label, demo icons, workspace badge, profile avatar, and collapsed monogram. Check mobile drawer and collapsed navigation states. |
| Employer dashboard | Review the metric icon tints, assignment status badges, recruitment stage badges, hiring-decision labels, and activity states against each dashboard surface. |
| Virtual HR dashboard | Review the task queue’s status and priority markers, interview-mode and feedback icons, candidate-stage badges, count pills, and empty states. |
| Tasks, job openings, candidates, pipeline, interviews and activity | Verify table variants, responsive rows, filters and pagination, detail views, ATS pipeline lanes and action states, and status/stage colors. Check date and time controls, placeholders, validation and disabled states. |
| Interview rooms | Audit voice and video indicators, participant avatars, pressed media controls, chat bubble colors, and the completed session view. |
| Shared feedback and overlays | Convert the remaining fixed colors on error and refresh notices, toasts, skeletons and dialog overlays. Check the shadcn/ui Button, Badge and Dialog variants for hover, focus, invalid and disabled states. Verify light and dark contrast with representative data in both roles. |

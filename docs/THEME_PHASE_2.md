# Phase 2 dark-mode audit

The route checklist below was created before editing the frontend. The browser audit used Microsoft Edge with separate Employer and Virtual HR contexts and an isolated, seeded SQLite database. Each applicable page was visited in Light and Dark at 1440 px and 390 px. Each interview mode used its own scheduled session.

| Route or state | Employer | Virtual HR | Components to inspect |
| --- | --- | --- | --- |
| `/`, `/login` | Signed-out entry and login | Signed-out entry and login | Wordmark, demo choices, fields, password visibility, validation, theme selector |
| Role overview | `/employer` | `/hr` | Metrics, progress and pipeline counts, work queue, badges, navigation, collapsed sidebar and mobile drawer |
| `/tasks`, `/tasks/[id]` | Assign, edit, cancel and review tasks | Review and update assigned tasks | Filters, table and mobile rows, forms, dates, progress, pagination and confirmations |
| `/job-openings`, `/job-openings/[id]` | Create and manage openings | Review openings | Status, lists, detail view, editor and validation |
| `/candidates`, `/candidates/[id]` | Manage candidate records and make final decisions | Manage candidate records and advance eligible stages | Candidate form, stage controls, history, feedback and confirmation |
| `/pipeline` | Review pipeline | Advance eligible candidates | Stage labels, lane and card surfaces, filter and horizontal scrolling |
| `/interviews` | Review interviews | Schedule, reschedule and cancel | Filters, mode icons, status, dates, native controls and dialogs |
| `/interviews/[id]/call` | Access restriction | Voice, Video, Chat | Start, pressed media controls, chat log, confirmation, feedback, completed and cancelled views |
| `/activity` | Hiring workspace activity | Assigned work activity | History rows, links, timestamps and empty state |
| Not-found fallback | Unavailable interview room and unmatched paths | Unmatched paths | 404 text, canvas, divider and hidden room content |
| Shared and failure states | Both roles | Both roles | Hover, focus, selected, disabled, skeleton, empty, error, refresh warning, toast, dialog overlay, reduced motion |

## Browser and contrast results

Playwright completed 96 page, theme and viewport combinations and 44 open-dialog checks. Both dashboards also passed at 320 px. Edge opened the native calendar at 1440 px and 390 px in both themes. The separate role sessions exercised keyboard focus, Escape dismissal, preference persistence, live System changes, denied Employer room access, and the themed not-found fallback. The run reported zero hydration errors, document-level horizontal overflow, or contrast failures in the sampled app-owned surfaces.

A focused check on the final production build verified the disabled demo choices while sign-in was pending in both themes. It also verified that the signed-in root redirected each role to its workspace and that the wordmark showed the correct treatment for Light, Dark and System.

The table shows the lowest sampled ratios from rendered foreground and background colors.

| Check | Minimum | Light | Dark |
| --- | ---: | ---: | ---: |
| Normal text | 4.5:1 | 4.66:1 | 4.80:1 |
| Large text | 3:1 | 6.63:1 | 4.80:1 |
| Status and stage labels | 4.5:1 | 4.91:1 | 4.80:1 |
| Placeholder text | 4.5:1 | 5.39:1 | 6.52:1 |
| Control boundaries | 3:1 | 3.24:1 | 3.13:1 |
| Visible icons | 3:1 | 4.66:1 | 4.80:1 |
| Keyboard focus indicator | 3:1 | 4.66:1 | 6.51:1 |
| Progress fill against track | 3:1 | 3.70:1 | 5.19:1 |

## Screenshots

| Surface | Captures |
| --- | --- |
| Login and wordmark | [Light](screenshots/theme-phase-2/login-light.png) · [Dark](screenshots/theme-phase-2/login-dark.png) |
| Role overview and sidebar | [Employer](screenshots/theme-phase-2/employer-dark.png) · [Virtual HR](screenshots/theme-phase-2/hr-dark.png) |
| Pipeline and scheduling | [390 px pipeline](screenshots/theme-phase-2/pipeline-mobile-dark.png) · [390 px scheduling](screenshots/theme-phase-2/schedule-mobile-dark.png) · [Scheduling dialog with native calendar open](screenshots/theme-phase-2/date-picker-dark.png) |
| Interview simulations | [Voice](screenshots/theme-phase-2/voice-dark.png) · [Video](screenshots/theme-phase-2/video-dark.png) · [390 px Chat](screenshots/theme-phase-2/chat-mobile-dark.png) |
| Feedback and errors | [Success toast](screenshots/theme-phase-2/toast-dark.png) · [Error notice](screenshots/theme-phase-2/error-dark.png) · [Not-found view](screenshots/theme-phase-2/not-found-dark.png) |

## Regression checks

- **Frontend.** ESLint, TypeScript and the production build passed. The production browser audit used the Windows Webpack build. The standard Turbopack build was checked in Linux.
- **Backend.** All 22 Pytest tests passed.
- **ATS browser workflow.** The Employer created an opening and assigned a linked task. Virtual HR added a candidate, advanced the pipeline, booked an interview, completed the simulated session and recorded feedback. The Employer saw polling updates, reviewed feedback and recorded a final decision. Task progress and manual interview scheduling also passed.
- **Role browser workflow.** Both role dashboards showed authorized actions and role-specific data. The Employer saw a Virtual HR task update and note without refreshing. Protected actions, feedback and 390 px layouts passed.

The existing local Playwright workflows were run against a production frontend and temporary demo database. The legacy ATS harness was synchronized with sidebar navigation and updated for the current dashboard names and theme storage key. Product workflows and API contracts were preserved.

## Palette and intentional exceptions

The Phase 1 root theme attribute still controls all shared tokens. Success, warning, information, and error each use a foreground and tinted surface. Notice and confirmation boundaries draw from the corresponding semantic tone. The neutral and accent treatments cover inactive and scheduled statuses. Task and interview badges retain text labels. The ATS stage summary and board use the same stage palette. Task progress uses the shared accent on a theme-aware track. The application has no standalone chart component.

The original transparent Salarite raster remains the source for both themes. In Dark, an SVG layer uses the original glyph alpha as a mask and fills it with the semantic off-white foreground. The original pastel underline still comes from the raster. The layer ends in the image’s transparent gap. The registration mark, lettering, underline, accessible name, and rendered dimensions are preserved. The underline and collapsed monogram gradient retain the fixed brand accent colors as decorative artwork.

The date/time and select fields inherit the document color scheme. Edge rendered its native calendar popup with a white background while the application was explicitly set to Dark. The popup remained readable and usable. The browser controls that popup’s appearance and keyboard behavior. The dim overlay and shadows use intentional translucent colors. Pipeline lanes and wide table variants retain horizontal scrolling within their own scroll regions.

Browser verification used Edge. Native popup appearance on other browsers and operating systems remains unverified.

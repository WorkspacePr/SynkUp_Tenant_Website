# SynkUp Tenant Website design system

Status: working baseline, 2 December 2026. The teal and slate identity and the Mobbin references below are confirmed. This guide records existing values and proposes shared rules for the dashboard cleanup. Proposed values should become CSS tokens before screens are migrated.

## Visual reference

Confirmed references: [Okta Web Main Dashboard on Mobbin](https://mobbin.com/explore/screens/72c7a956-c9ec-45ef-872e-c3ec74d672df) for dashboard hierarchy, user and task summaries, cards and badges; [Midday's dashboard overview](https://mobbin.com/explore/screens/fa47d11e-0857-4ddc-a515-c837358b7c68) for analytics composition; [Front's live dashboard](https://mobbin.com/explore/screens/2447f03a-a38e-42f5-a6b9-ffc1d4bdd6b8) for dense operational tables. Retain SynkUp's teal/slate branding and role-specific workflows.

Other places to compare references: [Mobbin](https://mobbin.com/browse/web/apps), [Page Flows](https://pageflows.com/), [Dribbble dashboard search](https://dribbble.com/search/dashboard), [Behance dashboard search](https://www.behance.net/search/projects/dashboard), and [Figma Community](https://www.figma.com/community/search?query=dashboard). Prefer examples with complete tables, empty states, forms, menus and mobile views over a single attractive overview image.

## Sources of truth

- `app/globals.css`: theme variables, font stacks and Tailwind color mapping.
- `components/ui/`: shared controls. Use these before creating local variations.
- `features/dashboard/components/`: screen composition and role-aware behavior.
- Avoid raw hex values and one-off `slate-*` or `teal-*` classes in migrated screens. Use semantic tokens so light and dark mode stay aligned.

## Color tokens already in the project

| Role | Light | Dark | Purpose |
| --- | --- | --- | --- |
| Background | `#f4f6f9` | `#09131f` | Page canvas |
| Foreground | `#172033` | `#eff6ff` | Main text |
| Card | `#ffffff` | `#0f1a27` | Panels and menus |
| Primary | `#0d9488` | `#14b8a6` | Main action, active state |
| Primary foreground | `#f8fffe` | `#041413` | Text on primary |
| Secondary | `#1e2938` | `#e2e8f0` | Secondary emphasis |
| Muted | `#eef2f7` | `#132235` | Subtle surfaces |
| Muted foreground | `#64748b` | `#94a3b8` | Supporting text |
| Border | `#d8e0ea` | `#27405c` | Outlines, dividers |
| Input | `#edf2f7` | `#132235` | Field surface |
| Ring | `#14b8a6` | `#2dd4bf` | Keyboard focus |
| Destructive | `#dc2626` | `#f87171` | Errors, removal |
| Success | `#16a34a` | `#4ade80` | Completed state |
| Warning | `#d97706` | `#fbbf24` | Caution |

Use status text and an icon or label alongside color. Define dedicated status badge background, border and text pairs for each theme when badges are consolidated. Check contrast in the actual UI.

## Typography

Current sans stack: Aptos, Segoe UI, Helvetica Neue, Arial, sans-serif. Current mono stack: Cascadia Code, Consolas, SFMono-Regular, monospace. Do not introduce screen-specific fonts.

| Role | Proposed size / line height | Weight | Usage |
| --- | --- | --- | --- |
| Page title | 24 / 32 px | 600–700 | One per page |
| Section title | 18 / 28 px | 600 | Section heading |
| Card title | 16 / 24 px | 600 | Panel heading |
| Body | 14 / 22 px | 400 | Forms and tables |
| Label | 14 / 20 px | 500–600 | Fields and buttons |
| Supporting | 12 / 18 px | 400–500 | Metadata and helper copy |
| Metric | 28 / 36 px | 600–700 | Summary values |

Use sentence case, clear field labels, and tabular numerals for counts. Do not rely on a placeholder as the only label.

## Spacing, radius, borders and elevation

Proposed spacing scale: 4, 8, 12, 16, 24, 32 and 48 px. Use 16–24 px card padding, 24–32 px between sections, 16 px mobile gutters and 24–32 px desktop gutters.

Proposed dashboard radius scale: 8 px for fields and badges, 12 px for buttons and menus, 16 px for cards and dialogs, full rounding for pills and avatars. Existing shared controls differ: Button uses a full pill, Input uses about 18 px, and Card uses 24 px. Keep their current appearance until the representative screen establishes the revised shape.

Use 1 px `border-border` for panels and fields; reserve subtle shadows for floating menus and dialogs. Standard dashboard controls should align at 40–44 px high. The current shared Button is 56 px and Input is 52 px, so size variants will be needed rather than changing onboarding controls unexpectedly. Show a visible 2 px focus ring; provide hover, pressed, disabled, invalid and loading states.

## Layout and interaction rules

- Sidebar: predictable order, active indicator and only destinations available to the signed-in role. Use a dismissible drawer on small screens.
- Header: page context, optional search, scope selection, then account actions. Viewing an audience must not silently relabel a Unit Admin as an Audience Admin.
- Page: title and brief context, main action, summary or filters, then primary content. Avoid duplicate search and filter bars.
- Tables: consistent headers, density, actions, pagination, loading, empty and error states. Preserve identification fields with horizontal overflow on narrow screens.
- Sessions: distinguish draft, scheduled, ready, active and ended with text; show QR and end actions only for eligible states.
- Dialogs: named item in destructive confirmation, clear cancel action, keyboard focus and escape behavior.
- Forms: aligned Input and Select geometry; label, help, required, error and disabled states. Explain rejected actions and announce async outcomes.
- Check keyboard use, both themes, narrow mobile width and 200% browser zoom. Aim for WCAG AA contrast on every actual foreground/background pairing.

## Component inventory and next work

| Component | Existing location | Consolidation goal |
| --- | --- | --- |
| Button and loading | `components/ui/Button.tsx`, `LoadingButton.tsx` | Sizes; primary, outline, ghost, destructive states |
| Text field | `Input.tsx`, `Label.tsx`, `FormError.tsx` | Shared dimensions and validation feedback |
| Select and dropdown | `Select.tsx`; local dashboard selects | Match Input size, border, radius and keyboard behavior |
| Checkbox | `Checkbox.tsx` | Label and disabled states |
| Card | `Card.tsx` | Standard panel radius, padding and border |
| Table | `DataTable.tsx`, `DataTablePanel.tsx` | Header, rows, actions, responsive overflow and all data states |
| Icons | `Icons.tsx` and `lucide-react` | One consistent icon vocabulary; 16, 18 and 20 px sizes; accessible names |
| Feedback | `DashboardToast.tsx`, local dialogs | Toast, inline error, badge and confirmation patterns |

## Rollout sequence

1. Pick one reference and confirm dashboard density and shape; finalize proposed tokens.
2. Add spacing, radius, typography and surface tokens in `app/globals.css`, keeping both themes.
3. Give shared controls explicit dashboard sizes and states without disrupting onboarding.
4. Apply to the shell and one representative screen, preferably Sessions, then check roles, themes, responsive layout and keyboard use.
5. Migrate Dashboard, Units, Audiences, Users, Attendance, Reports and Settings individually. Remove local duplicate components after each migration.

## Open visual decisions

- Compact table density or more spacious rows?
- Final radius preference: modest rounded corners or the current softer, larger corners?

The teal/slate palette and support for the existing light/dark variables are the starting direction. Do not change functionality or role permissions as part of visual migration.

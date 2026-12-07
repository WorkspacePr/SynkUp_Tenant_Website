# SynkUp tenant website

Next.js tenant administration interface for organization onboarding, users, units, audiences, sessions, attendance, reports, subscription, and account settings. Django serves the upstream API.

## Run locally

1. Install Node.js and run `npm ci`.
2. Create `.env.local` with `DJANGO_API_BASE=http://127.0.0.1:8000`. Use the actual Django origin if it differs. Do not include an `/api` suffix.
3. Start the Django API and run `npm run dev` in this directory.
4. Open `http://localhost:3000` and sign in with a tenant administrator account.

The Next.js `/api/...` routes forward requests to Django. Django must supply authentication, organization scoping, role checks, QR signing, and report generation. No real credentials belong in this repository.

## Roles and scope

| Role | Dashboard access | Working scope |
| --- | --- | --- |
| Super Admin | All tenant sections | Organization |
| Unit Admin | Dashboard, sessions, audiences, users, attendance, reports, settings | Assigned units |
| Audience Admin | Dashboard, sessions, audiences, users, attendance, reports, settings | Assigned audiences |

The frontend hides or redirects unauthorized pages. Django must independently reject unauthorized API requests; a browser route check does not protect the data.

## Release checks

Run `npm run typecheck`, `npm run lint`, and `npm run build`. Review all failures before release. Then use separate Super Admin, Unit Admin, Audience Admin, and member accounts in a test organization:

1. Sign in with OTP. Confirm the loading transition, refresh, sign out, and completed-onboarding redirect.
2. Create an audience in a unit, add an existing member, and assign an eligible audience admin. Check that a member cannot be promoted implicitly by choosing them as an admin. Refresh and confirm the assignments persist.
3. Create a session, schedule it, start it, view its rotating QR, end it early, and revisit its attendance. Verify status and action buttons after navigating away and back.
4. For each admin, open permitted and forbidden pages directly, including `/dashboard/units?view=audience`. Request another unit's or audience's API resources by ID and verify Django rejects them. Repeat after switching accounts and refreshing.
5. Generate organization, unit, and audience reports with the appropriate roles. Download a ready report and request a fresh copy after its link expires.
6. Save a profile change, check empty and error states, and inspect the dashboard on a narrow mobile viewport.

These checks require a running Django API and test accounts with distinct assignments. An API response, not the frontend's list filtering, is the final authority on scope.

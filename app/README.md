# Jaimini Pharmacy dashboard

The staff dashboard for jaimini-pharmacy: products, photos, categories, staff and the activity log.
Next.js (App Router) + Drizzle on the `jaimini` schema of a shared Postgres (Supabase). Staff sign in with
email and password through Better Auth; Supabase Auth is not used. The plan and security model are in
[`../docs/dashboard-plan.md`](../docs/dashboard-plan.md).

## Layout

```
src/
  app/                 Routes only. A page checks access, loads data, and composes feature components.
    (auth)/            Sign-in, invite links, no-access.
    (dash)/            The dashboard (shell in layout.tsx, error.tsx, not-found.tsx).
      products/          list · new · [id] (Details tab) · [id]/photos · import · export (CSV route)
      categories/        list · [id] (details + subcategories)
      staff/ activity/ account/
    api/               auth (Better Auth) and catalog (the website build's feed).
  features/<area>/     Everything for one area of the dashboard:
    schema.ts            zod rules and types, shared by the browser and the server
    queries.ts           reads (server-only)
    actions.ts           changes ('use server'): check access → validate → write through withActor
    components/          the area's UI
  components/          Shared UI: ui/ (shadcn on Base UI), layout/ (shell, page header, tabs), dialogs.
  hooks/use-action.ts  Runs a server action with pending state, toasts and refresh.
  lib/                 Infrastructure: env, storage, action results, formatting.
  db/                  Drizzle client, withActor, and the generated schema (`npm run db:pull`).
e2e/                   Browser tests against a running build.
```

## Rules every change follows

- **Access is checked on the server, every time.** Each page, action and route calls `requireStaff(permission)`
  (`features/auth/dal.ts`). Layouts and the nav only hide things. Permissions live in `features/auth/roles.ts`.
- **Writes go through `withActor(me, tx => …)`**, so the database's audit triggers record who changed what.
- **Actions return `ActionResult`** (`lib/action.ts`): `{ ok: false, error }` for expected problems with a
  message for the person; anything unexpected is thrown and logged.
- **Validate with the feature's zod schema** on the server, even when the form already checked.
- Things that can't be undone ask first (`ConfirmDialog`).
- Subqueries that refer to the outer row must name the column in full (`"jaimini"."products"."id"`):
  Drizzle writes a bare `"id"` in one-table queries, which the subquery would read as its own column.
- Dates are shown in Nepal time with `lib/format.ts`.

## Commands

```bash
npm run dev          # development server
npm run build && npm start
npm run typecheck && npm run lint
npm test             # unit tests (node:test): rules, CSV import/export, activity wording, formats
npm run create-owner -- "Name" email@example.com   # first owner; prints a one-time access link
```

End-to-end tests (`e2e/`) drive Google Chrome against a running production build and use the repo's `.env`.
They create and then delete test data (products named `E2E-*`, users `@moonlapse.test`), so run them only on a
development database:

```bash
npm run build && npm start &
E2E_CONFIRM=yes npm run test:e2e            # staff, catalog and website suites
E2E_CONFIRM=yes npm run test:e2e -- catalog # one suite
```

Environment variables are listed in `.env.example`.

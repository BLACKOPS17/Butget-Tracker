---
description: Persistent project context, Google OAuth/Drive constraints, architecture, and roadmap for Budget Tracker.
---

# PROJECT CONTEXT: Budget Tracker

## What it is
A personal budget/expense tracker web app replacing a Google Sheet ("My Budget Tracker") to track monthly salary and expenses (loan EMIs, home expenses, etc.).
The owner is a full-stack developer (Next.js/React, Spring Boot, PostgreSQL) learning OAuth 2.0 and the Google Drive REST API with this project. Multiple different Google users must be able to use the app, each with their own Google account.

## Stack & Folder Layout
- Next.js App Router (TypeScript, Tailwind CSS v4)
- Root folder structure (kept `app/` at project root, not `src/`):
  - `app/` (`page.tsx`, `layout.tsx`, `globals.css`, `manifest.ts`)
  - `components/` (`LoginButton.tsx`, `SummaryCard.tsx`, `ExpenseTable.tsx`, `RapidoEarningsCard.tsx`, `LeaveTrackerCard.tsx`, `MobileBottomNav.tsx`)
  - `hooks/` (`useGoogleAuth.ts`, `usePwaInstall.ts`)
  - `lib/` (`budget.ts`, `drive.ts`, `exportImport.ts`)
  - `public/` (`sw.js`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`)

## Hard Constraints
- **NO backend, NO database, NO API routes.** Everything runs in the browser.
- **Free tools only.** No paid services (planned deployment: Vercel free tier).
- **Authentication:** Google Identity Services (GIS) token client (`https://accounts.google.com/gsi/client`), loaded with `next/script`. Do NOT use NextAuth or server-side auth.
- **Storage:** Each signed-in user's own Google Drive, in a file named `budget.json`, accessed via the Drive v3 REST API using `fetch`. Never store user data outside the user's Drive.
- **OAuth scope:** Must stay strictly `https://www.googleapis.com/auth/drive.file` (non-sensitive scope so the app only sees files it created and avoids heavy Google verification).
- **Client ID:** Loaded from `process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID` (stored in `.env.local`). Never hardcode it and never edit `.env.local`.

## Google Cloud Setup (DONE)
- Project: `budget-tracker`
- Google Drive API enabled
- OAuth consent screen: External, currently in **Testing** mode (owner's Gmail added as a test user)
- Scope `drive.file` added under Data Access
- OAuth Client ID created (type: Web application), authorized JavaScript origin: `http://localhost:3000`
- Client ID stored in `.env.local` as `NEXT_PUBLIC_GOOGLE_CLIENT_ID`

## Known Limits
- GIS implicit token flow access tokens expire after ~1 hour (no refresh token); on expiry (`401`), the app clears the token and prompts the user to sign in again.
- While the OAuth consent screen is in **Testing** mode, only added test users can sign in.
- With `drive.file`, the app can only see and modify files it created itself in the user's Drive.

## Data Model (Backward Compatible)
- Current multi-month format:
  `{ months: { "YYYY-MM": { salary: number, extra?: number, expenses: [{ id, name, amount, status, notes, date?, emi?: { totalMonths, monthsPaid } }], rapidoEarnings?: [{ id, date, amount, notes }], leaves?: [{ id, type, date, day, hours, notes }] } } }`
- Legacy format (automatically migrated into the current month on load/import without data loss):
  `{ salary: number, expenses: [{ id: number | string, name: string, amount: number, status: string, notes: string }] }`
- Note: Only expenses marked `Paid` (`status === "Paid"`) are deducted from `Balance`; `Pending` expenses are tracked and displayed separately in `SummaryCard` without reducing `Balance` until paid. Each month also supports an `Extra` cash field (`extra`, defaulting to `0`) alongside `Salary` for extra earnings (e.g., Rapido or side income). `rapidoEarnings` provides optional date-by-date tracking via the "Track Rapido Earnings" toggle switch. `SummaryCard` and the mobile quick strip show a single combined `Balance`: `salary + extra - paidExpenses` when Rapido is OFF, or `salary + extra + totalRapidoEarned - paidExpenses` when Rapido is ON. `leaves` ("Leave of This Month") starts OFF by default and shows only when toggled ON, without affecting financial totals.

## Implementation Status
### Completed (Steps 1–8)
1. Refactored into `components/` (`LoginButton`, `ExpenseTable`, `SummaryCard`), `hooks/useGoogleAuth.ts`, and `lib/` (`budget.ts`, `drive.ts`, `exportImport.ts`).
2. Handled `401` token expiry by clearing the token and showing `"Session expired, sign in again"`.
3. Added `"Unsaved changes"` indicator and `beforeunload` confirmation warning.
4. Added multi-month support (`months` map, month dropdown, "Add month", and legacy migration).
5. Added optional EMI tracking (`totalMonths`, `monthsPaid`, `"X / Y paid"` progress, and remaining amount).
6. Added Export (JSON and CSV) and Import (JSON) support.
7. Added responsive mobile cards + desktop table UI, Light/Dark mode toggle (`useTheme` + `.dark` class persisted in `localStorage` with system fallback), glassmorphism UI styling, and red styling for negative balances.
8. Added validation (no negative amounts/salary, no empty expense names, valid EMI bounds) and loading/error states for Drive calls.

### Remaining Next Steps
9. Publish the OAuth consent screen from "Testing" to "In production" in Google Cloud Console when ready for any external Google user (already deployed to Vercel / `budget.kodetomates.in`).
10. Mobile-responsive Instagram-style floating bottom bar and PWA (`manifest.ts`, `sw.js`, icons) implemented; consider a native app wrapper (e.g., React Native / Expo) later if iOS standalone OAuth popups need native handling.

## Rules for the AI
- Keep the code simple and well-commented (the user is learning OAuth and the Drive API).
- No backend, no paid services, and do not add new dependencies without asking first.
- Never ask the user to paste access tokens; the user tests sign-in directly in the browser.
- Run `npm run build` (and lint/TypeScript checks) and fix any errors after code changes.
- Do not touch `.env.local` or hardcode secrets/client IDs.

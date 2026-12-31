# Email verification at signup only

The GitHub main branch was reviewed before implementation. `app/` is the active
Flutter source (previously 1.0.13+14), and both app CI/build workflows target it.
`study_birds_app-main/` contains Android build/cache remnants, not another
complete Flutter application. No other remote branches or version tags were
advertised during the review. The active source is now 1.0.14+15.

Public password registrations and newly created Google users explicitly receive
`registrationPending: true`. The field defaults to false: existing accounts are
not retroactively gated because their `emailVerified` flag is false. No migration
changes their verification state. Normal password login does not request an
email code, and existing optional two-factor authentication remains independent.

The backend restricts a pending account's session to reading its own auth state,
requesting/confirming email verification, and logout. Refreshing a session or
logging in again does not grant business access. On successful confirmation,
`emailVerified` becomes true and `registrationPending` becomes false. The existing
code service retains expiry, attempt limits, one-use consumption, resend limits,
and separate mobile/web sender selection. No real test emails were sent.

The website redirects only pending registrations to
`/account/verify-registration`, sends the code, allows retries, and refreshes the
server-confirmed session before proceeding. New Google registration now exposes
the existing email challenge on the registration page. Existing Google accounts
keep their normal sign-in flow. Apple accounts already verified by their identity
provider keep their existing behavior.

The app's previous global unverified-email gate now checks the explicit pending
registration flag. It survives session restore and user-model copies. Student
profile setup follows successful verification rather than appearing on top of
it. Existing installed apps require an app update to receive this client rule;
deploying backend code cannot change the gate inside an installed binary.

Validation: isolated MongoDB/HTTP tests cover legacy logins without mail, new
mobile/web registrations, restricted tokens and refresh, wrong/reused codes,
successful activation, unchanged optional two-factor authentication, Google
registration retries, and unavailable mail configuration. Website tests cover
the automatic challenge, server-confirmed completion, legacy access, resend
cooldown, and Google signup. Flutter onboarding/session/recovery/password/Google
tests pass. CRM permanent-credential regression tests pass. No SEO settings,
production account records, signing keys, or app-store releases were modified.

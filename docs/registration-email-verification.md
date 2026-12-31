# Website registration email confirmation

Website scope only. The Flutter app source and its existing `/auth/register`
and `/auth/google` mobile behavior remain unchanged.

`POST /auth/register-web` validates the registration payload, then sends an email
code and responds with HTTP 428, `requiresRegistrationVerification`, and a random
`registrationId`. It returns no user or tokens and sets no session cookie.
There is no User, StudentProfile, referral, or Session until confirmation.

The browser retains form values only in component memory. It submits the same
payload plus `registrationId` and `registrationCode` to the same endpoint. Only
a correct, unexpired code creates a verified user and its login session. Wrong
codes, abandoned registration, or email delivery errors never create a user.
`POST /auth/register-web/cancel` deletes the challenge by its random ID.

Challenges use a separate `PendingWebRegistration` TTL collection. They expire
after 10 minutes; the database TTL monitor removes expired rows asynchronously.
Application checks enforce expiry immediately. Codes are HMAC digests with a
five-attempt maximum and one-minute resend cooldown. Payloads are bound to the
challenge with an HMAC; passwords are not stored in pending records. Consumption
is atomic, preventing duplicate creation from concurrent confirmations.

The dedicated website Google endpoint follows the same pre-user challenge flow
for new users. Existing Google accounts and existing password accounts retain
their login behavior, including any explicitly enabled optional two-factor auth.
Legacy website clients are also recognized on the original registration routes.

Accounts created by older versions are not automatically deleted or migrated.
The older `registrationPending` access guard remains for their recovery. This
change creates no new pending User records. Website identity is Study Birds;
the mobile app branding remains independent.

Validation uses an isolated local MongoDB instance with a stubbed email sender
and verified Google fixtures. Cases cover zero account/session creation before
OTP, wrong/expired/exhausted/cancelled challenges, email failure, concurrent
confirmation, existing logins, and unchanged native endpoint behavior.

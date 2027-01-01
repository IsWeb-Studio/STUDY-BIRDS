# Website connectivity through the public domain

The browser uses its own public website origin for `/api`, `/uploads` and
`/email-assets`. Vercel forwards those paths to the existing Render website API.
Public Vercel/custom-domain visitors no longer need a direct connection to
`study-birds1.onrender.com`. Existing Render static-mirror and local-development
overrides remain supported. Only frontend routing changes; native app and
backend authentication are unchanged.

Independent Globalping measurements on 2027-01-01 reproduced the regional issue:
the website returned HTTP 200 from Egyptian probes in Cairo (AS136907,
HUAWEI CLOUDS) and Alexandria (AS8452, TE-AS), while direct Render API TCP
connections timed out after 15 seconds from both probes. The Vercel project
reported no custom firewall configuration or country-denial rule.

Before-fix measurement IDs:

- Direct API: `2TpDXFkwPsTc3xIus00021nET`
- Website: `2ASM4HTMsxjN0QYh000021nET`

The connectivity indicator probes `/api/health`, requires successful JSON,
and does not report an HTML SPA fallback or gateway failure as healthy.
Authentication and payment writes keep their existing no-automatic-retry policy.
API responses are configured `private, no-store`, including authenticated data.
Uploaded images pointing at the old Render host are mapped to the same public
origin; unrelated external image providers are unchanged.

Validation includes API origin selection, owned-image URL resolution, health
checks, bounded read retries, connectivity recovery, and existing login/signup
behavior. Global reachability measurements are samples of specific probes and
networks, not a guarantee for every ISP or every country.

/* Visible build identity (Lam, 2027-01-02: after a Cloudflare
 * deploy she could not tell whether the phone was running the
 * new bundle or a cached one). Shown in Admin → Packages and
 * stamped into the NMT diagnostic export; the Cloudflare Worker
 * sends the same value as X-App-Build (cloudflare/worker/
 * index.ts, pinned equal by test). Bump on every delta shipped
 * to GitHub/Cloudflare. */
export const APP_BUILD_VERSION = "2027-01-02.4-nmt-matmulnbits";

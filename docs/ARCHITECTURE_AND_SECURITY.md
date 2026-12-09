# Offline storage and admin access

## Offline web build

Vite adds the release hash and static asset list to `dist/sw.js`. The service worker caches the release on the first successful online visit. An installed release can then open the app with the network disconnected, including bundled artwork and catalog photos. The worker waits for open tabs using the prior release to close before replacing its cache. Browser/PWA registration runs in secure production contexts such as HTTPS or localhost.

IndexedDB stores catalog data, image blobs, drafts and orders independently of the application cache. Finalizing an order and clearing its own draft happen in the same transaction. Saved orders keep food and category snapshots so later catalog edits do not change the customer copy. A newer order revision prevents an older edit from overwriting it.

Startup reports blocked or unavailable storage and offers a retry. A full browser profile, private browsing restrictions, clearing site data or switching origins can affect access to local records. This version is designed for use on one device and has no automatic database backup or cross-device sync.

## Admin access

The first admin signs up with an email address and password on that browser profile. Earlier passcode-only accounts are still recognized. Web Crypto derives a salted PBKDF2-HMAC-SHA256 hash. New accounts use 600,000 iterations and earlier credentials continue to verify with their recorded iteration count. [OWASP password storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)

The app applies a 30-second pause after five failed attempts. Browsers with the Web Locks API serialize verification across tabs. The customer portal exposes no catalog editing actions.

The local login protects access through the app interface. Keep the catering device locked when it is unattended. Physical access, the operating system account and browser profile determine who can access local records. The app has no email-based password recovery. Clearing the site's storage removes its credential, catalog, drafts and saved orders.

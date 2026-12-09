# Network access and admin security

The web app hides the portal when the browser is offline. The welcome and admin sign-in pages can open during a database outage. Menu loading and order submission require a live backend and report service failures separately. The app does not cache a runnable offline release. The worker at the old `sw.js` address removes obsolete Kotti release caches and unregisters itself when updating older installations.

MongoDB confirms each order before the UI reports that it was saved. The browser retains an unsent draft and the private token for an order so the customer can resume after reconnecting. Requests use a stable order ID, which makes retries safe after an interrupted response. A customer needs the order's private token to reopen it. Admins can access the shared order list through their server session.

The only valid administrator ID is `admin@Kotti`. The server stores a salted scrypt password hash and issues an expiring, HttpOnly, SameSite session cookie. Failed login attempts are rate-limited. The index button and direct admin page both open the sign-in form. Access to management requires a valid server session. The API exposes no account registration.

MongoDB and Cloudinary credentials are used exclusively on the server. Catalog changes and file uploads require the admin session. The public menu excludes customer records.

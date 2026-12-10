# M. ராஜி & A. கோட்டி

**சமையல் கான்ட்ராக்டர்**  
**அறுசுவை உணவு தயாரிப்பாளர்கள்**

Tamil-first catering order app for chefs and customers. The customer portal collects event details, lets users choose foods by meal and dish group, and produces a branded A4 order sheet. The admin portal manages saved orders, meal types, dish groups and food photos. A single food can appear under several meals with a different dish group for each.

## Run and build

Use Node.js 22.12 or newer within the 22 release line, Node.js 24, or Node.js 26 or later.

```powershell
npm ci
npm run dev
npm run typecheck
npm test
npm run build
npm run preview
```

## Browser checks

Install the test browsers with `npx playwright install --only-shell chromium firefox webkit`.
Run `npm run build` followed by `npm run test:browser` to check the built app on desktop, Android, iPhone and iPad profiles. The suite uses test orders and catalog fixtures. Set `KOTTI_BROWSER_ORIGIN` to run the same checks against a deployed site.

## Online operation

Run `npm run dev` at `http://127.0.0.1:5173`, or build and run `npm run preview` at `http://127.0.0.1:4181`. Both include the API. The app requires a live connection and confirms each order with MongoDB before showing the saved summary. Existing offline cache workers are retired during upgrade.

Set the MongoDB and Cloudinary variables from `.env.example` in the Git-ignored `.env.local`. Run `npm run db:check`, `npm run media:check`, and `npm run cloud:check` to verify the configured services. The media and integration checks remove their synthetic test data after verification. A Vercel deployment needs the same server variables and Atlas network access. Deploy on a hosting plan that permits your intended business use.

The only web administrator is `admin@Kotti`. The same account works on authorized devices. The index page links to admin sign-in, also available at `/#/admin`. Management requires the shared account. The website offers no account registration.

The public catalog lives in MongoDB and food photos use Cloudinary. When the admin portal detects unpublished menu edits from an older local version in that browser, choose **உணவுகளையும் படங்களையும் மேகத்தில் சேர்** to publish them. The import keeps existing cloud edits. Earlier browser-only orders stay on their original device.

## Use on a catering device

1. Open the direct admin address and sign in with the existing shared account.
2. Set up meal types and dish groups. Add each food once, tick all applicable meals, and upload a photo. Use the preview tab to check the customer menu.
3. Enter the event details in the customer portal and select at least three dishes across the applicable meals. Review and save the order.
4. Print the A4 sheet or save it as PDF from the browser print dialog. Download a standalone HTML copy or share an image from a browser that supports sharing files. The app offers an image download when file sharing is unavailable.

Drafts and customer order copies belong to the current browser profile and site origin. In cloud mode, the shared catalog, photos, and submitted orders are available through the cloud admin portal. Export important local-only orders before changing devices or clearing site data.

## Project structure

- `src/pages` and `src/components` contain the portal screens, reusable UI, catalog editors and order workflow.
- `src/i18n/ta.ts` contains Tamil labels, guidance and validation messages.
- `src/db` and `src/storage` implement local IndexedDB storage and migrations.
- `src/services` handles validation, cloud authentication, connectivity checks and order exports.
- `tests` covers validation, storage, admin sign-in and portal workflows.

Read [Offline storage and admin access](docs/ARCHITECTURE_AND_SECURITY.md) and [Database architecture](docs/DATABASE_ARCHITECTURE.md) for technical details. The repository includes Capacitor configuration for future native packaging. Deployment and verification in this repository use the web build.

# M. ராஜி & A. கொட்டி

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

Publish the full `dist/` folder on an HTTPS host. Deploy the worker, manifest, images and hashed assets together. Keep the same scheme, hostname and port across deployments so customers can continue accessing data saved by the previous release. The built preview on localhost supports offline testing. Visit the app online once and wait for the service worker to take control before testing an offline reload.

## Use on a catering device

1. Open the admin portal on the device and set up the first local admin. Keep the login details somewhere you can retrieve them.
2. Set up meal types and dish groups. Add each food once, tick all applicable meals, and upload a photo. Use the preview tab to check the customer menu.
3. Enter the event details in the customer portal and select at least three dishes across the applicable meals. Review and save the order.
4. Print the A4 sheet or save it as PDF from the browser print dialog. Download a standalone HTML copy or share an image from a browser that supports sharing files. The app offers an image download when file sharing is unavailable.

The food catalog, uploaded photos, drafts, orders and admin credential belong to the current browser profile and site origin. The app has no automatic sync or database backup. Export important orders before changing devices or clearing site data. A saved order export is a customer copy and cannot restore the catalog or credential.

## Project structure

- `src/pages` and `src/components` contain the portal screens, reusable UI, catalog editors and order workflow.
- `src/i18n/ta.ts` contains Tamil labels, guidance and validation messages.
- `src/db` and `src/storage` implement local IndexedDB storage and migrations.
- `src/services` handles validation, local admin authentication, offline setup and order exports.
- `tests` covers validation, storage, admin sign-in and portal workflows.

Read [Offline storage and admin access](docs/ARCHITECTURE_AND_SECURITY.md) and [Database architecture](docs/DATABASE_ARCHITECTURE.md) for technical details. The repository includes Capacitor configuration for future native packaging. Deployment and verification in this repository use the web build.

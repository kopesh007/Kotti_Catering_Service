# Database architecture

The application stores data in the `kotti_catering_web_db` IndexedDB database. Production uses `IndexedDbDriver`. Automated tests can inject `MemoryDbDriver` through the same async result interface.

| Store | Key | Purpose |
| --- | --- | --- |
| `categories` | `id` | Meal names, visibility and associated dish groups |
| `food_items` | `id` | Tamil name, details, image reference and one or more meal/group assignments |
| `media_assets` | `id` | Bundled image paths and uploaded photo blobs |
| `orders` | `id` | Customer details, order number, selected foods and snapshots |
| `order_drafts` | `id` | Independent drafts with a unique ID for each new order |
| `system_meta` | `key` | Catalog and migration markers, credential and lockout records, order number, completed draft and revision claims |

The catalog repository reads older items with a single `categoryId` and newer items with `mealAssignments`. A shared dish has one saved catalog record and a distinct selection ID in each meal. Its uploaded photo and catalog record are committed together. Removing a meal removes its assignment from shared dishes and deletes dishes assigned only to that meal.

The draft repository recognizes the previous `active_draft` ID in addition to per-order IDs. The order repository reserves a unique daily reference and removes the finalized draft in the same IndexedDB transaction as the order save. Order snapshots preserve the meal and dish names printed at the time of the order.

On first use, the database seeds a sample catalog. Upgrades retain existing catalog edits and intentionally empty catalogs. The legacy browser migration imports earlier saved orders and the local admin credential when the corresponding IndexedDB records are absent.

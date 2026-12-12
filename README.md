# PinDou

![PinDou — Little things, made together](public/brand/github-banner.png)

[Brand guide](docs/brand/BRAND-GUIDE.md) · [Instagram + TikTok kit](docs/brand/SOCIAL-PLAYBOOK.md) · [Download social graphics](public/brand/social)

A playful, local-first 3D fuse-bead studio built from the supplied product brief. This implementation delivers the first working creation milestone, plus original templates, image conversion, fusion, exports, and a Singapore physical-copy test checkout. The studio opens immediately at `/` so the core experience can be tested without an account or external service.

The studio works without an account. The physical-copy pilot uses Stripe test payments and is managed by the PinDou owner. Artisan’s Nest is featured under **Partner**. Public sales and physical fulfillment are pending. The separate paid-call integration requires provider setup.

## Open in VS Code

Clone this repository or choose **File → Open Folder** and select your PinDou folder. From the integrated terminal, run the install and development commands below. This repository contains source code; GitHub does not host the playable co-op server.

## Run locally

Use Node.js 22+ and pnpm 11 (the lockfile pins the tested dependency resolution).

```sh
pnpm install
pnpm dev
```

Open <http://localhost:3000>. No API keys are needed for the current application. `npm run dev` also works after dependencies are installed with pnpm.

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm start
pnpm test:e2e
```

Browser tests use an isolated Chrome profile through Playwright (`channel: 'chrome'`), so Google Chrome must be installed. They never use your personal Chrome profile. To use Playwright's bundled Chromium instead, run `pnpm exec playwright install chromium` and remove `channel` from `playwright.config.ts`.

## Working features

- Live WebGL pegboard, shared hollow bead geometry, bevels, plastic materials, instanced beads and pegs, shadows, hover preview, and short placement animation.
- 16×16, 24×24, 29×29, 32×32, and 48×48 boards. The validated logical model supports rectangular boards up to 64×64.
- Pencil, right-click erase, eraser, eyedropper, connected fill, line, rectangle, mirror, rectangular selection, arrow-key selection movement, clear, undo and redo.
- Shared co-op rooms: invitation links, live board edits, named peer cursors, movable bead boxes, spills and tidying, reconnection with queued changes, and conflict-aware undo.
- Solo players can switch between Paint beads and Pick & place below the board. Co-op opens in Pick & place. Three boxes sit in front of the board. **Add box** puts up to three more colors along the far edge. Extra boxes can be put away from the same control. Tap or drag a bead to a peg, tap its box to return it, or press Escape. Choosing a palette color in Pick & place stocks the right-hand box when needed. Drag a rim or grip to move a box, or focus its grip and use the arrow keys. A fast swing scatters five beads in the direction of travel. Tidy returns the loose beads and keeps your boxes.
- Grab (G) moves a bead or swaps occupied pegs. The eraser and right-click remove beads. Co-op shows named pointers, held colors and box movement in shared table coordinates. Entering another maker’s active interaction near a box can spill ten loose beads. The room resolves the scatter once, with a 12-second cooldown. Both makers can pick up loose beads or tidy the table.
- Drag strokes form one history operation. History stores only changed cells and is capped at 100 operations.
- Top, isometric and orbitable 3D views, zoom, middle-mouse/space panning, touch painting and two-finger camera gestures.
- 36 named colors, recent colors, project color quantities and CSV bill of materials.
- Debounced local autosave, rename, saved-project library, duplication, export/import project JSON, and PNG share-card export.
- Twelve original templates with enlarged previews, keyword and category filters, device-local bookmarks, and discovery sorted by the number or recency of saved projects on this device. Guided play, daily patterns and random inspiration remain available.
- Local PNG/JPEG/WEBP conversion using a center-square crop, LAB color matching, selectable board and palette sizes, white-background removal, and contrast adjustment.
- Stylized fusion, editable finished designs, art/keychain/magnet/frame configurations, SGD estimates, disconnected-section detection, and a downloadable snapshot containing pattern, BOM, configuration and estimate.
- Motion preferences, optional synthesized sound, keyboard shortcuts, named color controls, visible focus, modal focus containment, and a coordinate-based alternative to mouse placement.
- Responsive desktop and mobile layouts. Offline editing works while the loaded app remains open; this is not yet an installable/offline-cache PWA.

## Routes

| Route | Purpose |
| --- | --- |
| `/` | Studio with an original frog starter, or the last saved project |
| `/create` | New project/mode selection |
| `/create/[projectId]` | Saved local project editor |
| `/room/[roomId]` | Shared live co-op table |
| `/presets` | Original template library and guided play |
| `/account/projects` | Device-local projects, duplicate, export and delete |

`/create` project URLs are device-local identifiers. Use **Create together → Open shared table → Invite friend** for live collaboration, or export PNG/JSON to take a project to another device.

### Playing with a friend

Keep the server running. On localhost, invitations use the first private LAN IPv4 address detected on the host, so a friend on the same Wi-Fi can open the link. If a VPN or multiple adapters select the wrong address, replace the hostname with this computer’s Wi-Fi IP. Allow the Node server through the OS firewall if prompted. A remote friend needs a publicly reachable deployment; localhost/LAN links do not work across the internet.

Anyone with the random 192-bit invitation link can edit; there are no accounts, ownership roles or moderation controls in this version. Rooms live in a bounded **single Node process**, expire after 12 hours of inactivity, and disappear on server restart. Each participant also autosaves the artwork locally; exports and “Leave with your own copy” preserve it. Trays are transient room toys, not part of project exports. Pending offline changes remain queued only while that page stays open.

The server applies bounded, schema-validated cell and toy operations atomically, with per-client sequence receipts for idempotent retries. Stale conflicting gestures are rejected with a visible notice, and clients retain newer local changes while reconciling snapshots. Active tables poll every 250 ms and idle tables every second. Pickup or tray interaction can wake a pending poll. Requests time out after 8 seconds and retry after 1.5 seconds. Undo skips an entire gesture when another participant has changed one of its affected cells; it cannot partially undo a bead swap. No room providers or keys are required.

## Architecture

```text
app/                     Next.js App Router pages and design-system styles
components/editor/       Studio shell, tool rail, palette, dialogs and workflows
components/three/        WebGL geometry, instancing, camera and pointer interaction
components/library/      Templates and saved projects
components/ui/           Shared header, accessible dialog and grid-derived thumbnails
hooks/                   Storage/connectivity hydration and editor shortcuts
stores/                  Zustand logical editor state and compact history
lib/                     Grid algorithms, palette, original presets, storage,
                         image conversion, exports, motion and central pricing
types/                  Versioned Zod project schema and shared types
tests/                  Unit tests and Playwright user journeys
docs/                   Implementation notes and generated design reference
```

The project stores `{ version, id, name, width, height, cells, createdAt, updatedAt }`, with optional preset and guide fields. Cells contain a color ID or `null`. No Three.js scene state is persisted. JSON imports validate dimensions, palette IDs and timestamps.

Guest projects use the versioned `pindou.projects.v1` localStorage key. Autosave runs 700 ms after the latest completed edit and flushes on page exit. Storage failures remain visible, and exports provide a backup path. Clearing browser storage removes local work, so export important projects.

### 3D and performance

Beads reuse one lathed hollow-cylinder geometry and an instanced physical material. Pegs are another instanced mesh. An external Zustand subscription updates changed instance matrices/colors without rebuilding geometry. Placement animation is capped during rapid painting; an on-demand render loop avoids rendering continuously when idle. Camera fitting accounts for the projected board corners. There is no claim of a measured 60 FPS across all hardware; the 48×48 logical workflow is tested, and real-device profiling remains appropriate before release.

### Animation ownership

- Three.js owns camera positions and scene-object matrices.
- GSAP owns page-entrance wrapper positioning/opacity and cleans up through its context.
- Anime.js owns inner tool/color press scaling.
- CSS owns hover colors, shadows and the isolated fusion-light overlay.

Motion preferences and `prefers-reduced-motion` suppress decorative movement. No animation libraries compete for the same element's transform.

### Pricing and production

`lib/pricing.ts` is the single estimate configuration. All amounts are integer SGD cents; material counts derive from cells. Accessory, packaging, handling, shipping and minimum-order adjustments are explicit. `orderSnapshot()` deep-copies the project, BOM and configuration so subsequent edits do not change the exported brief.

Physical-copy checkout uses the existing estimate as test pricing. The minimum is S$12 per copy, with S$4 per Singapore shipment. Each checkout has one delivery address. Separate destinations use separate checkouts. Structural analysis highlights disconnected groups and fragile endpoints.

## Environment variables and provider setup

Set `NEXT_PUBLIC_APP_URL` to your public origin when hosting so link-preview images use the correct URL. The billing and call variables enable Plus only after the database migration and provider setup in [the hosting guide](docs/COOP-HOSTING.md). Cloud artwork saves and physical-product checkout remain future work.

| Variable | Use |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public browser key with RLS |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only administration/webhook operations |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Public Stripe key if a client SDK is needed |
| `STRIPE_SECRET_KEY` | Server-only test-mode Checkout creation |
| `STRIPE_WEBHOOK_SECRET` | Verified payment webhook signatures |
| `NEXT_PUBLIC_APP_URL` | Public origin for metadata, invitations and billing redirects |
| `STRIPE_PLUS_PRICE_ID` | Fixed recurring monthly Plus price |
| `DAILY_API_KEY` | Server-only private voice/video room creation |

Never expose service-role or Stripe secret keys through `NEXT_PUBLIC_*` names or commit real `.env` files.

### Supabase and database phase

Private billing/call and physical-order migrations are in `supabase/migrations/`. The next backend phase should introduce `profiles`, `projects`, `project_versions`, `presets`, `preset_categories`, `bead_colors`, `orders`, `order_status_history`, `pricing_settings`, `inventory`, `favorites`, `achievements`, `user_achievements`, and `daily_challenges`. Use UUID identifiers, versioned logical-grid JSONB, private-by-default project storage, and RLS for owner/admin permissions. Obtain user identity from a validated server session; never trust a client-supplied role. Public project reads must be deliberate. Thumbnails belong in access-controlled Supabase Storage buckets.

### Public template discovery scope

The catalog currently credits PinDou Studio for its originals. Bookmarks and usage-based ordering use this browser’s storage. Public publishing needs authenticated creators, versioned template snapshots, publication timestamps, tag indexes, and per-user likes or favorites with a uniqueness constraint. The existing logical grid can generate previews. A public catalog also needs owner-only writes, a reporting and moderation workflow, and read access limited to published designs. Global popularity and recent-upload views should query those persisted records.

### Physical-copy test orders

Open **Order copies**, choose the product and quantity, then continue to Stripe to enter a Singapore address and make a test payment. The confirmation page and downloadable receipt use the saved design and price. Signed Stripe webhooks update orders even when the buyer closes the browser. If an order is still pending when its owner opens the receipt, PinDou also retrieves the saved Checkout Session from Stripe and checks the order, amount, currency, mode and delivery details. Pending receipt lookups are limited to once per order per 15 seconds per server process.

1. Set the server's `NEXT_PUBLIC_APP_URL`, a Stripe sandbox `STRIPE_SECRET_KEY`, and `PINDOU_PHYSICAL_ORDERS_ENABLED=true`. For hosted order storage, use the physical-orders migration and set `NEXT_PUBLIC_SUPABASE_URL` and the server-only `SUPABASE_SERVICE_ROLE_KEY`.
2. Register a separate Stripe sandbox endpoint at `/api/orders/webhook` for `checkout.session.completed`, `checkout.session.expired`, `checkout.session.async_payment_succeeded` and `checkout.session.async_payment_failed`. Store its signing secret in `STRIPE_ORDER_WEBHOOK_SECRET`. For a local preview, use the Stripe CLI's `listen --forward-to http://localhost:3000/api/orders/webhook` and its listener signing secret.
3. For a local-only test, `PINDOU_TEST_ORDER_DIR` may point to a private directory outside the repository. Use a loopback app URL and keep the test server running while checking out.
4. PinDou's owner can list the most recent 100 paid test orders with `node --env-file=.env.local scripts/review-orders.mjs`. To save one private brief containing the design, item count, totals and recipient, append the displayed full order ID and a new file path outside the repository. Fulfillment and partner notifications are off during the pilot.

## Deployment

The included `render.yaml` provisions one Node 22 web service in Singapore using Render's 0.5 CPU / 512 MB paid plan. Review the monthly charge in Render before creating it. Automatic redeploys are off because restarting the process closes active shared tables. The build and start commands use Render's HTTPS URL automatically; set `NEXT_PUBLIC_APP_URL` explicitly if adding a custom domain.

[Deploy the studio release on Render](https://render.com/deploy?repo=https%3A%2F%2Fgithub.com%2FJinghua2128%2Fpindou%2Ftree%2Fcodex%2Feasier-coop-plus-calls)

After deployment, run `PLAYWRIGHT_BASE_URL=https://your-service.onrender.com pnpm test:e2e` to check the live studio and two-player sharing. Paid calls and billing stay disabled until their providers are configured.

For co-op, deploy `pnpm build` + `pnpm start` on one persistent Node.js server behind HTTPS. The room registry is process-local: do not deploy the current room API to stateless/serverless functions or multiple workers/replicas. Those environments require a shared durable store plus cross-worker synchronization before co-op is reliable. The static/local editor can still be hosted using normal Next.js hosting. Changing the origin creates a separate browser-storage namespace. For paid-call setup and current cost estimates, see [Co-op hosting and calls](docs/COOP-HOSTING.md).

## Validation and remaining work

Validation includes TypeScript, lint, production build, unit tests, and Playwright journeys. The co-op suite opens two isolated browsers using the actual LAN invitation, places and moves beads, shares box movement/spills, reconnects after offline changes, and checks closed-room recovery. The test suite covers grid/line/rectangle/fill behavior, non-wrapping adjacency, compact history, mirrored strokes, color replacement, selection movement, 2,304-cell fill, BOM, structural groups, schema validation, image mapping, integer pricing and snapshot immutability. Playwright covers the main editor journey, template/fusion/estimate/export flow, duplication, and layout widths of 375, 390, 430, 768, 1024, 1440 and 1920 px.

Remaining brief features include the dedicated animated landing page, cloud project persistence, live physical fulfillment, public gallery/sharing, production management, configurable masks, manual crop and before/after image controls, dithering, complete achievements, richer completion celebrations, keyring positioning, and deeper structural validation. These are intentionally not presented as complete.

Design reference: `docs/studio-concept.png`, generated with the built-in Image Gen tool. The implementation uses live Three.js artwork and data-derived SVG thumbnails, not the raster concept as UI. The compact studio-first entry, extra selection/move tools, real saved-state wording, and settings control are intentional implementation differences.

### Paid voice/video beta

One Plus member hosts; friends join free. The new `/account/plus` flow uses Supabase email OTP, Stripe hosted Checkout/portal, verified subscription webhooks, and private Daily calls. The default proposed allowance is five 30-minute sessions per UTC month with up to four participants. Calls remain disabled until all provider settings and the migration are installed. See [setup, costs and remaining launch checks](docs/COOP-HOSTING.md).

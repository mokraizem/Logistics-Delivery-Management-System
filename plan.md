# Logistics & Delivery Management System: plan

Last updated: 31 December 2026
Status: **Phase 2 done:** both languages, the database, sign-in, the seven roles, companies, people, and saved orders with a list and a page for each order. **Phase 3, step 1 done:** the dispatch board works on the saved orders, and the Operations Manager starts on Today. **Step 2 done:** the live map with simulated vehicles. **The main page's idea is on every page** (section 8.7). **Step 3 done:** problems, with a person for each and a suggested fix. **Phase 4, step 1 done:** the driver's phone view with location and proof of delivery (section 8.9). **Step 2 done:** fleet and drivers (section 8.10). **Step 3 done:** the route planner on real road times (section 8.11). **Step 4 done:** the 3D load planner (section 8.12). **Phase 4b done:** the warehouse (section 8.13). **Phase 5, step 1 done:** the customer's own area (section 8.14). **Step 2 done:** tracking without an account and the public story of a delivery (section 8.15). **Phase 6, step 1 done:** reports (section 8.16). **Step 2 done:** settings (section 8.17). **Step 3 done:** speed, accessibility and slop checks (sections 9 and 10). **Step 4 done:** production setup (section 5). **Step 5 done:** subscriptions with example prices (section 8.18). **Step 6 done:** finances of a company with example prices (section 8.19). **27 December:** registering for customers and companies, and the day or night road on every page (section 8.20). Every planned step is built, except what waits for an answer in section 2. **Online** on Vercel (section 5). **A portfolio project**, not a real business (the owner, 27 December): names and details are made up, and it stays on free plans. **Name, contact page, and the hour of the van on every page** (section 8.21). **31 December:** security: sign-in limits, daily backup, locked database (section 8.27).

This file is the single source of truth. Update it at the end of every step, before the git commands are handed over.

**Contents:** 1 Rules · 2 Decisions and open questions · 3 Scope and roles · 4 Tech stack · 5 Docker · 6 Design system · 7 Animation libraries · 8 Sections and interactions · 9 Performance · 10 No AI slop · 11 Build phases · 12 Risks · 13 Sources

---

## 1. Project rules (set by the owner)

1. All project files live in one folder on the owner's PC.
2. Claude never runs a git command. Every step ends with the exact commands for the owner to run.
3. Plan the front-end and select the stack before building. Keep this file current.
4. Cards, spacing and borders follow Apple's latest design system.
5. Every section is interactive with the mouse: click, hover, double click, drag and drop, and so on.
6. anime.js, Motion, GSAP, Lenis and Three.js are all used, each optimized and deliberately placed.
7. Docker, and only Docker. Nothing is installed on the PC except Docker Desktop, git and an editor.
8. The work must be nowhere near "AI slop".
9. Use the ponytail skill: the smallest change that fully solves the task. No unrequested features, no spare abstractions, no dependency where the platform or an installed library already does the job. It never cuts validation, security, accessibility or anything the owner asked for.

**Definition of done for any step:** it runs with Docker alone, the interactions listed for its sections work, the budgets in section 9 pass, the checklist in section 10 passes, this file is updated, and git commands are provided.

---

## 2. Decisions and open questions

### Decided
| Date | Decision |
|---|---|
| 26 Dec 2026 | The nine rules above |
| 26 Dec 2026 | Tech stack approved: React + Vite, Fastify, PostgreSQL, as in section 4 |
| 26 Dec 2026 | Repository: github.com/mokraizem/Logistics-Delivery-Management-System |
| 26 Dec 2026 | The dispatch board is the first real screen, because it has the most mouse interaction |
| 26 Dec 2026 | Look approved ("the design is good"), with more styling and interaction wanted. Added in section 8.3 |
| 26 Dec 2026 | Seven roles, set by the owner (section 3). Nobody adds or removes a role without asking the owner first. An Accountant role was offered and declined |
| 26 Dec 2026 | Many companies share one system, each with a subscription. Confirmed by the owner |
| 26 Dec 2026 | Operates in Dubai, UAE: Dubai time, dirhams (AED), +971 phone numbers, UAE map and routing data |
| 26 Dec 2026 | Arabic and English. **Changed the same day by the owner: the layout stays left to right in both languages.** Only the words change. Western digits (14:00, not ١٤:٠٠) so times and order numbers read the same in both |
| 26 Dec 2026 | The app starts from the accounts in `accounts.txt`: one Super Admin, five of every other role, and orders in every stage. The file never goes to GitHub |
| 26 Dec 2026 | A public website is wanted, as well as the internal system |

### Waiting for the owner
| # | Question | What I assume until answered |
|---|---|---|
| Q5 | What is moved: parcels, pallets, full trucks, food? | Parcels and pallets, own fleet, last-mile and regional |
| Q7 | Is there a company name, logo or brand color? | **Answered 27 December: Claude picks.** The product is called **Dawnhaul** (8.21). It stands in `site.name` in `web/text.ts` and `web/text.ar.ts`, in `web/index.html` and in `web/icon.svg` |
| Q12 | May someone without an account request a delivery, and from which company? | No. Since 27 December anyone can register as a customer of a company first (8.20) |
| Q13 | Which phone number, e-mail, address and opening hours belong on the public site? | **Answered 27 December: made-up ones.** They are on `/contact`, which also says that they are made up (8.21) |
| Q14 | Do prices include VAT, and does a company send invoices from here? | **Answered 27 December: yes, with made-up company details.** Built (8.23); prices are without VAT and the invoice adds it |
| Q8 | Are real GPS devices or driver phones available? | No; a simulator produces vehicle positions |
| Q9 | Where will it be hosted? | On Vercel at mokraizem-logestics.vercel.app, see "Online, on Vercel" in section 5. A Linux server with Docker stays possible |
| Q10 | Should companies pay their subscription by card inside the system? | No; the Super Admin sets each company's plan and end date by hand |
| Q11 | What are the subscription plans called, and what does each include? | **Answered 27 December: keep the example prices.** Trial, Standard and Premium, which the Super Admin changes on the Companies page; a new company gets a 30-day trial |

---

## 3. Scope (roles decided, the rest assumed)

### Roles (set by the owner)
| Role | Sees | Duties |
|---|---|---|
| **Super Admin** | The whole platform | Controls the platform; manages registered companies, platform users, subscriptions and global analytics |
| **Company Admin** | Own company | Manages the company, employees, permissions, shipments, drivers, warehouses, settings and finances |
| **Operations Manager** | Own company | Supervises daily operations, monitors shipments, oversees drivers and warehouses, handles operational issues |
| **Dispatcher** | Own company | Assigns shipments to drivers, organizes delivery schedules, manages driver availability, monitors live deliveries |
| **Warehouse Manager** | Own company | Manages warehouse operations, incoming and outgoing shipments, package processing, inventory and warehouse transfers |
| **Driver** | Own deliveries | Views assigned deliveries, updates shipment statuses, shares GPS location, reports delivery issues, submits proof of delivery |
| **Customer** | Own shipments | Creates shipment requests, tracks deliveries, manages addresses, views shipment history, receives notifications |

The dispatch board is designed for the dispatcher first. Drivers mostly use a phone; everyone else a desktop.

### Which role sees which screen today
| Role | Screens |
|---|---|
| Super Admin | Companies |
| Company Admin | Orders, dispatch board, people |
| Operations Manager | Dispatch board, orders. The first screen is **Today** (A1, section 8.4) with what needs someone now, so it does not match the Dispatcher's |
| Dispatcher | Dispatch board, orders |
| Warehouse Manager | Warehouse (section 8.13), Load, and Orders to read only |
| Driver | **My day** (A13, section 8.9): start the drive, deliver with proof, report a problem, share their location. Orders they carry, to read |
| Customer | My deliveries (section 8.14), and Orders linked to their account: request, change or cancel while waiting |

### What many companies means for the build
- Every company record (orders, drivers, vehicles, warehouses, customers) carries its company. The API takes the company from the signed-in user, never from the request, and the database enforces the same rule a second time with row-level security.
- **Built:** the API works through a database login that can only see one company's rows. Tests confirm that one company cannot read or change another's people, even when a query forgets to ask.
- A closed account, a closed company or an ended subscription stops working at the next click, not at the next sign-in.
- Role checks happen in the API. Hiding a button is only a convenience.
- Super Admin works in a separate area and does not appear inside a company's staff list.

### Shipment life cycle
`Draft > Confirmed > Assigned > Picked up > In transit > Out for delivery > Delivered`
Side states: `On hold`, `Failed attempt`, `Returned`, `Cancelled`.

**Built in Phase 2:** `Waiting > Assigned > On the road > Delivered`, with `On hold` and `Cancelled`. A failed attempt is an order on hold with the driver's reason. Where the goods of an order stand in the building is kept with its packages (section 8.13), so the order itself needs no further states. Which role may take which step is one table in `shared/orders.ts`; the API enforces it and the page draws its buttons from it. If two people change an order at once, the second is told and nothing is overwritten.

### First version
Companies, sign-in and the seven roles, orders, dispatch board, live map with simulated vehicles, route planning, load planner, drivers and vehicles, exceptions, public tracking, small public site.

### Later
Card payment of subscriptions, reports beyond the basics, dedicated GPS devices.

The duties in the role table are all in scope. The phases in section 11 say when each arrives.

---

## 4. Tech stack (approved 26 December 2026)

Versions are the current stable releases, checked on the npm registry and container registries on 26 December 2026. They are pinned exactly. A package is installed only in the phase that first needs it, so Phase 1 has React, Vite, TypeScript, Motion, React Aria and the font. The font package is one release behind on purpose: the newest was less than a day old, and pnpm blocks releases that fresh as a safety measure.

### Front-end
| Choice | Version | Why this one |
|---|---|---|
| React | 19.3.1 | Motion, React Aria and TanStack all support it first-class |
| TypeScript | 7.1.2 | Types shared between front-end and API |
| Vite | 8.4.6 | Fast rebuilds, simple static output that any container can serve |
| TanStack Router | 1.172.1 | Typed routes and per-route code splitting, which keeps Three.js and the map out of pages that do not use them |
| TanStack Query | 5.109.0 | Server data, caching, optimistic updates with rollback for drag and drop |
| React Aria Components | 1.23.0 | Unstyled and accessible. Also covers tables, column resizing, long lists and keyboard drag and drop, so no separate table library |
| Plain CSS with CSS Modules | built into Vite | Our design tokens are CSS variables; no styling library and no default look to remove |
| MapLibre GL | 6.23.1 | Open-source map, no API key |
| Motion, GSAP, anime.js, Lenis, Three.js | see section 7 | Required by rule 6 |

### Back-end
| Choice | Version | Why this one |
|---|---|---|
| Node.js | 26 LTS (26.15.1) | One language across the project |
| Fastify | 5.12.10 | Small, fast, built-in schema validation |
| Zod | 4.6.7 | One schema validates forms and API |
| Drizzle ORM | 0.45.4 | Close to SQL, which spatial queries need. Database changes are plain SQL files in `api/migrations/`, run once each at start |
| PostgreSQL + PostGIS | 18 + 3.6 | Orders and map geometry in one database |
| Better Auth | 1.7.32 | Self-hosted sign-in and roles; its supported range includes this Drizzle version |
| Asking every 5 seconds | built in | Vehicle positions need no open connection yet: each request brings only what is new. Server-Sent Events when many people watch at once |

### Maps and routing, all in containers
| Choice | Version | Why this one |
|---|---|---|
| Overture Maps data | release 2026-12-16 | OpenStreetMap roads, coast, parks and metro of Dubai as two files we serve ourselves (0.5 MB and 1 MB zipped), so no map server and no outside service. PMTiles only if we add a larger region |
| OSRM (later) | 26.11.0 | Road distances and travel times, once orders have an exact address. Until then `shared/drive.json` holds them for the 18 areas (section 8.11) |
| VROOM (later) | 1.15.0 | Spreads many stops over many vehicles. The order for one driver is found by the app itself (section 8.11) |

### Quality
Node's built-in test runner for logic, Playwright 1.66.1 for mouse and keyboard flows, Biome 2.6.12 for lint and formatting, pnpm 12.31.0.

### Left out by the ponytail rule
| Left out | Used instead | Add it when |
|---|---|---|
| Tailwind | Plain CSS variables and CSS Modules | Not planned |
| TanStack Table and Virtual | React Aria's table and virtualizer | The orders table proves too slow or limited |
| Zustand | React state and context | Shared state becomes hard to follow |
| Vitest | Node's test runner | Component tests are needed |
| Separate packages in a monorepo | One `package.json`, three folders | Never, for this size |

### Considered and not chosen
- **Next.js 16.** Strong for content sites. Most of this product sits behind a sign-in and runs in the browser (map, boards, 3D), so server rendering adds complexity for little gain. If the public site becomes large and search ranking matters, this is the choice to revisit.
- **React Three Fiber.** We have one 3D scene, reused in two places, and maybe a second later. Plain Three.js behind one small React wrapper is lighter and lets us control exactly when a frame is drawn.
- **Prisma 8.** Better Auth 1.7.32 lists support up to Prisma 7.
- **Redis or Valkey.** Postgres can publish live updates for one API container. Add one only when a second API container is needed.
- **Public OpenFreeMap server.** Free for commercial use, but offers no uptime guarantee and sits outside our Docker setup.

---

## 5. Docker environment

### Containers
| Service | Image | Runs in |
|---|---|---|
| `web` | `node:26-bookworm-slim`, Vite dev server | development |
| `api` | `node:26-bookworm-slim` | from Phase 2, both |
| `db` | `postgis/postgis:18-3.6` | from Phase 2, both |
| `site` | `caddy:2-alpine`, serves the built site and passes `/api` on, with its own certificate | production |
| `backup` | same image as `db`, one copy of the database a day | production |
| `osrm` | `ghcr.io/project-osrm/osrm-backend:26.11.0-debian` | from Phase 4 |
| `vroom` | `ghcr.io/vroom-project/vroom-docker:v1.15.0` | from Phase 4 |
| `tools` | same image as `web`, for installing packages, lint, tests, migrations | on demand |
| `e2e` | `mcr.microsoft.com/playwright:v1.66.1-noble`, real browser tests of the mouse and keyboard | on demand |

### How it works on a Windows drive
Docker's documentation says Linux containers receive file-change events only when the files live in the Linux file system, and that mounting a Windows drive is slower. The project must stay on `E:`, so:

- Use **Compose Watch**: `docker compose up --watch` copies changed files into the container, and hot reload works without slow polling.
- `node_modules` stays inside the container and is never synced.
- Watch copies in one direction only. Adding a package therefore goes through the `tools` service, which writes the updated lock file back to `E:`.
- A `.gitattributes` file forces LF line endings, because Windows line endings break shell scripts inside Linux containers.

### Commands
```
copy .env.example .env                          once, before the first start; then fill in the passwords as the file says
docker compose up --watch --build               start, then open http://localhost:5173
docker compose down                             stop; add -v to also empty the database
docker compose run --rm tools pnpm test         test the planning rules, the API and the separation of companies
docker compose run --rm tools pnpm check        check types and code style
docker compose run --rm --build e2e             test mouse and keyboard in a real browser
docker compose run --rm tools pnpm add -E <package>
```

### Online, on Vercel
**https://mokraizem-logestics.vercel.app** (project `mokraizem-logestics`, linked to the GitHub repository). Every push to `main` goes online by itself after one to three minutes, database changes included.

- `vercel.json`: the finished site comes from Vercel's network; `/api` runs the `server` stage of our own `Dockerfile`, in Frankfurt. Same security headers as in `Caddyfile`.
- **Database:** Neon (PostgreSQL), free plan, in Frankfurt, made in the project under Storage. Vercel gives its address to the server by itself. Our tables use nothing of PostGIS yet, so it is not switched on there.
- **Settings** are on Vercel under Settings, Environment Variables: `APP_DB_PASSWORD`, `AUTH_SECRET`, `APP_URL`, `PORT`, `PGSSLMODE`, `DEMO_PASSWORD`, `DEMO_TIME`, `DEMO_COPY`. With `DEMO_COPY` the server makes up no accounts or orders of its own, except the five example companies (8.24); it only moves the demo orders to today.
- **Data and accounts** were copied from the PC once, on 27 December 2026. Since then they are two separate databases. The script for that copy is gone on purpose: running it again would replace everything saved online and bring back old passwords.
- **Backup:** once a day, between 02:00 and 03:00 in Dubai, Vercel calls `/api/backup` with a secret (`CRON_SECRET`). The server writes the whole database to the private store `dawnhaul-backups` on Vercel (Storage), one file a day, deleted by itself after 14 days. Neon can also go back up to 6 hours by itself on the free plan. To bring a copy back (replaces everything saved since): download the file from Vercel, put it in the project folder as `backup.dump`, and with the app running:

```
docker compose cp backup.dump db:/tmp/backup.dump
docker compose exec db bash -c 'read -rsp "DATABASE_URL_UNPOOLED: " to; pg_restore --clean --if-exists --no-owner --single-transaction -d "$to" /tmp/backup.dump'
```

- After about five minutes without visitors the server sleeps; the next visit waits a few seconds. Simulated vehicles only drive while it is awake.
- Vercel's free plan is for personal, non-commercial use. Paying customers need the Pro plan, or our own server as below.

### On a real server
`compose.production.yaml` is separate from the development setup: finished site behind Caddy, only ports 80 and 443 open, no demo data, no simulated vehicles. Needed: a Linux server with Docker, and a web address that points to it. In the project folder on the server, make a file `.env.production` with these four lines. Git ignores it. `openssl rand -hex 32` makes a good secret for each of the last three.

```
DOMAIN=app.example.com
DB_PASSWORD=
APP_DB_PASSWORD=
AUTH_SECRET=
```

Then:

```
docker compose -f compose.production.yaml --env-file .env.production up -d --build
docker compose -f compose.production.yaml --env-file .env.production exec api node api/first-admin.ts "Full name" name@company.com
```

- The second command makes the first Super Admin and shows a random password once. It refuses when there is one already.
- Caddy gets and renews the certificate for the address by itself.
- A new version: get the new files, then run the first command again. Database changes run at the start.
- **Backups** are in `backups/`, one a day, kept for 14 days. They sit on the same server, so copy that folder to another place too. To bring one back (replaces everything saved since):

```
docker compose -f compose.production.yaml --env-file .env.production stop api
docker compose -f compose.production.yaml --env-file .env.production exec -T db pg_restore -U owner -d logistics --clean --if-exists < backups/2027-01-31.dump
docker compose -f compose.production.yaml --env-file .env.production start api
```

- Checked on 26 December 2026 on a test machine at `https://localhost`: sign-in, 15 of the pages under the security headers (not Today, My day and My deliveries), slowing down of wrong passwords, a backup and bringing it back. Not checked: a real address with a public certificate.

### Demo accounts
**On the owner's PC** the accounts come from `accounts.txt` in the project folder: one Super Admin and five accounts for each other role, with easy emails and passwords. Git ignores that file, and the passwords stand nowhere else. The 30 below the Super Admin belong to one company, Marsa Road Delivery, so the roles can be tried together. An empty database is filled from it with five vehicles, two spares, fifteen addresses, today's orders in every stage (a random number each time) and three months of finished ones (`api/accounts.ts`). To change accounts, edit the file and empty the app again:

```
docker compose down -v
docker compose up --build --watch
```

`down -v` deletes everything saved in the app, also what was typed in by hand.

**Without `accounts.txt`**, as in the automated tests, an empty database gets the accounts below when `DEMO_PASSWORD` is set. They all use that password.

| Role | Email |
|---|---|
| Super Admin | super@demo.test |
| Company Admin | company@quoz.test |
| Operations Manager | operations@quoz.test |
| Dispatcher | dispatcher@quoz.test |
| Warehouse Manager | warehouse@quoz.test |
| Driver | driver@quoz.test |
| Customer | customer@quoz.test |
| Company Admin of a second company | company@creek.test |
| Company Admin whose subscription ended | company@mina.test |

The browser tests use this same database and leave one closed test person and a few test orders behind each time.

**Demo clock.** `DEMO_TIME` (10:40 when it is not set) fixes the time of day while the demo accounts are on, so the board always has something to show. Set it to nothing in `.env` (`DEMO_TIME=`) for the real Dubai time. The demo orders move to today each time the API starts.

### Rules
Multi-stage builds, non-root user, health checks on every service, exact image versions, secrets only in `.env` (ignored by git, with a committed `.env.example`), database in a named volume.

### Planned folders
```
Logistics System/
  plan.md  package.json  compose.yaml  Dockerfile
  .env.example  .gitignore  .gitattributes  .dockerignore
  web/       routes, shared components, tokens.css, motion clock, 3D scenes
  api/       server, database schema, vehicle simulator script
  shared/    schemas used by both
```
`e2e/` holds the browser tests. The folders for Caddy and map data are added in the phase that needs them.

---

## 6. Design system

### 6.0 What Apple currently says
The latest version is the **27 generation**: Liquid Glass, introduced in 2025 and refined at WWDC in June 2026. Design kits for iOS, iPadOS and macOS 27 were released on 23 June 2026, and the Layout guidelines were last revised on 9 September 2026.

| Apple's guidance | What we do |
|---|---|
| Liquid Glass is for controls and navigation. "Don't use Liquid Glass in the content layer." | Glass only on the sidebar, toolbar, menus and popovers. **Cards are never glass.** |
| Use glass sparingly | At most three glass surfaces visible at once |
| Concentric shapes: inner radius = parent radius minus padding | Radii are calculated from the parent, never picked by eye |
| Mini, small and medium controls on macOS are rounded rectangles; large ones are capsules | Same rule. Capsules are the exception, not the default |
| A box uses a visible border **or** a background color | A card gets one of them, not both, and no shadow |
| Avoid nested boxes; use padding and alignment for subgroups | No card inside a card |
| Keep a box small relative to its container | Tables, maps and boards sit directly on the page, not in a card |
| Express hierarchy with layout and grouping, not decoration | Space first, separator second, box last |
| macOS 27: sidebars reach the window edge; a uniform toolbar with a hard scroll edge where there is free-floating text | Same for our app shell |
| macOS controls: 28 pt default, 20 pt minimum. About 12 pt around bezeled controls, 24 pt around unbezeled ones | Used directly for control size and spacing |
| Avoid motion on frequent interactions; let people cancel it; make it optional | Basis of section 7 |
| Drag and drop: drag image after about 3 pt, show valid targets, allow undo, offer another way | Basis of section 8 |

**Important:** Apple does not publish one official card radius or a full web spacing scale. The numbers in 6.2 to 6.4 are ours, derived from the rules above. We follow the system's logic and do not copy Apple's product look, icons or fonts.

### 6.1 Visual direction (proposal)
The look comes from the paperwork and signage of transport:

- **Color from multipart waybills.** Consignment notes are printed as stacked copies in white, yellow, pink and blue. Those copy colors become the shipment stage colors. Everything else is neutral, so color on screen always means something.
- **Type from road signs.** Overpass is an open-source family inspired by Highway Gothic, the lettering of US road signs. It has a variable weight, suits numbers and place names, and may be shipped with the site.
- **Why not Apple's San Francisco font?** The license quoted on Apple's developer forum limits it to mock-ups of interfaces for Apple software. Using the system font instead would show a different typeface on Windows than on a Mac.
- **Arabic uses Readex Pro.** Compared on screen with Noto Kufi, Cairo and IBM Plex Sans Arabic, its weight and proportions sit closest to Overpass. Browsers download it only when Arabic text appears.
- **No mirroring.** The layout, the timeline and the trucks stay left to right in Arabic too (the owner, 26 December 2026). Arabic sentences still read correctly inside it.

Working colors, contrast calculated; the source of truth is `web/tokens.css`:

| Role | Light | Dark |
|---|---|---|
| Page ground | `#ECEDEE` | `#1B1C1E` |
| Surface | `#FFFFFF` | `#28292C` |
| Main text | `#1C1D1F` (14.4:1 on ground) | `#F1F1F2` (15.1:1) |
| Secondary text | `#55585D` (6.1:1 on ground) | `#A9ACB2` (6.4:1 on surface) |
| Action, stamp-ink blue | `#1C4FA8` (7.7:1 with white) | `#8DB4F5` (6.9:1 on surface) |
| Problem | `#B3261E` (6.5:1 on surface) | `#FF9D94` |
| Stage: confirmed and assigned, yellow copy | `#F6E27A` | `#5C4F17` |
| Stage: moving, blue copy | `#BFD9EE` | `#27465E` |
| Stage: delivered, green | `#C3E0C4` | `#2C4B34` |
| Stage: held or failed, pink copy | `#F3BFCB` | `#63323F` |

Stages always carry a text label and a distinct shape as well, never color alone. Light is the default; dark follows the system setting because dispatch rooms run at night.

### 6.2 Spacing
Base 4. Steps: `4, 8, 12, 16, 20, 24, 32, 48, 64, 96`.
- 8 inside a control group, 12 between bezeled controls, 24 between unbezeled controls.
- 12 card padding when dense, 20 when it holds reading content.
- 32 between groups, 64 or more between public-site sections. Spacing varies on purpose to show what belongs together.

### 6.3 Corners
| Level | Radius |
|---|---|
| Panel or sheet | 28 |
| Card on a page | 20 |
| Anything inside | parent radius minus parent padding, minimum 6 |
| Small and medium control | 8, or concentric when near a corner |
| Large control | capsule |

Example: a card at 20 with padding 12 gives inner corners of 8. In CSS: `max(6px, calc(var(--parent-radius) - var(--parent-padding)))`.

### 6.4 Borders and depth
- Separators: 1px, main text color at 12% opacity. Between rows and groups, not around everything.
- White card on grey ground: no border. White card on white ground: 1px border.
- Shadow only on things that truly float: a dragged item, a menu, a sheet.
- With "increase contrast", separators become solid and glass gains a border. With "reduce transparency", glass becomes opaque.

### 6.5 Text sizes
Based on Apple's macOS styles (body 13/16, title 3 15/20, title 2 17/22, title 1 22/26, large title 26/32).
- Dense tables 13/18. Reading text 15/22. Nothing below 11.
- Public site adds two display sizes, 40/44 and 64/66.
- Numbers use tabular figures so columns align. Sentence case everywhere. Text scales to 200%.

---

## 7. Animation libraries

### 7.1 One job each
anime.js, Motion and GSAP can all animate the same element, and two libraries writing one `transform` will fight. So each has its own territory:

| Library | Version, license | Its job here | Never used for |
|---|---|---|---|
| **Lenis** | 1.3.32, MIT | Smooth scrolling of long pages: public site, tracking page, reports | Tables, boards, maps, side panels; these keep native scrolling |
| **GSAP** | 3.15.1, free GSAP license | Anything tied to scroll position, and long multi-step sequences: ScrollTrigger, MotionPath | Mounting, unmounting or reordering React components |
| **Motion** | 15.0.4, MIT | Interface state: panels opening, cards changing column, list reorder, dragging on boards and lists, including the time marker, press feedback | Scroll stories, SVG drawing |
| **anime.js** | 5.1.0, MIT | SVG: drawing route lines, moving a marker along a path, changing stage symbols, chart transitions, and playing time forward | React layout, page scroll |
| **Three.js** | 0.188.0 (r188), MIT | Real 3D: the city on the sign-in page (built), then truck loading, public opening, later the warehouse | Decoration behind content |

**Reading of rule 6:** all five are used across the product, and every section has a deliberate choice. We do not force all five into every section, because that would break both "optimized" and "no slop".

### 7.2 Hard rules
1. **One element, one owner.** Each animated element belongs to one library. If two effects are needed, nest two elements.
2. **One clock.** GSAP's ticker drives Lenis (`autoRaf` off), as Lenis documents. anime.js has `useDefaultMainLoop = false` and `engine.update()`, so it joins the same ticker. **Tested on 26 December 2026:** GSAP's ticker drove Lenis and anime.js together correctly. The code is in `web/site/scroll.ts`. Motion keeps its own loop because it can hand work to the browser compositor.
3. **Only `transform` and `opacity`** for anything moving often. Never animate width, height, blur or CSS variables. Large layout changes go through Motion's layout feature.
4. **Tables are the exception for dragging.** Rows dragged out of a table use React Aria, which includes the keyboard path.
5. **Clean up.** GSAP through `useGSAP` with a scope, and `contextSafe` for handlers. anime.js through `createScope().revert()`. Three.js by disposing geometries, materials, textures and render targets.
6. **Reduced motion.** Lenis handles it by default. GSAP uses `matchMedia`, Motion uses `MotionConfig`, anime.js uses scope media queries, Three.js shows a still frame.
7. **Frequent actions feel instant.** Selecting a row or opening a menu does not wait for animation. Every animation can be interrupted.
8. **No bounce.** Durations: 120 ms feedback, 200 ms small change, 320 ms panel, up to 600 ms for a one-time moment.

### 7.3 Loading cost
Measured on 26 December 2026 by bundling each published package with esbuild, minified and gzipped, without React:

| Import | Size | When it loads |
|---|---|---|
| Motion via `LazyMotion` and `m` | 5 KB first, 53 KB in total | first part at start, rest after first paint |
| GSAP core + ScrollTrigger | 45 KB | scrolling pages only |
| GSAP core + ScrollTrigger + Draggable + MotionPath | 65 KB | for comparison; Draggable is not needed |
| anime.js animate, timeline, SVG, text | 25 KB | pages with SVG animation |
| anime.js Draggable | 22 KB, partly shared with the row above | not used; Motion already handles dragging |
| Lenis | 7 KB | scrolling pages only |
| Three.js, WebGL renderer | 137 KB | when a 3D scene is about to be visible |
| Three.js, WebGPU renderer | 230 KB | not used in version one |
| MapLibre | 263 KB, plus 0.5 MB of map data | live map only |

We start with the WebGL renderer: it is about 93 KB smaller, and our scenes are simple.

### 7.4 Three.js rules
Draw a frame only when something changes. One instanced mesh for repeated boxes. Pixel ratio capped at 2. Stop when off-screen or the tab is hidden. At most one 3D canvas alive at a time. Every 3D view has a table equivalent, and falls back to it if WebGL is missing.

### 7.5 License note
GSAP is free for commercial use. Its license forbids using it inside a tool that lets people build animations without code in competition with Webflow. This project does nothing like that.

---

## 8. Sections and mouse interactions

**Rules for all sections**
- Each interaction does a job. A hover reveals information or shows what a click will do.
- Double click is always a shortcut; the same action is also available by single click or menu.
- Every drag also has a menu command ("Assign to...", "Move to...") and works by keyboard.
- Every drop can be undone, and rejected drops say why.
- Right click opens the same menu as the "More" button.

### 8.1 Public site
| Section | Purpose | Click | Hover | Double click | Drag | Libraries |
|---|---|---|---|---|---|---|
| P1 Opening | Show the real product idea: one trailer being loaded | Pick a box to see its shipment | Box shows destination and weight | Reset the view | Turn the trailer; move a box and see the load balance change | Three.js, Motion |
| P2 A shipment's day | Follow one parcel from order to door | Jump to a stage | Stage shows time and who handled it | Replay the stage | Drag the parcel along the route line | GSAP + Lenis, anime.js for the line |
| P3 Coverage | Where we deliver and how fast | Choose an area | Area shows delivery time | Zoom to area | Move the map; drag a pin to test an address | MapLibre, anime.js |
| P4 Track a shipment | Get an answer in one step | Open the result | Event shows exact time and place | Copy the tracking number | Drag the time scrubber through the journey | anime.js, Motion |
| P5 Request a delivery | Short form with live estimate | Choose size and time | Size compares to a familiar object | Fill with the last address | Drag pickup and drop-off to swap them; drag stops to reorder | Motion |
| P6 Contact (built, 8.21) | Reach a person | Open contact options | Depot shows opening hours | Copy the phone number or address | Drag the day slider to see opening hours | Motion |

P1 loads as a still image first, then becomes interactive, so the page is fast. **What of this is built, and how, is in section 8.15.**

### 8.2 The system
| Section | Purpose | Click | Hover | Double click | Drag | Libraries |
|---|---|---|---|---|---|---|
| A0 Sign in (the main page until the public site exists) | Get in, and see what the product does | Sign in; press the van to drive to night or day; click a building to send it a delivery | A building lights up in the color of an assigned order | Turn the city back to the front | Drag the van to choose the hour; drag the city or scroll to go all the way around it | Three.js for the city, Motion for the van, sun and moon |
| A1 Today | "What needs me now?" A ranked list of problems, then today's timeline | Open the problem beside the list | Show affected orders on the timeline | Open the full order | Drag a problem to a person; drag the time cursor | Motion, anime.js |
| A2 Orders (built) | Find and open any order | Open beside the list; sort; filter by stage at the port | Row lights up; later, preview route and last event | Later: edit the cell in place | Resize columns; drag a row to a driver or to nobody, with undo | React Aria for the drag, Motion for the panel |
| A3 Order detail (built, map and documents later) | Whole story of one order | Take the next step, edit, call the customer; later, expand an event | Later: event highlights its point on the map | Later: edit a field | Later: reorder stops; drop files as documents | Motion now; anime.js and Lenis later |
| A4 Dispatch board | Drivers as rows, hours as columns, map below | Select a job; pick a driver or an hour | Show travel time, conflicts and the driver's route | Open the job; fit a driver's shift to the screen | Move a job between drivers or times, or onto a van; stretch its end; drag the time; resize the map | Motion, anime.js |
| A5 Live map | Where everything is | Follow a vehicle | Speed, next stop, arrival time | Zoom to the vehicle | Draw an area to select; drop an order on a vehicle; scrub back in time | MapLibre, anime.js, Motion |
| A6 Route planner | Better stop order | Select a stop | Show the detour cost | Lock a stop in place | Reorder stops, bring in a waiting order, hand a stop to another driver. (Pulling the route line through another point needs OSRM, later) | MapLibre, anime.js, Motion |
| A7 Load planner | Fit goods in the vehicle, last out first in | Select a box | Order, weight, stop number | Rotate the box | Place boxes in 3D; turn the view | Three.js, Motion |
| A8 and A9 Fleet and drivers (built, one page) | Who drives what, when, and what is in the workshop | Open a vehicle or a driver; click a day to give it off | The van moves; a shift shows its hours | On a shift: open the driver | Drag a vehicle to a driver, the yard or the workshop, or swap two, with undo; stretch or move a shift, with undo | React Aria for the drag |
| A10 Problems (built) | Who takes care of what goes wrong today | Open the order; take the suggested fix; take the problem | Lights the card and its van | Same as click | Drag a problem to a colleague or back to New, with undo | React Aria for the drag, Motion for the vans |
| A14 Reports | Service level, delay causes (section 8.16) | Filter by a mark | Exact values | Open the underlying orders | Select a time range on the chart | anime.js, Motion |
| A11 Warehouse (built) | What comes in, what goes out, what is in stock | Open a package | Show what it is and how many; light it up in the list and the hall | Send it one step on | Move packages between trucks, docks, shelves and warehouses, with undo; turn the view | Three.js for the hall, Motion for the panel |
| A12 My shipments (Customer), built, section 8.14 | Request, track, look back | Open a shipment | Show the last event | Repeat a past shipment | Drag an address onto pickup or drop-off | Motion, anime.js, Lenis |
| A13 My day (Driver) (built) | Next stop first | Open a stop; flash the lights with the wheel | Show the goods of a stop | Open directions | Turn the wheel; sign; drop a photo as proof | Motion |
| A16 Companies (Super Admin) | Companies and their subscriptions | Open a company to edit it | Row lights up | Same as click | Drag a company to another plan, with undo | React Aria for the drag, Motion for the panel |
| A17 People (Company Admin) | Who works here, and as what | Open a person to edit them | Row lights up | Same as click | Drag a person to another role, with undo | React Aria for the drag, Motion for the panel |
| A15 Settings | Depot, traffic, working hours, password (section 8.17) | Change a setting | Show who is affected | Open the hours to type them | Drag the depot over the map, pull the hours and the traffic | MapLibre, CSS |

A11 to A13 and A16 come from the seven roles and are a first proposal, refined when their phase starts. The driver phone view uses large buttons and no required gestures, with controls of at least 44 px.

### 8.3 The dispatch board as built
Orders are drawn as waybill slips with a tear-off stub, in the color of their stage. The line before a slip is the drive to it.

| Mouse | Result |
|---|---|
| Drag a slip to a driver or another time | Plans it in 15-minute steps; the target shows where it lands, or why it cannot |
| Drag to the waiting list | Takes it off the driver |
| Drag the right end | Changes the time at the door |
| Hover | Shows goods, expected time, drive and conflicts, and shades the expected window on the board |
| Click, Ctrl or Shift click | Selects one or several; several move together |
| Double click | Opens the order beside the board |
| Right click, or "Move order" | Menu with drivers and their first free time |
| Drag a slip onto a van, on the map or in the list beside it | Plans it at that driver's first free time, or says why it does not fit |
| Drag the time marker, or click an hour | Vans move to where they will be at that time; double click returns to now |
| "Play the day" | Runs the day forward from the shown time |
| Hover or click a driver | Draws the route on the map, stop by stop; click keeps it |
| Double click a driver | Fits that shift to the screen |
| Ctrl and wheel, or the plus and minus buttons | Shows more or fewer hours, keeping the hour under the pointer in place |
| Drag the edge of the map; double click it | Resizes the map; folds it away |

Each driver has a drawing of the vehicle, filled with that day's goods in stage colors and drawn to its weight limit. While a slip is dragged, every driver shows the first free time or "Does not fit", and the vehicle under the pointer shows how full it would be. A newly assigned slip gets its stage stamped on the stub.

The map is a sketch from real coordinates of 18 Dubai areas with a rough coastline, not a road map. The live map (8.5) has the real roads. On phones the map is hidden.


By keyboard: Enter opens, Space selects, Shift and arrows move, Ctrl+Z undoes, Escape cancels.
**Refused:** overlap, overweight, outside working hours, time already passed, order on hold, on the road or delivered. **Allowed with a warning:** too little driving time, outside the time the customer expects.

**Saved plan (Phase 3).** The board shows the saved orders of one day, chosen by date. A change shows at once, is saved for everyone, and is written in the order's history. If someone else changed the same order first, nothing is overwritten and the board says so. Colleagues see a change within 15 seconds. The server repeats every check, so a plan that breaks a "refused" rule can never be saved. A driver needs a vehicle, set in People with its weight limit and working hours. Assigning from the orders list picks the first free time.

Limits for now: Undo covers your own changes since you opened the page, and drive times count from area to area (section 8.11).

### 8.4 Today as built (Phase 3)
Left: orders that need someone, worst first: late, not started on time, on hold, left over from earlier days, without a driver, and planned with a conflict. Right: every driver, what they are doing, and their day as a line of stops.

| Mouse | Result |
|---|---|
| Hover an order or a stop | Lights the same order on both sides; for an order without a driver, every driver who can take it shows the first free time |
| Click | Opens the order beside the day |
| Double click | Opens the full page of the order |
| Drag an order to a driver | Plans it at the first free time, or says why it does not fit; Undo takes it back |
| Click a dashed free time | Assigns the order there |
| Drag the time marker, or click an hour | Shows what each driver will be doing then; double click returns to now |

By keyboard: arrows move in the list, Enter opens, and the drag button of an order starts a move that the arrows and Enter finish. The time marker moves with the arrow keys.

An order that someone takes care of says who (see 8.8). Later: a warning here when goods of today are not in the warehouse yet; the Warehouse page already shows it.

### 8.5 The live map as built (Phase 3)
Real streets of Dubai, light and dark, with every vehicle where it was a few seconds ago, every order at its area in the color of its stage, and the waiting orders beside it.

| Mouse | Result |
|---|---|
| Hover a vehicle, in the list or on the map | Shows driver, next stop, minutes to arrival and speed; draws the road to that stop and the way already driven |
| Click it | The map follows it |
| Double click it | Follows from close by in 3D, with the road ahead pointing up |
| Drag the map | Stops following |
| Drag one or more waiting orders onto a vehicle, on the map or in the list | Plans them at the first free time, or says why not, with Undo |
| Shift and drag on the map | Selects the waiting orders of that area, ready to drag together |
| Click an order on the map; double click it | Opens it beside the map; opens its full page |
| Drag the time bar | Looks back up to an hour; double click returns to live |
| Wheel, plus, minus, "Whole city" | Zoom |

By keyboard: the lists work with arrows and Enter, and drag and drop works with Enter on the drag button. Only the Company Admin, Operations Manager and Dispatcher see positions.

**Simulated vehicles.** While the demo accounts are on, each driver with an order on the road drives real roads to it, waits three minutes at the door, and then starts the same trip again until someone marks the order delivered. The map says "Simulated vehicles". Positions are kept for two hours. Real positions come from the driver's phone (section 8.9); such a driver is not simulated while they arrive.

**Limits for now:** one point per area, because orders have no exact map position yet, and turn restrictions are not in the routes. Both come with OSRM, once orders have exact addresses. The planned day on the board still uses its own sketch map. Updating the map data: three small scripts kept outside the repository, ask Claude.

**App style, 26 December 2026:** the top bar is the same blue motorway sign as the sign-in page; an opened order is a waybill with a tear-off edge, a stamped stage and its number as a Code 39 barcode (read back correctly by a barcode reader); companies and people are slips in trays; pages drive in from the right. Every page is a place in the same city, see 8.7.

### 8.6 Signature moments
Only four places get a memorable animation; the rest stays quiet:
0. **A0, built:** a 3D Dubai behind the sign-in sign. The van sets the hour: over six seconds the sun sets, windows and headlights come on, and a moon rises; back again brings the sun up. Deliveries use the real stage colors: yellow assigned, blue on the road, green delivered.
1. **P1 / A7:** the trailer you can load yourself. The public opening uses the same 3D scene as the real tool.
2. **P2:** the waybill travels with the parcel, and its colored copies separate at each handover.
3. **A6:** after optimization, the old route redraws into the new one, so the saving is visible.

### 8.7 One city, a different place on every page (built 26 December 2026)
The owner asked for the main page's idea on every page, each in its own way. The rule: **every page is a place in the same Dubai, and what is drawn there is real data and a control.** Light is day with a sun, dark is night with a moon and lit windows.

| Page | The place | What it shows | With the mouse |
|---|---|---|---|
| Main page | The whole city in 3D | Big wheel, dhows and a container ship on the Gulf, balloon, plane, birds, metro and its golden station, tower crane, container crane, road lamps, clouds; warning lights and headlights at night | Click a building for a delivery, the wheel to spin it, the balloon to let it rise; drag to look around; drag the van for the hour |
| Orders | The container port | Every stage is a stack of containers, as high as it has orders; the ship carries all of them | Click a stack to filter, the ship for all; the crane drives there and lowers its hook |
| Today | The sky over the city | The sun stands above the time shown, sets red at 17:45, and the moon follows | Pull the sun to look ahead; double click for now |
| Dispatch board | The road from the depot | The hours are a road and the time is a van with the time on its side | Drag the van along the day |
| Live map | The real city from above | 3,061 real buildings of 45 meters and more, as high as they are, under the same sky | Double click a vehicle to drive behind it |
| Companies | A street with a district for every plan | A company is a tower with one lit window for each person; red when closed or ended; a building site where nobody is yet | Hover lights the tower and its slip; click opens |
| People | A metro line with a station for every role | Everyone waits at their station | Hover or click someone and the train comes to their station |
| Problems | A road with traffic lights | Red over what is new, amber over everyone who has a problem in hand, green over what is solved; every problem is a van in its stage color | Hand a problem over and its van drives to the next light |
| Warehouse | The depot without its roof, in 3D | Every pallet is a package with its count and order number; trucks at the gates hold what comes and goes | Drag packages between trucks, docks and shelves; the forklift carries them |
| Track a delivery | The road from the depot to the door | A road sign for every step with its time; the van stands as far along as the real one | Drive the van back to look at an earlier step; double click it to see the whole way again |
| A delivery's day | The whole city along one road, from sunrise to moonlight | A shop, the warehouse, the dispatcher's room, the motorway under the metro and the customer's house | Scroll, or drag the carton along the bar, to drive through the day |
| My deliveries | The customer's own street | Every saved address is a house; vans stand as far along as they really are | Drag the waiting van onto a house to request a delivery; click a house to change it |
| One order | The road to the customer | The van stands as far along as the order is, a barrier when it is on hold, light in the window when delivered | Click the van to see the drive again |

- **The big sentence on the main page:** "From first light to last delivery." (Arabic: "من أول ضوء إلى آخر توصيلة.") is a real sign in the 3D city (`web/city-sign.ts`): sheet-metal letters with bulbs on a steel frame that stands between the towers, above the blue sign-in sign. The first line is the blue of the arrows, the second the yellow of the cab. As the van drives into the night, the light runs through the letters in reading direction. It is hidden on low screens, where the blue sign needs the room; without WebGL it is plain text.
- **The city goes all the way around:** drag or scroll to go around it, double click to come back to the front. Behind the depot are thirteen more rows of streets with warehouses, parks, pitches, mosques, car parks and two more groups of towers (`web/city-districts.ts`), a promenade along the highway, parcel drones and a helicopter. 230 cars and 56 vans are always on the road, at a calm speed.
- Drawn with SVG and CSS; Three.js is on the main page, the load planner and the warehouse, and MapLibre draws the map. Parts used on several pages are in `web/scene/`, the colors in `web/tokens.css`.
- What a drawing offers is always also in the list, table or slider under it, for keyboard and screen reader.
- With reduced motion, everything stands where it belongs at once.
- Building heights come from Overture Maps (release of 16 December 2026). About one Dubai building in 18 has a height there, so some towers are missing, and the Burj Khalifa is shown too low.

**More detail on the buildings (26 Dec, asked for by the owner):**
- **Skyline of every page** (`web/scene/houses.ts`): four kinds of fronts (windows, glass bands, tall fins, flats with balconies), shaded sides, ledges, tanks, cooling units, masts with a red lamp, shops with awnings, wind towers of the old town, mosques, a tower under construction, palms, and landmarks with their floors and ribs. It is drawn as eleven shapes, fewer than before.
- **Sign-in city:** the same four kinds of fronts in 3D, shops on the street floor, roofs with ledges, masts, tanks and terraces, writing on the ring, shutters and skylights on the depot. After dark the rooms, shops and the writing light up.
- **Company towers, depot and customer's house:** roofs, floors, doors, awnings, plants.
- **Live map:** every real tower has windows, lit here and there after dark.

### 8.8 Problems as built (Phase 3, step 3)
The same problems as on Today, sorted by who takes care of them: New, one list for the signed-in person and for each colleague who plans (Company Admin, Operations Manager, Dispatcher), and Solved today.

- **A problem is what the plan says is wrong**, so it moves to Solved by itself when it is fixed. Dragging it there earlier explains what is still wrong.
- **Suggested fix**, one click: for an order without a driver or time, not started, or planned with a conflict, the first driver who can take it without a warning, with the hour; for an order on hold, release the hold. Late orders and orders left over from an earlier day have no automatic fix: click them to open the order.
- Handing over is saved for everyone, checked against a colleague doing the same at that moment, and written in the order's history. Customers, drivers and the warehouse do not see it.
- By keyboard: the drag button of a card, then arrows and Enter.
- Choices made for the owner, easy to change: the screen is called Problems; all three planning roles see it and can hand problems to each other.
- What a driver reports from the door, such as damaged goods, appears here at once, with the reason.

### 8.9 My day as built (Phase 4, step 1)
The driver's first screen, made for a phone. Its place in the city: the driver's seat. The road sign shows the next stop in both languages, the left dial the real speed while the location is shared, the right dial how much of the day is done.

| Do this | What happens |
|---|---|
| Drag the view | Turns the wheel; it comes back by itself |
| Click the wheel; click the sign | Flashes the lights; shows the next stop |
| Click a stop; double click it | Shows it; opens the directions |
| "Start the drive", then "Deliver" | Asks for the proof, then goes on to the next stop |
| Draw on the yellow sheet | The signature |
| Take a photo, or drop one | Proof, or a picture of the damage |
| "Report a problem" | Five reasons and a remark; the order goes on hold and appears under Problems |

- **Proof:** a driver needs a photo, or a signature with a name. The server refuses a delivery without it. Planners can still mark an order as delivered without proof, for corrections.
- **Photos** are made smaller on the phone (longest side 1280 pixels), which also removes where they were taken, and are kept in the database with the order's history. Staff of the company, the driver and the customer of that order can see them. When there are thousands, move them to file storage.
- **Location** is off until the driver turns it on, is sent about every 3 seconds only while My day is open, and is deleted after about two hours. The screen is kept awake meanwhile. A position that is off by more than 200 m is not sent.
- **Limits of a web page:** a browser stops sending when the phone is locked or another app is in front, for example during navigation. Location and camera need HTTPS, except on `localhost`. Constant tracking would need a phone app: decide later.
- A driver cannot change the order of the stops; the dispatcher's plan counts. Directions open in Google Maps with the address of the stop.
- Without a connection nothing is lost from an open form, but it has to be sent again by hand.

### 8.10 Fleet as built (Phase 4, step 2)
One page for vehicles and drivers, because the question is always who drives what. Its place in the city: the depot yard in Al Quoz. Every vehicle has a door; it stands open with the driver's name while the vehicle is out, and a vehicle in the workshop stands on a lift. Each driver's hours lie under the sky of that day.

- **For** the Company Admin, Operations Manager and Dispatcher. New drivers are still added under People, by the Company Admin; what they drive and when moved from there to here.
- **A vehicle belongs to the company** and has a name, a weight limit and a next service, which shows seven days ahead and turns yellow on the day.
- **Checked by the server:** a vehicle stays with a driver who is on the road or still has orders; a swap is refused when the orders are too heavy; hours cannot leave out a planned order; a day off needs an empty day. The message says what to do first.
- **Days off** count on the board: that day the driver takes no orders.
- When a driver's account is closed or gets another role, the vehicle is free again.
- By keyboard: drag and drop with Enter on the drag button; Enter on a shift opens its time fields.
- Not built: removing a vehicle for good (keep it in the workshop for now), driving licences and other documents, different hours for different weekdays.

### 8.11 Routes as built (Phase 4, step 3)

For the Company Admin, Operations Manager and Dispatcher, at `/routes`. It answers one question: in which order should this driver make the stops?

**Place in the city:** the motorway. Each stop is a blue road sign over the road, in the order of the trip, with the minutes of driving between two signs. Below it is the same route on the real map, turned so that the coast runs along the top and the whole city fits a wide, low map.

| Do this | What happens |
|---|---|
| Click a driver | Their road and map open. A driver whose route can be better says by how much, and the first one shown is the one who can save most |
| Hover a sign or a number on the map | Both light up, and the sign says what detour the stop costs |
| Click a sign | The map flies there |
| Double click a sign, or click its lock | The stop keeps its time in the best order |
| Click an order number | The order opens |
| Drag a sign along the road | New order of stops, with new times |
| Drag a sign onto another driver, or onto the waiting list | The other driver gets it, or it waits again |
| Drag a waiting order onto the road or a driver, or click Add | It joins the route; Add and a drop on a driver find the cheapest place |
| Use the best order | On time first, then least driving with the way back to the depot |
| Click the van | It drives the route |

Everything can be undone, and works with the keyboard. A move that breaks the vehicle's weight, the shift or a day off is refused with the reason, by the same rules as the board.

**Decisions**
- **No OSRM or VROOM yet.** Orders have an area, not an exact address, so there are only 18 places and 306 pairs. Their real distances and times were worked out once from the same roads as the live map and are a file of 11 KB (`shared/drive.json`). OSRM would need several GB on a PC that is low on space, for the same answer. It comes when orders get exact addresses.
- **Traffic is an estimate:** times are the free road times multiplied by 1.4 (`TRAFFIC` in `web/board/plan.ts`), and rounded up to 5 minutes. Correct it once real trips are recorded.
- **The board uses the same times now,** instead of straight lines.
- **The best order** is found in the browser. Up to about eight stops it is surely the best; with more it stops searching after 60,000 steps and is very nearly the best (14 stops took about 55 ms).

**Limits for now:** locks are only for the person planning and are gone after a reload. The search orders the stops of one driver; it does not spread orders over all drivers.

### 8.12 Load planner as built (Phase 4, step 4)

For the Company Admin, Operations Manager, Dispatcher and Warehouse Manager, at `/load`. It answers one question: what goes where in the vehicle, so that every stop finds its goods at the door?

**Place in the city:** the depot's loading dock, in 3D (Three.js). The near walls of the vehicle are left out, so everyone can look in. Every stop has a color and a number, the same in the picture and in the list.

| Do this | What happens |
|---|---|
| Click a vehicle | It stands at the dock with everything it carries that day |
| Hover a piece, or a stop in the list | All pieces of that stop light up, the others fade |
| Click a piece, or its number in the list | It is chosen: turn it, take it out or put it in |
| Double click a piece, or press R | It turns a quarter, and moves over if it has to |
| Drag a piece | It moves to where it fits, also on top of others. Dragged out of the door, it stands on the dock |
| Arrow keys, Delete | The chosen piece moves to the next free place, or comes out |
| Drag beside the vehicle, scroll | Look around it, closer or further away |
| "Show how to load it", or the slider | The pieces go in one by one, in the order people carry them |
| "Pack again", Undo | The computer packs it, or the last change is taken back |

- **How it packs:** the last stop first, as near to the cab as it can; heavy pieces first and never on much lighter ones; a piece needs support under at least 70% of itself; nothing of a later stop may stand in the way of an earlier one. If someone moves a piece so that it does, the list says so. This is a simple method, not a perfect one: it does not try every order, and it does not check the weight on each axle.
- **Sizes:** an order can have the number of pieces and the size of one; a vehicle can have its size inside. Both are optional. Without them the app guesses from the goods and the weight, and says that it guessed.
- **Saved:** nothing is saved until someone moves a piece. From then on the load stays as they left it, and new orders wait on the dock.
- **Decisions by Claude, easy to change:** the four roles above can all change a load; drivers do not see it yet.

### 8.13 Warehouse as built (Phase 4b)

For the Warehouse Manager (their first page), Company Admin and Operations Manager, at `/warehouse`. It answers: what is coming, where is it, and is everything ready that leaves today?

**Place in the city:** the depot without its roof, in 3D (Three.js, `web/warehouse/hall.ts`). Goods arrive on the yellow truck on the left, stand on racks A to F, and leave on the white one on the right. The number of cartons on a pallet follows the count, a yellow label carries the order number, the clock on the wall shows the time of the page, and the tabs above are the company's warehouses, filled as high as their shelves are.

**The way of a package:** on its way, incoming dock, shelf, outgoing dock, in the vehicle, left the building. A package is goods that stay together (a pallet, a crate) with a count. It belongs to an order, or it is stock.

| Do this | What happens |
|---|---|
| Drag a package | Free places turn green; it snaps to a shelf, a dock or a vehicle. Undo takes it back |
| Drag it onto the tab of another warehouse | It goes there: that warehouse expects it, with the usual driving time |
| Double click a package, or press its button in a list | One step on: receive, store on the first free shelf, bring to the dock, load. The forklift carries it along the aisles |
| Hover a package or its row | It lights up in the other one |
| Click a package or its row | Its panel: count, name, expected time, order, places to move to, and its history |
| "Take some for an order" in the panel | That many pieces go from the stock to the outgoing dock for the order |
| Click an order under "Going out today" | The order opens. If its goods are not registered, a button enters them |
| Drag beside the building, scroll | Look around it, closer to what is under the mouse. Double click for the whole hall |
| "Expect a package", "Add warehouse", "Change warehouse" | A form. A warehouse has 1 to 6 racks with 12 shelves each |

- **Rules** (`shared/warehouse.ts`, checked by the API as well): one package on a shelf; only goods on the outgoing dock can be loaded, and only for an order that has a driver; if a colleague moved or counted it a moment before, the second person is told. The database keeps companies apart (`009-warehouse.sql`).
- **With the driver:** when an order goes on the road, its goods in the building leave with it. When the trip fails, they show under "Coming in" as "Coming back" until someone receives them.
- **Counting to zero** takes a package off its shelf. Its history stays.
- **Decisions by Claude, easy to change:** who may enter (the dispatcher does not see this page); only the Company Admin and Operations Manager add or change warehouses; an order can be loaded while some of its goods are missing, the page shows it but does not stop it; double click sends a package one step on instead of editing its count, as the first plan said, because that is done far more often.
- **Not in it:** barcode scanning, weight limits of a shelf, minimum stock with reorder warnings, and expiry dates.

---

### 8.14 My deliveries as built (Phase 5, step 1)

The customer's first page, at `/shipments`. It answers: when is it here, and how do I get the next one?

**Place in the city:** the customer's own street. The depot stands on the left, every saved address is a house, and each van stands as far along the road as the real one is.

- **Request:** drag the waiting van onto a house, double click a house, or press "Request a delivery". From a house, the form already has the address and phone.
- **Follow:** a card for each open delivery says in one sentence what happens next ("At your door in 12 minutes"). While a van is on the road, a small map shows it and the road it still has ahead. Pointing at a card lights up its house.
- **Addresses:** press a house to change it, remove it, or deliver there. An address that is in use but not saved stands there as a pale house; press it to give it a name.
- **Repeat:** "Order again", or a double click on a past delivery, fills in the form for today.
- **News:** found a driver, new time, on the way, delivered, on hold, cancelled, for the last 14 days. What the customer did themselves is not news. The number in the top bar counts what is unread, until "Mark as read".
- **Rules:** a customer sees only their own addresses and orders (row-level security), and the position of a van only while it is carrying something for them.
- **Freshness:** every 5 seconds while something is on the road, otherwise every 20.
- **Libraries:** Motion drags and drives the vans; anime.js moves the van on the map between two reports. Lenis comes with the public site, because this page is short.
- **Chosen by Claude, easy to change:** news appears inside the app only. SMS and WhatsApp need a paid provider. News by e-mail is possible since 8.22, but not built.

### 8.15 The public site as built (Phase 5, step 2)

Two pages that need no account, both linked from the main page. The 3D city with the sign-in stays the main page and is the opening (P1), because the owner shaped it.

**Tracking (`/track`, P4).** Every order has a code such as `7F3A-92C1-B04E`, shown as a link on the order's page for the office and the customer. Whoever has it sees, in one big sentence, when the delivery arrives, and the live map while the van is on its way to them.
- **What stays private:** no name, phone, street, goods, driver or reason for a hold. Only the company, the area, the time window and the steps. The order number is shown, but does not open anything.
- The codes are random (48 bits), not counted up like order numbers, so nobody can guess one. Orders from before got one too (migration 011).

**A delivery's day (`/tour`, P2 and P3).** Scrolling drives one van through one day: sunrise at 05:40, the shop, the warehouse, the dispatcher, the motorway, and the last door at 19:20 under the moon. It is the sentence of the main page, told in full.
- Click a stop to drive there, double click a building to see it again, point at it to see whose work it is, drag the carton to choose the hour.
- Under it, the map says how long a drive takes between any two areas: drag the van or the house, press an area, or choose in the sentence. The times are the ones the planner uses.
- **Libraries:** Lenis smooths the scroll, GSAP ScrollTrigger ties the scene to it, anime.js draws the route, Motion drags the van on the tracking page. GSAP's ticker is the one clock. This page downloads 54 KB of its own, and the map only when someone scrolls near it.
- With reduced motion it is a page of still pictures with the same words.

**Not built, waiting for the owner:** requests without an account (Q12), and contact details (Q13). Nothing is invented in their place.

### 8.16 Reports as built (Phase 6, step 1)

`/reports`, for the Company Admin and the Operations Manager. The Super Admin has the same page with companies in place of drivers, and without single orders or the reasons written on them.

The page is a street in Dubai where **every day is a tower and every delivery a floor**: on time, late, or not delivered. One sentence above it says the result.
- **Every mark is a filter.** Click a tower, drag along the street for several days, press "Late", a driver, an area or a reason, and everything else counts again. Double click goes to the orders behind it, worst first, and each opens. The van parks at the day you point at.
- Keyboard: arrows move along the towers, Shift chooses more days, Escape lets go. The days are also there as a table.
- **What counts:** orders whose day is over. On time means handed over before the end of the promised window. An order that was called off before anything went wrong does not count. Today is left to Today and Problems.
- The three colors were checked for color blindness, and each has its word beside it. anime.js raises the towers, Motion drives the van.
- **Not built:** costs, which are on the Finances page, and export to a file, because nobody asked for it.

### 8.17 Settings as built (Phase 6, step 2)

`/settings`, opened with your own name in the top bar. Everyone asks there for the link that changes their own password (8.25). The Company Admin also settles what every plan follows:
- **Where vehicles start.** Drag the depot over the map of Dubai, press an area, or choose it in the sentence. The minutes on the map are the drive from there, and change while you drag.
- **Traffic**, from empty roads to 150% longer. The slider fills the road with cars, and says at once how many of today's orders would no longer fit their plan.
- **Hours of a new driver**, pulled under the sky of the day, or typed. Drivers who are here already keep theirs.
- **The company's name.**

Each change is saved at once, and all have Undo. The board, the routes, the live map, the problems, the simulated vehicles and the driver's view use these values (migration 012), so another depot changes their driving times the same moment.

**Left out on purpose:** your own zones and price rules, because orders have an area and no price; changing what a role may do, because the owner decides about roles.

### 8.18 Subscriptions as built (Phase 6, step 5)

**`/companies`, for the Super Admin**
- Under the name of each plan stand its price and limits. A click changes them; an empty limit means no limit. Saved in the database (migration 013), never in code.
- **The first numbers are examples** and say so on the page until somebody saves real ones: Trial free with 15 staff, 5 vehicles, 300 orders a month; Standard AED 900 with 50, 20 and 3,000; Premium AED 2,400 without limits.
- Open a company to write down a payment: 1, 3, 6 or 12 months, with the amount filled in from the price. The end date moves with it, counted from today when the subscription had ended. Undo takes the payment back while the end date is still the same.
- The top says what the running subscriptions bring in per month. A company that has more than its plan allows says so.

**Settings, for the Company Admin:** the plan is a **fuel station** with a pump each for staff, vehicles and new orders this month. Its needle shows how much is used, the van drives to the pump you point at, and a click opens the page it is about. Beside it stands the **gatehouse** for the own password: when the link is on its way, the barrier opens and the van drives through (8.25). Everyone without a plan has the gatehouse alone, in the middle of a street that fills the page (the owner asked for both, centered, on 26 December).

**The limits are real.** The server refuses one more staff member, vehicle or order when the plan is full, also when two people try at the same moment. Customers do not count as staff. What a company has already always stays, also on a smaller plan.

**Left out on purpose:** paying by card (Q10), invoices as a document (needs the legal name, address and tax number of whoever runs the platform).

### 8.19 Finances as built (Phase 6, step 6)

`/finances`, for the Company Admin only. The page is the **gold souk**: every customer who has not paid is a shop, with a gold coin for each unpaid delivery (40 at most are drawn).
- **Drag the gold of a shop to the cash box** and everything it owes is marked as paid. A double click on the shop does the same, both have Undo. One click opens its deliveries, where each can be marked alone or get another price. A shop that owes nothing closes its shutter. The cash box shows what was paid last, and takes a payment back.
- **The last six months** as two bars each: what the deliveries are worth, and what was spent. A month opens its costs. Salaries, fuel, repairs, rent, tolls or something else are written down below, and can be removed.
- **What a delivery costs** is one sentence: a price up to some weight, and more for each further 10 kg begun. The scales of the gold trader try it with any weight.

**How the money is counted**
- An order gets its price when it is made and keeps it (migration 014). Another weight gives it the price of that weight. New prices only count for new orders.
- Income is the price of the orders delivered in a month, paid or not. All amounts are whole dirhams without VAT.
- The price is on the order for the office and the customer, also in the form before it is sent. Drivers and the warehouse do not see it.

**The prices, AED 25 up to 50 kg and AED 2 for each further 10 kg, are examples** and say so until somebody saves real ones. The demo costs are examples too.

**Left out on purpose:** paying online (Q10); prices by distance or area, until the owner wants them.

### 8.20 Registering, and day or night everywhere (built 27 December 2026)

Asked for by the owner on 27 December 2026.

- **Register** stands under Sign in on the blue sign. First comes a question with two exits: the customer's shop or the company's depot. A van drives up to the one under the mouse. Then the form that fits the answer. The city stays behind all of it; the big sentence makes room for the taller signs.
- **A customer** gives a name, an email, a password and the company that delivers for them. The list shows only companies that are open and paid.
- **A company** gives its name, phone, trade licence number, tax number (if it has one), area and street of its depot, the hours of its drivers, and its first Company Admin. The area and the hours are used for planning at once (8.17). A Super Admin sees the rest in the panel of the company (migration 015).
- Both are signed in right away. A company starts on the same 30-day trial as one that a Super Admin adds. Nobody has to approve it; a Super Admin can close it. Only these two kinds of accounts can be registered; the server decides the role.
- At most 20 tries an hour from one connection.
- **Day or night:** the road with the van from the main page lies at the foot of every page, a little smaller. The same 9 seconds from end to end, and the screen changes halfway. The map and the 3D rooms are built again in the new light.
- **The maker's sign:** at the right of the main page stands a small road sign with "© 2026 Eng.mokraizem" and three symbols: phone, email and GitHub. Only the name is written out; the rest shows when the mouse is on its symbol.
- `public-accounts.txt` holds the second account of every role but the Super Admin. Since 27 December it is on GitHub, as the owner decided. `accounts.txt` and every `.env` file stay out; a check of all 20 commits of that day found none of them, and no password of an account that is not public.
- `plan.md` is on GitHub without the first name of the owner and without the folder on the PC. The full one is `plan.local.md`, which git ignores.

**Left out on purpose:** checking the licence with the authorities, and approval by a Super Admin.

### 8.21 Dawnhaul, one hour for every page, and contact (built 27 December 2026)

**Name and icon.** Dawnhaul: dawn, and hauling goods. It fits "From first light to last delivery." The icon is a rising sun shaped as a D, and the arrow of the road. It stands in the browser tab, on every top bar, on the sign-in page and on the side of every van (`web/scene/Mark.tsx`). A web search on 27 December found no delivery company with this name; that is not a trademark check.

**The van sets the hour of everything** (asked for by the owner on 27 December). `web/appearance.ts` holds one number from 0 (day) to 1 (night), and the page gets it in whole percents:
- `--night` for everything drawn: skies, sea, sand, buildings, windows, vehicles, containers, shops.
- `--turn` for cards, panels and buttons. It moves in the middle third of the way, so words stay readable.
- `--flip` for ink. It changes at once, half way.
- `--dusk` for the red of the sky at sunset and before the moon.
- **Rule:** never write `light-dark()`. A new color is `color-mix(in srgb, day, night var(--night))`.
- `<Sun />` in `web/scene/Scene.tsx` draws the sun, the moon and the stars of a page. The page only says where they stand.
- The warehouse and the loading dock mix their paint and lamps in `web/scene/hours.ts`; the maps in `web/map/chart.ts`. None of them is built again any more.
- On "A delivery's day" the hours of the story stay with the scrolling; the night of the van lies over them. On Today the sun still stands above the time of the day and turns into the moon in its place.
- Main page: the sun and the moon go down behind the towers of Downtown. The far sea turns into air, so its edge no longer cuts them.

**Contact** (`/contact`). Phone, email and address are signs beside the depot; one click copies. The gate is open at the hours when someone answers, and the clock below it can be dragged. The details are made up and the page says so (`.example` is an ending that can never be a real address).

### 8.22 Emails (built 27 December 2026)
The owner wanted emails only if a free and easy way exists. It does: a normal Gmail account sends them, up to about 500 people a day, without a domain and without paying. Services such as Brevo ask for an own domain first.

- **Their own look (29 December 2026):** the owner uses the same Gmail account for another app, so these letters must be recognised as Dawnhaul at once. On top is the city of the sign-in page at first light, with the letter's title on the blue road sign and the van on the road; under it a card with the app's colors and a blue button, light or dark. The code is `page` in `api/mail.ts`, the pictures are `api/letters/confirm.jpg` and `reset.jpg` (inside the letter, not loaded from a server). Gmail loads no fonts, so the title is part of the picture; the other text is in Overpass only where the mail app allows it, such as Apple Mail. The plain text version stays for mail apps without pictures.
- **Two letters, each in English and Arabic:** confirm your address after registering, and choose a new password. Each link works for one hour, a password link only once.
- **Registering:** the account opens after the link in the letter was opened. Accounts that an admin adds confirm the same way since 8.25. Only the demo accounts do not have to.
- **A forgotten password** (`/forgot`, a link under the sign-in button): the link goes only to an address that was confirmed by email. Demo accounts use addresses that may belong to strangers, so they never get mail. The link of the Super Admin goes to the mailbox the site sends from (8.25). The page never says whether an account exists. A new password signs the person out everywhere else.
- **To turn it on:** turn on 2-Step Verification for the Gmail account, make an app password at https://myaccount.google.com/apppasswords, and put both in `.env` as `MAIL_USER` and `MAIL_PASSWORD`, and in Vercel under Settings, Environment Variables. Letters come from that Gmail address, so everyone who gets one sees it.
- **Left empty:** everything works as before. People who register sign in at once, and `/forgot` says that this server cannot send emails.
- **Run the browser tests with both left empty.** They register made-up people, and those must not get letters.
- Another mail server can be named in `MAIL_SERVER` when the server is started without Docker Compose.

**Left out on purpose:** news about deliveries by email, and letters in only the reader's language (the server does not know which one it is).

### 8.23 Invoices with VAT (built 27 December 2026)
**Writing one:** in the finances, the opened shop of a customer has "Write an invoice". It takes every delivery that has no invoice yet, adds 5% VAT and shows the sum before anything is written. The address and tax number of the customer are typed there, and come back by themselves the next time.

**The page** (`/invoices/$id`) is the counting house of the souk: the sheet lies on the desk, the city is in the window. **Drag the head of the sheet to the printer** to print it or save it as a PDF; a click on the printer does the same. A row lights up under the mouse, and its order opens with a click. On paper there is only the sheet, always in day colors. The Company Admin and the customer it belongs to can read it; the customer finds it on the order.

**The rules**
- What must stand on a UAE tax invoice is on it: the words Tax Invoice in both languages, a number that counts on without gaps in each company, the date, names, addresses and tax numbers, and for each line the day, quantity, price, VAT and total in AED. ([Xero, UAE VAT invoice requirements](https://www.xero.com/ae/guides/uae-vat-invoice-requirements/), read 27 December 2026. This is not tax advice.)
- A company without a tax number writes a plain invoice without VAT.
- An invoice is never changed: the database refuses it, and the invoice keeps its own copy of everything on it. The price of an order stays once it is on an invoice.
- Prices are whole dirhams, so 5% is always exact to the fils.
- **The details of the demo company are made up**, with the tax number 100000000000000, and its invoices say so. They are changed in the finances under Invoices.

**Left out on purpose:** credit notes (the way to correct an invoice), sending it by email, choosing single deliveries, and the electronic invoices of the UAE.

### 8.24 Five example companies (built 27 December 2026)
The owner wanted five Dubai companies, so the platform looks alive. **They are made up**, modelled on kinds of delivery companies that work in Dubai, because the names of real ones on a public site would look like they use this app. A web search found no company with these names; that is not a trademark check.

| Company | Carries | Depot | Plan |
|---|---|---|---|
| Lantern Gull Couriers | parcels of shops | Deira | Premium |
| Frostdhow Chilled Delivery | cold food | Ras Al Khor | Standard |
| Sandgrouse Home Movers | furniture | Al Quoz | Standard |
| Quillvial Medical Couriers | medicine and samples | Al Qusais | Premium |
| Ironghaf Haulage | building materials | Jebel Ali | Trial |

- Each has its own staff, drivers, vehicles, customers and three months of deliveries. The Super Admin sees them under Companies and in Reports, and a new customer can choose them when registering.
- Nobody can sign in as their people: they have no password, and their addresses end in `.example`, which belongs to nobody.
- The server adds them once when it starts, on the PC and on Vercel, next to the data that is there (`api/example-companies.ts`). The accounts and orders of Marsa Road Delivery stay as they are.

### 8.25 A password changes only by email (built 27 December 2026)
Asked for by the owner, because `public-accounts.txt` lets anyone sign in with a demo account.

- **The only way** to a new password is a link that the site emails. Knowing the old password is not enough: the address `/api/auth/change-password` is switched off. The gatehouse in Settings has one button, "Send me the link" (`/api/password`), and shows where the link goes.
- **Demo accounts are fixed.** Their addresses are made up and may belong to strangers, so no letter goes there, neither for a password nor to confirm. Settings says so. The rule is `mailboxOf` in `api/auth.ts`.
- **The Super Admin's link goes to the mailbox the site sends from** (`MAIL_USER`), because that belongs to whoever runs the site. "Forgot your password?" works for it too.
- **People and companies that an admin adds** get a letter and confirm their address before they start. Otherwise they could never change the first password.
- An email address cannot be changed by anyone, and no admin can set somebody else's password.
- One password letter per account in five minutes, and at most 20 new accounts an hour from one internet address, because Gmail sends about 500 letters a day.
- On a server without a mail account all passwords are fixed, and nobody has to confirm.

**Known, not changed:** a public Company Admin can still close other demo accounts of the same company or change their role.

### 8.26 The phone shows what the PC shows (built 27 December 2026)
Asked for by the owner: every page on a phone has the design and the content of the PC, fitted to the small screen.

- **Rule: nothing is left out on a phone.** What does not fit moves under something else or is pushed sideways; it is never hidden. Only handles for a mouse go (the column widths of the orders, the height of the board's map).
- **Bar:** two lines up to 700px. Company, your name, language and sign out stand above, every page below; the line of pages is pushed sideways and shows the open page by itself (`web/App.tsx`).
- **Main page:** up to 600px wide the camera of the city sees more to both sides and the skyline stands above the sign (`web/city.ts`). The bulb sentence is there when the screen is at least about 480px high without the road (`web/city-sign.ts`); on smaller phones it would stand on the sign.
- **Orders:** three columns with all eight facts in them. **Board:** stages, day and map are back; the map stands under the drivers. **Fleet:** names stay, hours and days off are pushed past them. **Warehouse:** the pictures of the warehouses are back. **Live map:** says again that the vehicles are simulated.
- **Fields** have 16px letters on a touch screen, because an iPhone zooms into the page for anything smaller.

### 8.27 Security (built 31 December 2026)
Asked for by the owner as a list of 14 points. What stands where:

- **Keys and passwords:** only in `.env` and in Vercel's settings, where they cannot be read back. `.env.example` has empty fields. All commits on GitHub were searched: none of the owner's own passwords or keys is in them, only the old development values of `.env.example` and the demo sign-ins of `public-accounts.txt`, which the owner decided to leave there (31 December).
- **Own data only:** every address of the API checks who asks, and the database checks again (row-level security). A test calls every address without signing in.
- **Input:** `api/forms.ts` checks everything that comes in. What the database cannot store is answered as bad input, not as a fault.
- **Guessing passwords:** in a quarter of an hour 8 wrong ones for an account from one place, 40 for an account from anywhere, 40 from one place. New accounts: 20 an hour from one place. Counted in the database (`api/limit.ts`), so a restart does not forget.
- **Sign-in service:** only the five addresses the pages use are open (`DOORS` in `api/server.ts`).
- **HTTPS:** Vercel and Caddy send every visitor to HTTPS; the server talks to the online database only encrypted.
- **Passwords** are kept as scrypt hashes with a salt of their own; links from emails are kept as hashes too.
- **Database:** the login of the app cannot read sessions, passwords or counters, and Neon's own web logins get nothing (`018-security.sql`).
- **Errors:** visitors get a short code, the details stay in the server's log.
- **Not covered:** a second step at sign-in, and a scan of the system packages in the container images.

## 9. Performance budgets

| Measure | Public site | System |
|---|---|---|
| Largest contentful paint | under 2.0 s | under 2.5 s |
| Interaction to next paint | under 200 ms | under 200 ms, goal 100 |
| Layout shift | under 0.05 | under 0.05 |
| First JavaScript, gzipped | under 150 KB | under 220 KB |
| Dragging and map movement | 60 frames per second on a mid-range laptop | same |

- **Main page, 26 December 2026:** the 3D city is a separate 152 KB download that starts after the sign-in form is on screen. A slow computer first gets fewer pixels, then a city that redraws four times a second at most; without WebGL only the sky, sun and moon remain. Frame rate on a real graphics card is not measured yet.
- **Check of all pages, Phase 6, step 3.** Production build on the test machine, processor slowed 4 times, no real graphics card:
  - First JavaScript is 166 KB gzipped, down from 172; **still 16 KB over the public goal of 150**. React, the router and Motion are nearly all of it. Each language is its own download. A whole page, everything counted, is 203 to 357 KB on the public site and 208 to 622 KB in the system (the pages with a street map are the largest).
  - Largest paint 0.4 to 1.5 s, layout shift 0.011 at most: inside the goals.
  - Clicks: at normal speed all measured ones are under 200 ms except leaving the live map (344 ms, drawn without a graphics card). Slowed 4 times, opening a row in a list went from about 500 to 240 to 410 ms.
  - Not measured: frame rate on a real graphics card.
- These are our own targets. **Phase 2, step 1**, gzipped: 149 KB for sign-in, then 75 KB for the board or 78 KB for the lists, and 24 KB of animation code after the first paint. The board page is 4 KB over the 220 KB budget; the shared libraries are the first place to look when the router and orders are in.
- **Phase 2, step 2, orders list**, production build, processor slowed 4 times, 100 rows: about 265 KB of JavaScript, 45 KB over the budget, nearly all of it React Aria's table and drag and drop. Slowest key while searching 384 ms, opening an order 312 ms, sorting 728 ms, so it misses the 200 ms goal on a slow computer. The list draws only the rows in view and shows the first 100 results. Next thing to try if it feels slow on a real PC: a plain table.
- Earlier measurements: **Dispatch board with the map**, measured the same way as below: first JavaScript 153 KB plus 42 KB after; largest paint 0.4 s; slowest click 72 ms; median frame 17 ms while dragging, zooming and playing the day, 95% under 31, 31 and 39 ms; layout shift 0.002.
- **First version of the board**, production build in headless Chrome on the test machine with the processor slowed 4 times: first JavaScript 133 KB plus 42 KB of animation code loaded after; largest paint 0.4 s from a local server; slowest click 80 ms; dragging at 60 frames per second (median 16.6 ms, 95% under 22 ms); layout shift 0.003. To be repeated on the owner's PC.
- Three.js and MapLibre never sit in the first download.
- Vehicles move on the map every frame without React; the words beside them change once a second.
- Long lists use React Aria's virtualizer.
- No glass blur over the moving map; map controls use a near-solid surface.
- Fonts: only the needed character sets, preloaded.

---

## 10. Staying away from AI slop

**The term.** Merriam-Webster made "slop" its 2025 Word of the Year: "digital content of low quality that is produced usually in quantity by means of artificial intelligence." In web design it means pages that look alike because nobody chose anything: the tool's defaults were left in.

**Our test:** *would this look the same for any other company?* If yes, redo it.

### Checklist, run at the end of every step
**Look**
- [ ] No purple or indigo gradients, gradient text, glowing blobs or grid backdrops
- [ ] None of the "tasteful" defaults either: cream with terracotta, near-black with one neon accent, navy and slate, emerald as the only accent, a flat bright color flooding the opening
- [ ] Font is not Inter, Geist, Space Grotesk or the plain system font
- [ ] No glass on content, no shadow on every card, no single radius everywhere
- [ ] No colored stripe on card edges, icon in a tinted square, or pill label above headings

**Layout**
- [ ] No centered hero followed by three icon cards
- [ ] No row of four number cards with "+20% from last month"
- [ ] No card inside a card
- [ ] The first screen answers this user's main question

**Motion**
- [ ] No identical fade-up on every section
- [ ] No counting numbers, typing headlines, pulsing dots, logo strips or cards that all lift on hover
- [ ] Works with reduced motion

**Words**
- [ ] No "seamless", "elevate", "powerful", "next-generation"; no invented customers, reviews or statistics
- [ ] Buttons name the action: "Assign driver", not "Get started"
- [ ] Errors say what failed and what to do next
- [ ] Empty screens show what will appear and the one action that fills it
- [ ] Demo data is realistic and clearly marked as demo

**Craft**
- [ ] Every control has hover, focus, pressed, disabled, loading and error states
- [ ] Contrast at least 4.5:1; whole flow works by keyboard
- [ ] Icons are one consistent set, with transport symbols drawn for this project
- [ ] No leftover starter files, template text or unused code
- [ ] Ponytail check: nothing built that nobody asked for; new logic has one small test

---

### Result of the full check, 26 December 2026 (Phase 6, step 3)
- All 19 pages went through axe (WCAG 2.2 AA) in light, dark, Arabic and phone size, and through the keyboard alone. Fixed: names for screen readers (settings link, delivery cards, street map, orders table), the focus ring on empty lists, one red text at night, cut-off times in the board's waiting list, dates shown as 2026-12-26, the demo day that stayed on yesterday after midnight in Dubai.
- Known and left: on a phone the bars on Today are narrow because they are drawn to scale; the same orders open from the order list. The order squares on the live map are 16 px, with a larger area that reacts to a click. Several controls have a longer spoken name than the words on them.
- axe finds only part of all problems; nobody has tried the app with a real screen reader yet.

---

## 11. Build phases

| Phase | Result | Finished when |
|---|---|---|
| **0 Plan** (done) | This file | The owner approves the stack and answers what they can |
| **1 Foundation** (done) | Docker setup, design tokens, dispatch board in light and dark with demo data | `docker compose up --watch` works on the owner's PC; visual direction approved |
| **2 Core data** | **Step 1 (done):** languages, database, companies, sign-in, the seven roles, company and people lists. **Step 2 (done):** orders list and detail for every role that needs them | Each role can sign in and sees only what it should; an order can be created, edited and found |
| **3 Dispatch** | **Step 1 (done):** dispatch board on saved orders, and Today as the Operations Manager's first screen. **Step 2 (done):** live map and simulated vehicles. **Step 3 (done):** problems | An order can be dragged to a driver and followed on the map |
| **4 Planning** | **Step 1 (done):** driver phone view with GPS and proof of delivery. **Step 2 (done):** fleet and drivers. **Step 3 (done):** route planner on real road times. **Step 4 (done):** 3D load planner | A route is optimized, a truck is loaded, and a driver completes a delivery |
| **4b Warehouse (done)** | Incoming and outgoing shipments, packages, inventory, transfers | A package is received, stored, moved and sent out |
| **5 Customers and public site** | **Step 1 (done):** customer area and news. **Step 2 (done):** public tracking and the public site, without contact details and requests from strangers | A customer can request and track a real order |
| **6 Finish** | **Step 1 (done):** reports, also for all companies together. **Step 2 (done):** settings. **Step 3 (done):** performance, accessibility and slop checks. **Step 4 (done):** production setup; online on Vercel (section 5). **Step 5 (done):** subscriptions, prices are examples until the real ones are typed in (Q11). **Step 6 (done):** finances of a company, with example prices | All budgets and checklists pass |
| **Later** | Card payment of subscriptions, dedicated GPS devices | Agreed separately |

The public site comes after the system so it can show the real product instead of invented pictures.

---

## 12. Risks

| Risk | Answer |
|---|---|
| Three animation libraries fight over one element | Territories in 7.1, one owner per element, checked in review |
| Five libraries make pages heavy | Loaded per page, with the budgets in section 9 |
| Slow files on the Windows drive | Compose Watch, tested first in Phase 1 |
| Map and routing data can be large and memory-hungry | Only Dubai and its neighbors; its size is measured before we commit |
| Apple's look copied too literally | We use its rules for structure; color and type come from transport |
| "Every section interactive" turns into noise | Every interaction in section 8 must have a purpose |
| First passwords are chosen by an admin and passed on by hand | Whoever is added confirms the address first, and can then choose a new one by email (8.25); use a different first password for each person |
| One company sees another's data | Company rule in the API and again in the database, with a test per role |
| Seven roles make the scope larger | Phases deliver something usable each time |

---

## 13. Sources (read 26 December 2026)

**Apple:** [Materials](https://developer.apple.com/design/human-interface-guidelines/materials) · [Layout](https://developer.apple.com/design/human-interface-guidelines/layout) · [Boxes](https://developer.apple.com/design/human-interface-guidelines/boxes) · [Typography](https://developer.apple.com/design/human-interface-guidelines/typography) · [Motion](https://developer.apple.com/design/human-interface-guidelines/motion) · [Drag and drop](https://developer.apple.com/design/human-interface-guidelines/drag-and-drop) · [Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility) · [Get to know the new design system, WWDC25](https://developer.apple.com/videos/play/wwdc2025/356/) · [Modernize your AppKit app, WWDC26](https://developer.apple.com/videos/play/wwdc2026/289/) · [Version 27 design kits](https://developer.apple.com/news/?id=e2lxw9l1) · [macOS 27 changes, Cult of Mac](https://www.cultofmac.com/news/liquid-glass-changes-ios-27-macos-27) · [Font license discussion](https://developer.apple.com/forums/thread/127350)

**Libraries:** [anime.js](https://animejs.com/) · [Motion](https://motion.dev/), [performance](https://motion.dev/docs/performance), [LazyMotion](https://motion.dev/docs/react-lazy-motion) · [GSAP](https://gsap.com/), [React](https://gsap.com/resources/React/), [license](https://gsap.com/standard-license) · [Lenis](https://lenis.dev/), [README](https://github.com/darkroomengineering/lenis) · [Three.js](https://threejs.org/), [WebGPURenderer](https://threejs.org/docs/pages/WebGPURenderer.html), [disposing objects](https://threejs.org/manual/pages/how-to-dispose-of-objects.html)

**Phase 1 reading:** [anime.js 5.0.0 release notes](https://github.com/juliangarnier/anime/releases/tag/v5.0.0)

Note: the anime.js website still showed version 4 in the copy I could read, while npm has 5.1.0. The version 5 facts here come from the published package. Its version 5 release notes were read on 26 December 2026; none of the breaking changes affects this plan.

**AI slop:** [Merriam-Webster](https://www.merriam-webster.com/wordplay/word-of-the-year-2025/slop) · [AI slop web design guide](https://www.925studios.co/blog/ai-slop-web-design-guide) · [Catalog of AI design tells](https://github.com/funboy322/avoid-ai-design)

**Docker and maps:** [Compose Watch](https://docs.docker.com/compose/how-tos/file-watch/) · [Docker on WSL](https://docs.docker.com/desktop/features/wsl/best-practices/) · [OpenFreeMap](https://openfreemap.org) · [Protomaps](https://protomaps.com/)

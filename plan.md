# Logistics & Delivery Management System: plan

Last updated: 26 December 2026
Status: **Phase 2 done:** both languages, the database, sign-in, the seven roles, companies, people, and saved orders with a list and a page for each order. **Phase 3, step 1 done:** the dispatch board works on the saved orders, and the Operations Manager starts on Today. **Next:** the live map with simulated vehicles, then the exceptions screen.

This file is the single source of truth. Update it at the end of every step, before the git commands are handed over.

**Contents:** 1 Rules · 2 Decisions and open questions · 3 Scope and roles · 4 Tech stack · 5 Docker · 6 Design system · 7 Animation libraries · 8 Sections and interactions · 9 Performance · 10 No AI slop · 11 Build phases · 12 Risks · 13 Sources

---

## 1. Project rules (set by Mohammed)

1. All project files live in `E:\Calude Work\Logistics System`.
2. Claude never runs a git command. Every step ends with the exact commands for Mohammed to run.
3. Plan the front-end and select the stack before building. Keep this file current.
4. Cards, spacing and borders follow Apple's latest design system.
5. Every section is interactive with the mouse: click, hover, double click, drag and drop, and so on.
6. anime.js, Motion, GSAP, Lenis and Three.js are all used, each optimized and deliberately placed.
7. Docker, and only Docker. Nothing is installed on the PC except Docker Desktop, git and an editor.
8. The work must be nowhere near "AI slop".
9. Use the ponytail skill: the smallest change that fully solves the task. No unrequested features, no spare abstractions, no dependency where the platform or an installed library already does the job. It never cuts validation, security, accessibility or anything Mohammed asked for.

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
| 26 Dec 2026 | Seven roles, set by Mohammed (section 3). Nobody adds or removes a role without asking Mohammed first. An Accountant role was offered and declined |
| 26 Dec 2026 | Many companies share one system, each with a subscription. Confirmed by Mohammed |
| 26 Dec 2026 | Operates in Dubai, UAE: Dubai time, dirhams (AED), +971 phone numbers, UAE map and routing data |
| 26 Dec 2026 | Arabic and English. **Changed the same day by Mohammed: the layout stays left to right in both languages.** Only the words change. Western digits (14:00, not ١٤:٠٠) so times and order numbers read the same in both |
| 26 Dec 2026 | A public website is wanted, as well as the internal system |

### Waiting for Mohammed
| # | Question | What I assume until answered |
|---|---|---|
| Q5 | What is moved: parcels, pallets, full trucks, food? | Parcels and pallets, own fleet, last-mile and regional |
| Q7 | Is there a company name, logo or brand color? | None; the direction in 6.1 is used |
| Q8 | Are real GPS devices or driver phones available? | No; a simulator produces vehicle positions |
| Q9 | Where will it be hosted? | Undecided; the Docker setup keeps this open |
| Q10 | Should companies pay their subscription by card inside the system? | No; the Super Admin sets each company's plan and end date by hand |
| Q11 | What are the subscription plans called, and what does each include? | Trial, Standard and Premium. The plan is recorded but does not limit anything yet; a new company gets a 30-day trial |

---

## 3. Scope (roles decided, the rest assumed)

### Roles (set by Mohammed)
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
| Warehouse Manager | Orders, to read only, until the warehouse screens in Phase 4b |
| Driver | Orders they carry: start the drive, deliver, put on hold with a reason |
| Customer | Orders linked to their account: request, change or cancel while waiting |

### What many companies means for the build
- Every company record (orders, drivers, vehicles, warehouses, customers) carries its company. The API takes the company from the signed-in user, never from the request, and the database enforces the same rule a second time with row-level security.
- **Built:** the API works through a database login that can only see one company's rows. Tests confirm that one company cannot read or change another's people, even when a query forgets to ask.
- A closed account, a closed company or an ended subscription stops working at the next click, not at the next sign-in.
- Role checks happen in the API. Hiding a button is only a convenience.
- Super Admin works in a separate area and does not appear inside a company's staff list.

### Shipment life cycle
`Draft > Confirmed > Assigned > Picked up > In transit > Out for delivery > Delivered`
Side states: `On hold`, `Failed attempt`, `Returned`, `Cancelled`.

**Built in Phase 2:** `Waiting > Assigned > On the road > Delivered`, with `On hold` and `Cancelled`. The other states arrive with the screens that need them (warehouse, proof of delivery). Which role may take which step is one table in `shared/orders.ts`; the API enforces it and the page draws its buttons from it. If two people change an order at once, the second is told and nothing is overwritten.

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
| TanStack Query | 5.108.9 | Server data, caching, optimistic updates with rollback for drag and drop |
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
| Server-Sent Events | built in | Vehicle positions flow one way, so WebSockets are not needed |

### Maps and routing, all in containers
| Choice | Version | Why this one |
|---|---|---|
| Protomaps PMTiles | pmtiles 4.5.0 | The whole regional map is one file we serve ourselves |
| OSRM | 26.11.0 | Road distances and travel times |
| VROOM | 1.15.0 | Assigns stops to vehicles in the best order |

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
| `caddy` | `caddy:2-alpine`, serves the built site, map file and API proxy | production, from Phase 6 |
| `osrm` | `ghcr.io/project-osrm/osrm-backend:26.11.0-debian` | from Phase 4 |
| `vroom` | `ghcr.io/vroom-project/vroom-docker:v1.15.0` | from Phase 4 |
| `sim` | same image as `api`, runs one script that generates vehicle positions | from Phase 3, development and demo |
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
copy .env.example .env                          once, before the first start
docker compose up --watch --build               start, then open http://localhost:5173
docker compose down                             stop; add -v to also empty the database
docker compose run --rm tools pnpm test         test the planning rules, the API and the separation of companies
docker compose run --rm tools pnpm check        check types and code style
docker compose run --rm --build e2e             test mouse and keyboard in a real browser
docker compose run --rm tools pnpm add -E <package>
```

### Demo accounts
Added to an empty database when `DEMO_PASSWORD` is set. They all use that password.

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
- **No mirroring.** The layout, the timeline and the trucks stay left to right in Arabic too (Mohammed, 26 December 2026). Arabic sentences still read correctly inside it.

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
| **Motion** | 15.0.3, MIT | Interface state: panels opening, cards changing column, list reorder, dragging on boards and lists, including the time marker, press feedback | Scroll stories, SVG drawing |
| **anime.js** | 5.1.0, MIT | SVG: drawing route lines, moving a marker along a path, changing stage symbols, chart transitions, and playing time forward | React layout, page scroll |
| **Three.js** | 0.188.0 (r188), MIT | Real 3D: the city on the sign-in page (built), then truck loading, public opening, later the warehouse | Decoration behind content |

**Reading of rule 6:** all five are used across the product, and every section has a deliberate choice. We do not force all five into every section, because that would break both "optimized" and "no slop".

### 7.2 Hard rules
1. **One element, one owner.** Each animated element belongs to one library. If two effects are needed, nest two elements.
2. **One clock.** GSAP's ticker drives Lenis (`autoRaf` off), as Lenis documents. anime.js has `useDefaultMainLoop = false` and `engine.update()`, so it joins the same ticker. **Tested on 26 December 2026:** GSAP's ticker drove Lenis and anime.js together correctly. The code is added with the first scrolling page, because the board does not scroll the page. Motion keeps its own loop because it can hand work to the browser compositor.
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
| MapLibre | 263 KB | map pages only |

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
| P6 Contact and footer | Reach a person | Open contact options | Depot shows opening hours | Copy the phone number or address | Drag the day slider to see opening hours | Motion |

P1 loads as a still image first, then becomes interactive, so the page is fast.

### 8.2 The system
| Section | Purpose | Click | Hover | Double click | Drag | Libraries |
|---|---|---|---|---|---|---|
| A0 Sign in (the main page until the public site exists) | Get in, and see what the product does | Sign in; press the van to drive to night or day; click a building to send it a delivery | A building lights up in the color of an assigned order | Turn the city back to the front | Drag the van to choose the hour; drag the city to look around | Three.js for the city, Motion for the van, sun and moon |
| A1 Today | "What needs me now?" A ranked list of problems, then today's timeline | Open the problem beside the list | Show affected orders on the timeline | Open the full order | Drag a problem to a person; drag the time cursor | Motion, anime.js |
| A2 Orders (built) | Find and open any order | Open beside the list; sort; filter by stage | Row lights up; later, preview route and last event | Later: edit the cell in place | Resize columns; drag a row to a driver or to nobody, with undo | React Aria for the drag, Motion for the panel |
| A3 Order detail (built, map and documents later) | Whole story of one order | Take the next step, edit, call the customer; later, expand an event | Later: event highlights its point on the map | Later: edit a field | Later: reorder stops; drop files as documents | Motion now; anime.js and Lenis later |
| A4 Dispatch board | Drivers as rows, hours as columns, map below | Select a job; pick a driver or an hour | Show travel time, conflicts and the driver's route | Open the job; fit a driver's shift to the screen | Move a job between drivers or times, or onto a van; stretch its end; drag the time; resize the map | Motion, anime.js |
| A5 Live map | Where everything is | Follow a vehicle | Speed, next stop, arrival time | Zoom to the vehicle | Draw an area to select; drop an order on a vehicle; scrub back in time | MapLibre, anime.js, Motion |
| A6 Route planner | Better stop order | Select a stop | Show the detour cost | Lock a stop in place | Reorder stops; pull the route line through another point | MapLibre, anime.js, Motion |
| A7 Load planner | Fit goods in the vehicle, last out first in | Select a box | Order, weight, stop number | Rotate the box | Place boxes in 3D; turn the view | Three.js, Motion |
| A8 Fleet | Vehicle condition and availability | Open a vehicle | Next service and current load | Edit details | Drag a vehicle to a maintenance day | Motion |
| A9 Drivers | Shifts, hours, documents | Open a driver | Hours left today | Edit the shift | Stretch or move a shift; swap two drivers | Motion |
| A10 Exceptions | Late, damaged, failed, on hold | Open with suggested fix | Show the cause chain | Assign to me | Drag between "New, Working, Solved" | Motion, anime.js |
| A14 Reports | Service level, cost, delay causes | Filter by a mark | Exact values | Open the underlying orders | Select a time range on the chart | anime.js, Lenis, GSAP for the pinned summary |
| A11 Warehouse | What comes in, what goes out, what is in stock | Open a package | Show its shipment and dock time | Edit the count | Move packages between shelves, docks and warehouses | Motion, Three.js for the shelf view |
| A12 My shipments (Customer) | Request, track, look back | Open a shipment | Show the last event | Repeat a past shipment | Drag an address onto pickup or drop-off | Motion, anime.js, Lenis |
| A13 My day (Driver) | Next stop first | Open a stop | Show the note for the stop | Open directions | Reorder stops where allowed; drop a photo as proof | Motion |
| A16 Companies (Super Admin) | Companies and their subscriptions | Open a company to edit it | Row lights up | Same as click | Drag a company to another plan, with undo | React Aria for the drag, Motion for the panel |
| A17 People (Company Admin) | Who works here, and as what | Open a person to edit them | Row lights up | Same as click | Drag a person to another role, with undo | React Aria for the drag, Motion for the panel |
| A15 Settings | Zones, roles, working hours | Change a setting | Show who is affected | Rename in place | Reorder rules by priority; edit zone corners | Motion, MapLibre |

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

The map is a sketch from real coordinates of 18 Dubai areas with a rough coastline, not a road map. MapLibre replaces it in Phase 3. On phones the map is hidden.


By keyboard: Enter opens, Space selects, Shift and arrows move, Ctrl+Z undoes, Escape cancels.
**Refused:** overlap, overweight, outside working hours, time already passed, order on hold, on the road or delivered. **Allowed with a warning:** too little driving time, outside the time the customer expects.

**Saved plan (Phase 3).** The board shows the saved orders of one day, chosen by date. A change shows at once, is saved for everyone, and is written in the order's history. If someone else changed the same order first, nothing is overwritten and the board says so. Colleagues see a change within 15 seconds. The server repeats every check, so a plan that breaks a "refused" rule can never be saved. A driver needs a vehicle, set in People with its weight limit and working hours. Assigning from the orders list picks the first free time.

Limits for now: Undo covers your own changes since you opened the page, and drive times are estimates until OSRM arrives in Phase 4.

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

Later: handing a problem to a colleague comes with the exceptions screen, warehouse status with Phase 4b.

**App style, 26 December 2026:** the top bar is the same blue motorway sign as the sign-in page; order stages are colored index tabs; an opened order is a waybill with a tear-off edge, a stamped stage and its number as a Code 39 barcode (read back correctly by a barcode reader); companies and people are slips in trays; pages drive in from the right.

### 8.4 Signature moments
Only four places get a memorable animation; the rest stays quiet:
0. **A0, built:** a 3D Dubai behind the sign-in sign. The van sets the hour: over six seconds the sun sets, windows and headlights come on, and a moon rises; back again brings the sun up. Deliveries use the real stage colors: yellow assigned, blue on the road, green delivered.
1. **P1 / A7:** the trailer you can load yourself. The public opening uses the same 3D scene as the real tool.
2. **P2:** the waybill travels with the parcel, and its colored copies separate at each handover.
3. **A6:** after optimization, the old route redraws into the new one, so the saving is visible.

---

## 9. Performance budgets

| Measure | Public site | System |
|---|---|---|
| Largest contentful paint | under 2.0 s | under 2.5 s |
| Interaction to next paint | under 200 ms | under 200 ms, goal 100 |
| Layout shift | under 0.05 | under 0.05 |
| First JavaScript, gzipped | under 150 KB | under 220 KB |
| Dragging and map movement | 60 frames per second on a mid-range laptop | same |

- **Main page, 26 December 2026:** the 3D city is a separate 149 KB download that starts after the sign-in form is on screen. A slow computer first gets fewer pixels, then a city that redraws four times a second at most; without WebGL only the sky, sun and moon remain. Frame rate on a real graphics card is not measured yet.
- These are our own targets. **Phase 2, step 1**, gzipped: 149 KB for sign-in, then 75 KB for the board or 78 KB for the lists, and 24 KB of animation code after the first paint. The board page is 4 KB over the 220 KB budget; the shared libraries are the first place to look when the router and orders are in.
- **Phase 2, step 2, orders list**, production build, processor slowed 4 times, 100 rows: about 265 KB of JavaScript, 45 KB over the budget, nearly all of it React Aria's table and drag and drop. Slowest key while searching 384 ms, opening an order 312 ms, sorting 728 ms, so it misses the 200 ms goal on a slow computer. The list draws only the rows in view and shows the first 100 results. Next thing to try if it feels slow on a real PC: a plain table.
- Earlier measurements: **Dispatch board with the map**, measured the same way as below: first JavaScript 153 KB plus 42 KB after; largest paint 0.4 s; slowest click 72 ms; median frame 17 ms while dragging, zooming and playing the day, 95% under 31, 31 and 39 ms; layout shift 0.002.
- **First version of the board**, production build in headless Chrome on the test machine with the processor slowed 4 times: first JavaScript 133 KB plus 42 KB of animation code loaded after; largest paint 0.4 s from a local server; slowest click 80 ms; dragging at 60 frames per second (median 16.6 ms, 95% under 22 ms); layout shift 0.003. To be repeated on Mohammed's PC.
- Three.js and MapLibre never sit in the first download.
- Live vehicle updates skip React and go straight to the map, at most four per second.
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

## 11. Build phases

| Phase | Result | Finished when |
|---|---|---|
| **0 Plan** (done) | This file | Mohammed approves the stack and answers what he can |
| **1 Foundation** (done) | Docker setup, design tokens, dispatch board in light and dark with demo data | `docker compose up --watch` works on Mohammed's PC; visual direction approved |
| **2 Core data** | **Step 1 (done):** languages, database, companies, sign-in, the seven roles, company and people lists. **Step 2 (done):** orders list and detail for every role that needs them | Each role can sign in and sees only what it should; an order can be created, edited and found |
| **3 Dispatch** | **Step 1 (done):** dispatch board on saved orders, and Today as the Operations Manager's first screen. **Step 2:** live map and simulated vehicles. **Step 3:** exceptions | An order can be dragged to a driver and followed on the map |
| **4 Planning** | Route planner, 3D load planner, fleet, drivers, driver phone view with GPS and proof of delivery | A route is optimized, a truck is loaded, and a driver completes a delivery |
| **4b Warehouse** | Incoming and outgoing shipments, packages, inventory, transfers | A package is received, stored, moved and sent out |
| **5 Customers and public site** | Customer area, notifications, P1 to P6 and tracking | A customer can request and track a real order |
| **6 Finish** | Reports, finances, subscriptions and global analytics, settings, performance, accessibility and slop checks, production setup | All budgets and checklists pass |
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
| First passwords are chosen by an admin and passed on by hand | Add a one-time link by email once a mail service is chosen; until then, use a different password for each person |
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

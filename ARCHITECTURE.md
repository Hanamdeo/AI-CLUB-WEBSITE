# Project Architecture

This guide explains how the AI Club MITS website is put together, where its data comes from, and how a request moves through the application. It is intended for readers who are comfortable with web development but are new to this project.

## 1. What the project does

This is a public website for the AI Club at MITS Gwalior. It presents club information, events, projects, research, team members, discussions, news, blog posts, and a photo gallery. It also includes a private content-management area and event registration flows.

The homepage has two visual presentations:

- On capable desktop devices, it can render an interactive 3D data-centre scene using Three.js and React Three Fiber.
- On mobile, reduced-motion, low-capability, and unsupported-WebGL devices, it uses a lighter 2D experience.

The website presents AI-related work, but the application itself does not run an AI model or provide an AI inference API. Its main backend responsibilities are content management, event registration, and media storage.

## 2. Technology at a glance

| Area | Technology |
| --- | --- |
| Web framework and routing | Next.js 14 App Router, React 18 |
| Language | JavaScript (React JSX and Next.js route handlers) |
| Styling | Tailwind CSS, application CSS |
| 3D graphics | Three.js, React Three Fiber, Drei |
| Animation and scrolling | GSAP, ScrollTrigger, Lenis |
| Backend data and authentication | Supabase Postgres, Supabase Auth, Supabase Storage |
| Tests | Node.js built-in test runner |
| Package manager | pnpm |

## 3. High-level architecture

```text
Browser
  |
  | page request
  v
Next.js App Router
  |-- Server components / route handlers
  |      |-- Public content reads --> Supabase (publishable key)
  |      |                         \-> src/data/*.js fallback
  |      |-- Admin and registration operations --> Supabase (server-only secret)
  |      \-- Image assets --> public/ or Supabase Storage
  |
  \-- HTML + initial content
          |
          v
     React client components
       |-- Shared live-content context
       |-- Responsive homepage experience (3D or 2D)
       \-- Browser calls to Next.js APIs for interactive workflows
```

Next.js is both the web UI framework and the server-side API layer. The browser does not need the Supabase secret key: privileged operations are implemented in server route handlers.

## 4. Request and rendering flow

1. A route under `src/app/` is selected by the App Router. For example, `src/app/events/page.jsx` handles `/events`, while `src/app/events/[slug]/page.jsx` handles an individual event.
2. The root layout in `src/app/layout.jsx` loads the public content collections on the server using `getAllPublicCollections()`.
3. The root layout renders the shared navigation, page, mobile card-stack shell, and footer inside `ContentProvider`.
4. Client components read the server-provided collections through `useLiveContent()`. This keeps the first client render aligned with the server-rendered page.
5. Interactive workflows that need fresh or private data call Next.js API routes from the browser. The route handler validates the request and communicates with Supabase on the server.

The homepage at `/` is a client component for its interactive experience. Large scene and below-the-fold modules are dynamically imported so they need not all be loaded in the initial JavaScript bundle.

## 5. Content data flow

### Public reads

`src/lib/supabase/contentRepository.js` is the main public content access layer.

1. It creates a Supabase client using the public/publishable key when the relevant environment variables exist.
2. `src/lib/supabase/collections.js` maps application collection names (such as `events`, `projects`, and `team`) to their database tables and converts database column names into the JavaScript shape used by the UI.
3. Public collections are cached with Next.js `unstable_cache` for up to five minutes and tagged for revalidation.
4. When Supabase is not configured or a public read fails, the repository falls back to the matching JavaScript data in `src/data/`.
5. The root layout passes the loaded result into `ContentProvider`. Pages and UI components access collections from that shared snapshot, or use their imported static data as a final fallback.

The `src/data/*.js` files therefore provide usable default content and resilience if the database is unavailable. When Supabase is configured and the read succeeds, the database content is used for public rendering.

### Content collections

| App collection | JavaScript fallback | Supabase storage |
| --- | --- | --- |
| Events | `src/data/events.js` | `events` |
| Projects | `src/data/projects.js` | `projects` |
| Team | `src/data/team.js` | `team_members` |
| Discussions | `src/data/discussions.js` | `discussions` |
| Research and compute specifications | `src/data/research.js` | `research_tracks`, `site_settings` |
| AI radar/news | `src/data/aiNews.js` | `ai_news` |
| Announcements | `src/data/announcements.js` | `announcements` |
| Blog posts | `src/data/blog.js` | `blog_posts` |
| Club profile/about | `src/data/clubInfo.js` | `site_settings` |
| Event gallery | `src/data/gallery.js` | `gallery_items` |

The table definitions and general access policies are in `supabase/schema.sql`. Later SQL files in `supabase/migrations/` add or adjust database features.

### Public content API

`GET /api/content` returns all public collections. Use the `collection` query parameter to request one collection; `featured=true` filters a list collection to featured items. This API is separate from the server-rendered page data path, but uses the same content repository and fallback behavior.

## 6. Admin content flow

The private editor is served at `/manali` by `src/app/manali/page.jsx` and the components in `src/admin/`.

1. The admin signs in using Supabase Auth.
2. Server routes verify the Auth user and check that the user is in the `admin_users` allowlist. Role and section permissions are checked for management operations.
3. The admin UI calls `/api/admin` and related `/api/admin/...` route handlers.
4. The route handlers validate and sanitize submitted content, then use a server-only Supabase secret key to write to the configured content table or `site_settings`.
5. Successful writes invalidate relevant Next.js cache tags and routes so public pages can show updated content.
6. Images are uploaded through the admin upload API to Supabase Storage; the database records their URL/path.

Admin requests also include protections such as same-origin checks, request-size limits, login rate limiting, and record validation. Middleware adds no-index, no-framing, and no-cache headers for `/manali` and `/api/admin`.

**Important:** the current admin API writes to Supabase. Some older tutorial text in `ADMIN_TUTORIAL.md` describes a local file-based admin and should not be treated as the implementation reference for the current admin data flow.

## 7. Event registration flow

Event registration is a separate workflow from ordinary public content display.

1. A visitor opens `/events/[slug]`. The page loads the event from the public content repository.
2. If internal registration is enabled, the visitor follows the link to `/events/[slug]/register`.
3. That client page requests `GET /api/events/[slug]/register` for the event, published form, current registration state, and seat availability.
4. On submission, the page posts answers to the same API route. The server validates the answers against the published form and calls the `submit_event_registration` Postgres function to submit the registration.
5. Optional attachments use `/api/events/[slug]/register/upload` to request a signed upload URL, then upload to Supabase Storage.
6. The admin form and registration management APIs live under `/api/admin/events/...`.

The registration-specific tables and database function are set up through the relevant SQL schema/migration scripts. The server uses the privileged Supabase client for these operations; public clients do not receive that key.

## 8. Homepage experience and performance

`src/app/page.jsx` coordinates the six homepage zones and chooses the 3D or 2D experience based on browser/device capabilities. WebGL is avoided for reduced-motion preferences, automation/crawlers, data-saver or slow connections, low-end hardware, and unsupported/software-rendered WebGL. A rendering error also has a CSS-backed fallback.

The scene itself is assembled from components in `src/components/3d/`. The page dynamically loads the scene, intro, mobile experience, modal, and later homepage zones. Shared performance utilities help adjust graphics behavior for device capability.

This rendering choice changes the presentation, not the content source: both experiences use the same site content and route structure.

## 9. Where to look in the repository

| Path | Responsibility |
| --- | --- |
| `src/app/` | App Router pages, layouts, metadata, and API routes |
| `src/components/` | Shared UI, homepage zones, 3D scene, mobile experience, and event UI |
| `src/admin/` | Private content-management interface |
| `src/data/` | Static content fallbacks |
| `src/lib/supabase/` | Supabase clients, content mapping/repository, permissions, and registration helpers |
| `src/lib/contentSelectors.js` | Shared content selectors, filtering, and homepage projection data |
| `public/` | Static images, fonts, icons, and site metadata files |
| `supabase/` | Database schema and migrations |
| `tests/` | Focused tests for date handling, filters, team photos, and UI utilities |
| `scripts/` | Local admin launcher and Supabase setup/seed utilities |

## 10. Running and checking the project

From the repository root:

```bash
pnpm install
pnpm dev
```

The development server binds to `127.0.0.1`. Run the available tests with:

```bash
pnpm test
```

Create and run a production build with:

```bash
pnpm build
pnpm start
```

The admin and database-backed features need the appropriate local environment variables and Supabase schema setup. Keep server-only Supabase secrets out of client code and out of version control.

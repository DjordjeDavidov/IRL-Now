# IRL Now design system — repository implementation companion

Last reconciled: **2026-12-25** against [IRL Now — Design Logbook](https://chatgpt.com/space/page_c49ea65b33b08191808cf968a0caf51a), **v1.6, 2026-12-23, Page sequence 6**.

The linked Page is the existing UI Decision Log equivalent and retains the full asset links, alternatives and v0.1–v1.6 history. This file records implementation-relevant decisions and differences from the current repository. Do not create a competing decision log or treat old concept images as newer approval. The source has been read; referenced image/assets have not been visually revalidated or imported in IRL-012.

## Approved identity and rules

IRL Now is an urban, contemporary, approachable mainstream social platform connecting people, interests, communities and real experiences. Content and people take priority over decoration; recommendations and real-world activities support them. It is not a dating, travel, outdoor-only or administrative dashboard product.

- Electric Iris on neutral black/white surfaces ("Monochrome chrome"). Content supplies most visual color.
- Avoid the rejected green/outdoor direction, neon/glassmorphism, large decorative gradients, excessive framed elements and massive hero sections.
- Use restrained separators and content-focused feeds; avoid cards nested inside cards.
- Short meaningful button labels stay on one line. Do not show a redundant Home heading above the Home feed.
- System is the theme default. Light and Dark are explicit preferences. Status labels retain their meaning independently of color.

## Approved color foundation

| Semantic token | Light | Dark |
| --- | --- | --- |
| Background | `#F8F8FA` | `#101014` |
| Surface | `#FFFFFF` | `#1B1B22` |
| Subtle surface | `#F0F0F4` | `#24242C` |
| Primary | `#5143DA` (Electric Iris) | `#A89CFF` (Soft Iris) |
| On primary | `#FFFFFF` | `#15151A` |
| Primary subtle | `#ECE9FF` | `#2A2547` |
| Text | `#17171C` | `#F5F5F7` |
| Secondary text | `#60606D` | `#B2B1BE` |
| Border | `#E4E4EB` | `#303039` |
| Success | `#15734B` | `#79D6A2` |
| Error | `#B42338` | `#FF93A4` |
| Warning | `#945A13` | `#FFD18B` |

Neutral surfaces dominate; reserve iris for primary actions, selected tabs and discreet emphasis. The source's 80/15/5 balance is guidance, not a fixed quota. Its reported sample contrast checks are design evidence, not a fresh browser accessibility pass; validate the implemented combinations and states.

## Typography and component starting values

**Inter is approved for Landing V2 and the shared authentication redesign.** The broader web and native typography system remains subject to review as each surface is implemented. The working wordmark uses Inter Bold outlines.

| Role | Size | Line height | Weight |
| --- | --- | --- | --- |
| Display | 32 px | 40 px | 700 |
| Page | 24 px | 32 px | 600 |
| Section | 20 px | 28 px | 600 |
| Body | 16 px | 24 px | 400 |
| Username | 15 px | 20 px | 500–600 |
| Metadata | 13 px | 18 px | 400 |
| Navigation label, where needed | 12 px | 16 px | 500 |

The source gives these foundations; exact component dimensions and states remain subject to review:

- Spacing: 4, 8, 12, 16, 24, 32, 48, 64 px; base rhythm 8 px.
- Starting radii: buttons 8 px, photos 12 px, cards 16 px, modals 24 px; circular avatars.
- Lucide is the initial icon library; standard icons 24 px with consistent stroke. Interactive targets approximately 44 × 44 px or larger.
- Buttons: 40–48 px standard height; labels such as Join, Follow, Send, Post, Create.
- Define hover, focus, pressed, loading, disabled, success and error states. Respect reduced motion.
- Motion durations are proposals to test: press 100–150 ms, tab 150–200 ms, like 180–250 ms, menu/modal 200–300 ms. Mobile haptics belong to later native implementation.

## Navigation and responsive behavior

- Mobile bottom navigation: exactly **Home, Explore, Moments, Groups, Inbox**, in that order. Icons only, with accessible names retained for screen readers. Active state uses both iris and shape.
- Home header: working `irlnow.` wordmark, Create action, Notifications and profile/avatar; no redundant Home title.
- Create is an action, not a sixth primary tab: mobile bottom sheet / desktop modal.
- Desktop uses the same primary destinations with secondary Notifications, Saved and Profile. The collapsible icon-only sidebar remains a proposal.
- Wide desktop: navigation, feed, relevant recommendations. Smaller desktop/tablet: two columns or compact navigation. Mobile: one feed with bottom navigation and safe-area handling.
- Reference frames: 1440 px desktop and 390 px mobile. Proposed dimensions: expanded sidebar 232–256 px, feed 600–680 px, recommendation column 300–320 px, mobile margins 16 px, bottom navigation 56–64 px plus safe area. Check narrower screens, long names and localization.

These navigation destinations are target design semantics, not instructions to rename current routes or implement missing modules during Sprint 0 documentation/security work.

## Assets, design history and open decisions

- **Wordmark 01** and **App Icon 05 — White/Iris** are selected working directions, not release-validated assets. Icon 05 uses an iris joined `irl` monogram on white; 07 Compact remains an alternative.
- Favicon 01 is provisional and needs alignment with the newer mark. App Icon 01 is archived and must not be automatically reused; the log records why it was rejected.
- Retain the original asset links and history in the Design Logbook. Assets have not been added to this repository by IRL-012. Current `public/SyncUpLogo.png`, `public/favicon.png` and `public/hero-social.png` remain legacy assets.
- Before release, resolve the source's outstanding brand-distinctiveness review. This is an open release item, not a reason to block all design work.
- The later approved Home Feed V2 board governs Home and responsive navigation. The Electric Iris registration board governs Login and Register. Onboarding redesign remains temporarily deferred.
- A confirmed screen needs desktop/mobile, theme variants, token references, important states and interactions. Follow the source's most recent confirmed decisions over older images.

## IRL-102 public web foundation

The approved Landing V2 board governs `/`. Desktop places the copy beside the layered activity preview. Tablet stacks the hero and keeps the six categories in a strip. Mobile uses the iris welcome screen, safe-area insets, a compact preview and stacked account actions. The category grid follows the mobile welcome. The `/demo` route shares the public foundation and uses fictional, read-only activity data.

`components/landing/landing.module.css` scopes semantic light/dark colors, Inter, spacing, radii, shadows and interaction states to the public surfaces. Inter is self-hosted with its SIL Open Font License in `public/brand/fonts/`. The public pages follow the current theme preference. The mobile hero uses white text on an iris gradient in both themes. Keyboard focus, reduced motion and minimum button heights apply across the public pages.

`public/brand/` contains the supplied Wordmark 01 PNG, Favicon 01 SVG/ICO and App Icon 05 iOS PNG. The mobile and dark wordmarks use the original PNG as a mask. `public/landing/` contains optimized WebP activity photos and fictional portraits plus `map.svg`, an illustrative vector street map. All preview cards are rendered separately over the map with HTML and CSS. Photos and mock participation counts are illustrative.

All web pages inherit the theme-adaptive IRL Now SVG favicon, its ICO fallback and the Apple touch icon from `app/layout.tsx`.

## IRL-102 landing follow-up

The four follow-up boards govern the sections below the existing Landing V2 hero and category strip. The order is sample AI search, Belgrade map, example person/community/plan cards, the Electric Iris registration banner, and the footer. The new sections inherit Inter and the system light/dark tokens from the public surface. The fictional examples use a real search input, labelled buttons, rounded photo cards and expandable details.

At 1088 px and up, the search results and people cards are three columns and the selected activity sits inside the map. Tablet puts search results in horizontal rows, arranges the first two people cards side by side and places the activity below them. Mobile stacks the cards and filters, with compact horizontal photo layouts. Below desktop, the map selection appears beneath the map.

The map uses a schematic local illustration with photo pins, an activity heat switch and date/category controls. All results, marker counts and dates come from fixed sample data. The Explore Discover link opens the existing authenticated route. The final banner links to registration and the footer uses the existing wordmark and demo route. Terms and Privacy text become links when approved destinations are configured. See [Auth setup](AUTH_SETUP.md).

Present compatibility as interest and activity overlap. The hero shows a group of hikers with a **92% activity match** based on hiking and photography. Person examples use an explicit **interest match** label. Use candid group scenes for shared activities and individual portraits for profile examples. The current landing features Alex's horror, photography and hiking interests, a language exchange community, live music, tennis and photo walks. The sample results, categories and map filters use corresponding imagery and descriptions.

## IRL-104 authentication surfaces

The approved Electric Iris registration board governs both entry pages. At 1088 px and up, `AuthShell` splits the screen between the form and the illustrated map with fictional activity and compatibility cards. From 601 to 1087 px, a compact route-and-wordmark banner sits above the form. At 600 px and below, Back and the wordmark lead into a single scrollable column. The components reuse the existing public map, brand assets, Inter and light/dark tokens. The illustration is separately rendered decorative content.

`AuthForm` provides accessible labels, password-manager autocomplete, visible focus, password reveal, pending and field error states. The same shell wraps confirmation, recovery, reset and legacy account linking. Standard controls use public brand colors; the provider controls use the official Google mark and typeface and Apple light/dark artwork. See [Authentication setup](AUTH_SETUP.md) for provider activation and legal-link requirements. [Login and Register review captures](review/irl-103-104/).

## Sprint 2.1 Home Feed V2 and application navigation

Home inherits the Electric Iris neutral surfaces, Inter, and the existing wordmark from `components/landing/landing.module.css`. The light and dark layouts use the same responsive hierarchy. Photos and actual shared interests supply context. Open plan and profile cards through their existing detail routes.

- At 1080 px and up, Home uses a sticky icon rail, a center feed, and a right column ordered Your plans, People to meet, and Communities for you.
- Below 1080 px, the wordmark and Inbox sit in the header. The next confirmed plan moves above the activity strip. The primary icons move to bottom navigation with safe-area padding. Profile opens the account drawer and the drawer includes the existing theme selector and notifications.
- Below 640 px, the upcoming activity strip shows a partial next result and scrolls horizontally. Missing media uses a neutral activity category icon or initials. Match percentages use green at 85%, Iris from 70% through 84%, and neutral text below 70%. They represent compatibility for shared interests and activities.
- Use `components/application-navigation/application-navigation.tsx` inside a surface that provides the shared theme tokens. It handles named icons, active links and unread counts, and accepts the existing composer and logout action. The Home page uses the compact variant of the existing post card. The navigation and compact feed have keyboard focus states and 44 px primary targets.
- Each module has a loading, empty and error state. Keep the small-screen recommendation paths in Discover (People) and Communities. [Home Feed V2 screenshots](review/irl-home-v2/) use synthetic data in the actual authenticated interface.

## Sprint 2.2–2.4 plan screens

- The wizard uses three numbered steps followed by a review with links back to each section. Basics pairs the form with a live cover preview on desktop. Smaller screens stack the controls and preview. When & where uses a manual venue and city preview. Its date and time use the same Belgrade calendar as Home.
- Plan details use a wide category or uploaded cover, a compact facts list, eligible avatars and a separate action column on desktop. Tablet and mobile stack those sections. Hosting, Going, Full, Cancelled and Ended have visible text labels. Leave and Cancel require confirmation in a dialog that opens as a bottom sheet on narrow screens.
- My Plans groups upcoming items chronologically and shows a linked monthly calendar on desktop. Historical plans link to the detail page and label participation as signed up. The desktop host workspace separates the roster from capacity and settings. The roster keeps the host in a single Host row.
- Create, Manage and Edit reuse the shared Inter font, Electric Iris tokens and Home navigation. The illustrated map, draft controls, end time, dedicated plan chat, Moments actions and participant-removal menus in the boards have no corresponding control in this batch. Past plan cards open the detail route at all widths. Restricted plans use category artwork. Edits keep the existing audience, and the change dialog directs hosts to contact participants separately.

[Sprint 2 plan review captures](review/sprint-2-plans/).

## Sprint 2.5 Unified Create

- The global Create shortcut opens `/create` with Plan selected. All four forms share one Create header and the Plan, Post, Alert, Poll selector. Community shortcuts preserve their community scope. Community creation stays on the Communities page.
- Post uses the final Unified Post Composer board. The photo spans the composer width and opens its crop, replace, and remove actions when selected. An empty photo area opens the file picker. On small screens, the composer and its publish action scroll with the form.
- Description, entered location, experience date, and optional compatible hosted plan use existing post data. Friend tags need a post-to-user relationship. Connections uses the existing followers-and-friends policy. New restricted uploads use authenticated delivery from a configured private bucket.
- The Plan form keeps the existing wizard and review. Alert and Poll use the same controls and typography. An in-app Back, Close, or type switch requests confirmation before discarding unsaved changes. In the Plan wizard, Back from a later step keeps the draft and returns to the preceding step.
- Edit Plan exits to the corresponding Plan Details. My Plans links from both Home variants and Profile. Its Back link uses the known entry context and falls back to Home.

## Sprint 3 Discover and Map

- Discover uses the Home Feed V2 navigation and Electric Iris tokens with Inter, including the existing System, Light and Dark preferences. Search stays above a compact List/Map switch and city selector. The category row scrolls horizontally on narrow screens. Plans use two columns on desktop and one column below 1080 px. People and communities use full-width result rows. Interest matches use soft green at 85–100%, Electric Iris at 70–84%, and neutral gray below 70%.
- The search button and Enter run keyword search. The sparkle button explicitly submits to the existing AI integration and shows a pending or error state. Dates and activity categories filter plans. AI results remain available when switching views during the current Discover visit.
- MapLibre GL JS uses OpenFreeMap Liberty in Light and OpenFreeMap Fiord in Dark, with automatic System updates. Basemap configuration lives in `lib/basemap.ts`. Standard map controls preserve provider attribution. Venue pins use category cues and available cover photos. At lower zoom, numbered clusters expand into venues. Selecting a venue reveals its filtered plans and their confirmed capacity. Tablet and mobile place the panel below the map. The in-area list and Discover List provide keyboard-accessible alternatives.
- Date filters use the selected city's local calendar. The map defaults to Today and Tomorrow. Its latest eligible start is strictly before midnight after the seventh local day. List defaults to any upcoming date. Moment density stays unavailable until venue-tagged public Moments and explicit map-sharing permission are implemented.
- Create and Edit retain manual venue text. Public plans in a supported city can explicitly pin a public meeting point or reuse one from an upcoming eligible plan. Changing venue, city, country or audience clears the selected point. The geographic contract in `lib/discover.ts` separates coordinates, venue groups and view filters from the web map renderer. Coordinates are a plan's opt-in meeting point, with no personal GPS tracking or business ownership implied.

## Sprint 3.6 Location pickers, directions and heat

- Use the shared combobox for city-only selection or venue/address entry. Limit profile and community locations to the city and country. Preserve existing text, keep optional fields optional, and clear previous confirmation when the related fields change. Venue lookup can fall back to manual text. Plans can opt in to sharing a selected point or place a public pin in the existing map picker.
- Suggestions show the location and formatted address, with Geoapify and source attribution. Keyboard users can move through suggestions with the arrow keys, select with Enter, and dismiss with Escape. Loading, provider failure, quota and empty states remain inline.
- Authorized content details offer Copy address and appropriate external map and directions links. Public pins supply the destination coordinates. Restricted addresses stay inside the authorized app view unless the viewer copies them.
- Activity Heat overlays the existing OpenFreeMap basemap and leaves venue markers and clusters interactive. The legend describes relative density of upcoming public plans. Each eligible plan adds one point, including multiple plans at a shared venue. Empty results show an explicit status. Public Moments density remains separate.

## Sprint 5 profiles, connections and business

- Profile pages use the existing application navigation. The compact header combines the avatar, name, username, city, bio and relevant actions. The activity feed and communities sit side by side on larger screens and stack on mobile. Owner-only Edit, Settings, My Plans and Business links stay in the profile. The editor uses labelled fields, searchable checked interests, Save and Cancel, and a discard confirmation. City lookup exposes city and country only.
- Connections use compact rows with clear Received, Sent and Connected states. Pending and accepted requests use explicit actions. Existing follows remain accessible as their own relationship controls. Safety actions have distinct labels.
- `components/match-badge.tsx` shares the soft green (85–100%), Electric Iris (70–84%) and neutral (below 70%) tiers on Home, Discover and Profiles. Match Details describes real matching signals and shows only eligible shared items. Its tone is about shared interests and activities.
- Business Profile and event forms reuse Inter, Electric Iris, responsive panels and the shared address picker. Business Profiles display an Unverified label even when their coordinates are confirmed. Business events use a building icon and Business event label in the list and map preview. Booking opens the business’s external link. User Plans can be created from a business venue or event and retain their own participation. Event listings do not add heat points.
- Business screens use the established component patterns. The profile editor omits a global search field. The separate Connections search stays in its hub. [Sprint 5 review captures](review/sprint-5-profiles-business/) use synthetic data in the actual application.

## Sprint 5.6 onboarding

- Both paths share a focused Electric Iris shell, Inter, IRL Now wordmark, theme selector, clear Back/Continue controls and step progress. Desktop and tablet use responsive interest cards backed by the real interest catalog. Mobile uses compact selectable rows. Personal details, city and privacy follow the six-screen board, including the completion screen and Home entry.
- The personal age step checks a valid date and saves an eligibility timestamp. The reviewed code did not contain an age threshold. This implementation uses 18 pending product review. The date is discarded and does not appear in a profile. Private visibility is the initial choice. The city picker stores city and country only. Map sharing remains a separate choice on each public plan.
- Business onboarding uses business details and images, a confirmed public venue, and a dedicated contact and updates step. The sign-in email stays in account settings. The public contact email uses the existing business contact field, and the update preference is private. The business workspace uses compact branded navigation without requiring a personal profile.
- Used `IRL Now onboarding flow` and `Responsive interest selection board`. The four other requested boards were unavailable in the local design folder. Business screens reuse the approved application panels and controls.

## Sprint 6 business account review

- The business dashboard uses the shared Electric Iris surface, Inter, existing plan buttons and responsive panels. A logo and optional banner identify the profile. Shortcuts wrap to available width and open real event, public profile, edit and team sections. Owners see sent invitations separately from accepted managers. Empty event, team and invitation sections describe the actual state.
- Business onboarding and Edit Business Profile show selected or saved images. The editor previews both the logo and banner when reopened. Oversized selections are resized before the save request, with an inline error if the browser cannot prepare an image. A successful replacement uses a new public image URL.
- Team autocomplete shows the avatar, display name and @username. It supports arrows, Enter and Escape and announces loading, empty and unavailable states. Only visible personal profiles appear in suggestions. An exact username can still be entered for the existing invitation flow.
- Pending manager and ownership invitations share one card between Notifications and Business Management. Cards show the business and requested role, offer Accept and Decline, and confirm ownership transfers. The navigation indicator distinguishes pending invitations from unread activity. Pending invitations remain actionable until accepted, declined or cancelled.

## Sprint 6 inbox, conversations and notifications

- Inbox uses the shared application navigation and Electric Iris tokens. A searchable conversation list and All, Direct and Groups filters sit beside the open conversation from tablet widths. Phones show the list or conversation with a Back to Inbox control. Preview and unread indicators represent stored messages.
- Direct and community chat reuse the timeline, compact composer and conversation details. Incoming bubbles use a neutral surface and outgoing bubbles use the Iris tint. Failed sends retain the draft and related reply or attachment and expose a Retry action. Direct chat uses the existing profile destination when visible. Community chat links to the community and its next eligible plan. Plan chat links to the original plan and uses the confirmed Going count.
- Shared plan links render a card only for viewers authorized to open the plan. Plan chat uses text and plan links. Community attachments and per-room mute controls in the reference boards have no supported backend in this iteration. Direct image uploads use an authorized private endpoint when storage is configured.
- Notifications use All and Unread filters, Today and Earlier groups and explicit read and dismiss controls. Opening the center keeps unread records unread. Actionable business invitations reuse the existing card and stay visible until resolved.
- References reviewed were the five local Inbox, private chat, Karting Crew community chat, Karting night plan chat and Notifications boards. Runtime browser review remains pending.

## Sprint 7 IRL Now Mode

- The Home feed toolbar has the compact Electric Iris entry for IRL Now. It opens an availability bottom sheet on phones and a dialog on wider screens. The Home control shows remaining availability during an active session. Discover uses its existing navigation. The panel links to the dedicated Now page for plans and Smart Invites. Both views share the availability form and the application’s Light, Dark and System themes.
- Personal Onboarding, Edit Profile, Now and the Plan wizard reuse the same searchable catalog. The picker groups categories, displays the selected interests, and uses labelled pressed states for optional favorites. Discover uses the same names and aliases for keyword search and suggestions. Onboarding shows popular interests first.
- Smart Invite cards distinguish accepted people, target capacity, open seats and recruitment status. Accept, Skip and Leave have explicit labels. Starting, closing, ending and cancelling have confirmation. Notifications display pending Smart Invites alongside existing business invitations.
- Smart groups use the shared conversation timeline and composer. Group context contains the start, location at area level or online, current roster, pinned decision and the joining member's private catch-up. Ordinary Plan Chat stays writable through scheduled start with explicit host end and cancellation controls available from Manage plan.
- The written Sprint 7 brief and existing Electric Iris system guided this implementation. The local design folder had no clearly identified Sprint 7 boards. Viewport, theme and screenshot review remain open.

## Sprint 8 Moments and social feed

Visual sources are the existing Design Logbook v1.6 and the local boards *Create a public karting moment* and *irlnow moments: karting and city discovery*. Moment creation reuses the Unified Create selector, authenticated navigation, Electric Iris tokens, Inter, and the existing photo crop, replace and remove controls. Caption, venue and audience follow the photo. Experience date, eligible plan and friend tags sit under More options. Public map sharing begins unchecked and requires a public audience and confirmed public venue.

Home, Profile and Communities use the shared photo-first post card. The Nearby and Connections views at /moments reuse this card and the post detail interaction model. Keep the experience date distinct from publication time. A past plan link conveys plan context without asserting attendance.

Discover adds Moments beside Plans and Business Events. Round photo markers and grouped venues reuse the existing map, map controls and token-based surface styles. Venue selection opens the desktop details panel or mobile bottom sheet. View place opens the confirmed venue in the existing directions flow. Moments heat represents recent eligible public venue shares. Plans heat represents upcoming public plans. The legends explain both measures and distinguish them from live presence.

Organic updates use the business name and eligible venue or event context. The business dashboard provides the publishing form and manages existing updates. Public profiles and Home reuse the business update card. Interactive screenshot, keyboard and viewport/theme review remain open.

## Sprint 9 membership and business management

Membership reuses the authenticated application shell and Electric Iris controls. Free and Premium sit side by side where space allows and stack on narrow screens. The current entitlement, expiration and remaining AI allowance appear before sandbox pricing. The welcome message uses an accessible dismissible dialog tied to the stored gift and dismissal.

Keep learned interest suggestions separate from public profile interests. Organic personalization, promotion personalization, regional travel discovery and analytics have separate account controls. Destination events appear in a separate Discover List section, with their own geographic scope and the current date and category constraints. The map stays in its existing viewport.

Business Insights and Promotions sit inside Business Management. Reports present period-specific aggregates and a daily impression chart with accessible labels. Campaign drafts show owned content, date and budget terms and a labeled preview. A complete sponsored card uses an explicit Sponsored label, arrives only after an organic feed run, and exposes Hide and Report. The same surface and status tokens adapt to Light, Dark and System.

Browser visual and assistive-technology acceptance remain open. Sprint 10 supplies the separate operational and admin screens.

## Sprint 10.1 staff portal

The staff portal has a desktop-first sidebar that collapses to a compact navigation row on smaller screens. It reuses Inter, Electric Iris controls and the global Light, Dark and System preference. Authentication uses a focused screen without the sidebar. Staff management shows the role, status and invitation expiry together. Authentication and audit states use text as well as color. Theme and visual acceptance are tracked in Progress.

## Legacy authenticated implementation

`app/globals.css` currently defines a legacy dark palette: primary `#4f46e5`, accent `#22c55e`, background `#0b1020`, surface `#12182b`, card `#172036`, border `#26314f`, primary text `#f8fafc`, secondary text `#94a3b8`, danger `#ef4444`. It also uses glass panels, glows, gradients and particles that differ from the approved direction.

`--font-inter` currently resolves to Segoe UI/Helvetica/Arial, and `--font-sora` to Trebuchet MS/Avenir Next/Segoe UI. Tailwind v4 provides the existing layout utilities. Shared legacy surfaces, neutral utility colors, form fields and menus resolve through the current theme in `app/globals.css`. Screens keep their existing layout.

## Theme preference

The root layout reads the validated `irl-theme` preference cookie and renders the root theme attribute before paint. CSS follows the device scheme in System mode, including live scheme changes. Explicit choices apply immediately and persist on the same browser across navigation, refresh and future visits. No local-storage bootstrap or hydration suppression is required. The same labelled selector appears in the landing footer, authentication shell and account Settings.

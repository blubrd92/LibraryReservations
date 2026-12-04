# CLAUDE.md - Library Reservations

## Project Overview

A web-based library resource reservation/scheduling system. Staff use it to manage bookings for library rooms, equipment, and other resources. Built as a single-page application with vanilla JavaScript and Firebase (Firestore + Auth) as the backend.

**There is no build step or bundler.** The app runs directly as static files served to the browser. npm is used only for the dev-side test runner (Jest).

## Keeping this file accurate

This document drifts as the code moves. To keep it trustworthy, it deliberately avoids hard line numbers in prose and treats counts/sizes as regenerable snapshots. When you edit the code, follow these rules:

- **Reference section markers and function names, not line numbers.** The `// --- SECTION ---` markers in `app.js` and function names are stable anchors that survive edits; line numbers are not. The Section Map below lists approximate line numbers as a convenience only — search for the marker text to jump, and don't treat the numbers as exact.
- **Regenerate volatile numbers instead of trusting them.** Counts and file sizes in this file are point-in-time snapshots. Re-derive them with:
  - File sizes: `wc -l app.js utils.js utils.test.js index.html styles.css`
  - Test count: `npm test` (see the "Tests:" summary line)
  - Utility function list/count: the `module.exports` block at the bottom of `utils.js`
  - app.js section markers: `grep -n "// --- " app.js`
- **Update this file in the same change that adds a feature.** If you add a resource setting, booking field, section, or utility, update the matching part of this doc (Section Map, Firestore Data Model, and/or Common Tasks) alongside the code.

## Tech Stack

- **Frontend:** Vanilla HTML/CSS/JavaScript (no frameworks)
- **Backend:** Google Firebase (Firestore NoSQL database + Firebase Authentication)
- **External CDN dependencies loaded in index.html:**
  - Firebase SDK v8.10.1 (app, auth, firestore)
  - marked.js (Markdown rendering for the info sidebar)

## File Structure

Approximate sizes (run `wc -l` for current values — see "Keeping this file accurate"):

```
app.js         (largest, ~6,700 lines) - Application logic (DOM, Firebase, UI interactions)
utils.js       (~580 lines)            - Pure utility functions (testable, no DOM/Firebase deps)
utils.test.js  (~950 lines)            - Jest tests for utils.js
index.html     (~780 lines)            - HTML markup, ~15 modal/overlay dialogs, UI structure
styles.css     (~1,060 lines)          - All styling (layout, grid, modals, components)
firestore.rules                        - Server-side access control (the real security boundary)
package.json                           - Dev dependencies (Jest only)
README.md                              - User-facing project summary
```

**`utils.js`** is a dual-mode file: it defines globals when loaded as a `<script>` tag in the browser, and exports via `module.exports` when required by Node/Jest. This is the place for all pure, testable logic. When adding new utility functions, put them here rather than in app.js.

> **Note on color palettes:** The 5 color palettes (`default`, `warm`, `slate`, `ocean`, `accessible`) are **not** in `styles.css`. They are defined as the `COLOR_PALETTES` object near the top of `app.js` — each palette is an array of accent/chart colors selected per resource via `colorPalette`.

## Architecture

### How It Works

1. User logs in with a shared password. The app authenticates via Firebase Auth using one of two hardcoded internal emails to determine the role (admin vs. staff/viewer).
2. The app loads the resource list from a single Firestore document (`system/resources`).
3. A real-time listener subscribes to the `appointments` collection, filtered by the current resource and date range.
4. The grid is rendered as DOM elements. Bookings are positioned as absolutely-positioned overlays on top of time-slot cells.
5. Users interact via drag-to-create, drag-to-move, resize handles, and modal forms.

### Authentication & Roles

- **Admin role:** email `staff@library.internal` (the `STAFF_EMAIL` constant) - can edit all resources, access admin panel
- **Staff/Viewer role:** email `viewer@library.internal` (the `VIEWER_EMAIL` constant) - can edit non-admin-only resources, no admin panel access
- Login uses a Firebase account password (set on the accounts in the Firebase console), not a value in the source. `doLogin()` tries the admin email first, then falls back to the viewer email.
- The admin panel and delete-confirmation prompts are gated by the `ADMIN_PASS` constant in app.js — a **separate** client-side password from the login. This is a speed bump only: it ships in app.js and is readable in the browser.
- **Real access control is enforced server-side by Firestore Security Rules** (`firestore.rules`), which require authentication for all access (including the `presence` collection) and block destructive writes to `system/resources` (an empty/missing list is rejected). Never rely on client-side checks alone for security.

### Firestore Data Model

The app uses two collections plus a handful of singleton documents under `system/`.

**`system/resources` (single document)** — the resource catalog. The whole list is stored in one document and every save fully overwrites it (guarded against destructive empty writes both client-side and in the rules).

```
{
  list: [
    {
      id: string,                    // e.g. "res-default"
      name: string,                  // display name
      viewMode: "week" | "day",      // grid layout mode
      hours: number[14],             // operating hours: [Sun_start, Sun_end, Mon_start, Mon_end, ...]
      maxDuration: number,           // max booking hours (e.g. 2)
      closuresByYear: {              // keyed by year string
        "2025": [{ date: "YYYY-MM-DD", endDate?: "YYYY-MM-DD", reason: string }]
      },
      subRooms: [                    // only used when viewMode = "day"; stored shape:
        { id: string, name: string, active: boolean, displayOrder: number }
      ],
      colorPalette: string,          // key into COLOR_PALETTES: "default" | "warm" | "slate" | "ocean" | "accessible"
      useQuarterHour: boolean,       // 15-min vs 30-min slots
      hasStaffField: boolean,        // enable staff assistance tracking
      staffNames: string[],          // configured staff/volunteer names for this resource
      defaultShowNotes: boolean,
      allowRecurring: boolean,
      confirmFutureBooking: boolean, // ask "is that the day you meant?" before booking tomorrow or later
      sameDayNameCheck: boolean,     // warn when a new booking's name resembles one already booked that day
      sameDayNameLimit: number,      // bookings allowed per patron per day before the warning shows (>= 1)
      sameDayNameSensitivity: string,// "strict" | "standard" | "loose" (see namesLookAlike in utils.js)
      sameDayNameMessage: string,    // custom warning text; "" = built-in default
      sameDayNameConfirmSave: boolean, // also ask "Save anyway?" when Save is clicked
      advanceLimitEnabled: boolean,
      advanceLimitDays: number,
      advanceLimitAdminBypass: boolean,
      adminOnly: boolean,            // restrict to admin role
      cosmeticCloseMinutes: number,  // display closing time N minutes early (0 = disabled; capped at 15)
      anonymityBufferMonths: number, // 0-3; how long patron names are kept before the janitor scrubs them
      enableSidebar: boolean,
      sidebarText: string,           // Markdown content for info sidebar
      lastScrubbedWeekKey: string    // janitor bookmark (written by runLazyJanitor, not user-facing)
    }
  ]
}
```

Notes:
- `subRooms` `_arrayIndex` is **not** stored — it is added at read time by `getActiveSubRooms()`.
- Legacy formats are migrated on load: a comma-separated `subRooms` string (`migrateSubRooms`) and a flat `closureDates` array (`migrateClosureDates`).

**`appointments` collection** — one document per booking.

Document ID format: `{resId}_{weekKey}_{dayIndex}_{startTime}` or `{resId}_{weekKey}_{dayIndex}_{startTime}_{subRoomIndex}`

- `weekKey`: `YYYY-MM-DD`, zero-padded, the Sunday that starts the week (produced by `getWeekKey`)
- `dayIndex`: 0-6 (Sunday=0 through Saturday=6)
- `startTime`: float (e.g. 10.5 = 10:30 AM)
- `subRoomIndex`: integer, only present for day-view resources with sub-rooms

```
{
  name: string,           // patron/event name
  duration: number,       // hours (e.g. 1.5)
  notes: string,
  showNotes: boolean,     // display notes on the grid
  hasStaff: boolean,
  staffName: string,      // only meaningful if hasStaff
  seriesId: string        // only for recurring bookings, links the series
}
```

- **There is no `createdAt` field** — bookings are not timestamped. All position/time information is encoded in the document ID.
- The janitor rewrites old bookings in place: it sets `name` to `"Anonymized Patron"`, clears `notes`, and adds `isScrubbed: true`.

**`presence` collection** — short-lived "someone is booking this slot" markers. One document per browser tab, ID = a random per-tab session ID (logins are shared, so there is no per-person identity). Written while the booking modal is open on an empty slot, deleted when it closes.

```
{
  resId: string, slotId: string,   // slotId = the would-be booking document ID
  weekKey: string, dayIndex: number, start: number, duration: number,
  subIndex: number | null,
  updatedAt: timestamp             // heartbeat; readers ignore holds older than PRESENCE_TTL_MS
}
```

**Other `system/` documents:**
- `system/resourceBackups` — resource-config version history (`{ versions: [...] }`), newest first, capped at `RESOURCE_BACKUP_LIMIT` (20). Appended on every successful settings save; restorable from the admin "Version History" panel.
- `system/janitor` — anonymization checkpoint (`{ lastRunMonth }`), so the janitor runs at most once per month per session load.
- Stats cache documents — year and monthly booking caches created on demand by the stats code.

**Important:** The booking document ID encodes its position (resource, week, day, time, sub-room). Moving a booking means deleting the old document and creating a new one with a different ID.

## app.js Section Map

The file is organized into labeled sections. **Search for the marker text to navigate** — the line numbers below are approximate and drift as code changes (regenerate with `grep -n "// --- " app.js`).

| ~Line | Section Marker | What It Contains |
|------|---------------|-----------------|
| ~1 | `// --- FIREBASE CONFIG ---` | Firebase initialization, auth constants (`STAFF_EMAIL`, `VIEWER_EMAIL`, `ADMIN_PASS`), `COLOR_PALETTES` |
| ~49 | `// --- STATE ---` | Global state (resources, `allBookings`, drag/selection/resize state objects, `statsBookingsCache` + `STATS_CACHE_TTL`) |
| ~170 | `// --- AUTH ACTIONS ---` | `doLogin()`, `doLogout()`, `canEditResource()`, `setupRealtimeListeners()` |
| ~229 | `// --- RESOURCE VERSION HISTORY ---` | `backupResourceList()`, backup modal, in-app restore from `system/resourceBackups` |
| ~354 | `// --- CORE LOGIC ---` | `loadBookingsForCurrentView()`, `handleResourceUpdate()`, navigation, `loadVersion` stale-callback guard |
| ~566 | `function renderGrid()` | Main grid rendering. Builds time slots, positions booking overlays, attaches event listeners |
| ~1066 | `// --- CURRENT TIME INDICATOR ---` | Red time-indicator line for today: full width in day view, today's column only in week view (`setupTimeIndicator`, `placeTimeIndicator`, `findTodayColumnIndex`), plus the in-progress booking's "Now" pill, notches and start pulse (`updateNowMarkers`) |
| ~1160 | `// --- JUMP TO NOW (Alt+N) ---` | `jumpToNow()` and `drawNowFlash()`: go to today, scroll now into view, briefly highlight the current slot and the hour after it |
| ~1125 | `// --- DRAG-AND-DROP HANDLERS ---` | Moving existing bookings via drag. Validation, conflict checking, drop confirmation |
| ~1790 | `// --- DRAG-TO-CREATE HANDLERS ---` | Creating new bookings by clicking and dragging on empty slots |
| ~2188 | `// --- RESIZE HANDLERS ---` | Changing booking duration by dragging the bottom edge |
| ~2506 | `// --- RESCHEDULE MODE ---` | Multi-step rescheduling: enter mode, navigate to target day/week, click to place |
| ~2766 | `// --- FUTURE-DATE CONFIRM ---` | `confirmFutureBooking()` gate (per-resource setting) shown before the booking modal opens for a future day |
| ~2780 | `// --- SAME-DAY NAME WARNING ---` | Per-resource advisory note under the name field (`renderSameDayNameWarning`, `getSameDayNameHit`) and the optional save-time `#sameDayConfirmModal` |
| ~2793 | `// --- BOOKING PRESENCE ---` | "Being booked…" overlays for other users: `presence` listener, hold write/heartbeat/clear, `computeGridBlockRect()`, `renderPresenceHolds()` |
| ~2944 | `// --- MODAL & SAVE ---` | Booking modal (`openBookingModal`), `saveBooking()`, `saveRecurringBooking()`, recurring pattern logic |
| ~3468 | `// --- ADMIN PANEL ---` | Admin settings UI (`loadSettingsForEditor`), resource management, sub-room editing, staffing config |
| ~3954 | `// --- CLOSURE DATE MANAGEMENT ---` | Add/remove closure dates, year-based storage, apply closures across resources |
| ~4358 | `// --- STAFF NAME LIST MANAGEMENT ---` | Configure staff/volunteer names per resource, apply across resources |
| ~4458 | `// --- STAFF NAME DRAG-TO-REORDER ---` | Drag-to-reorder for the staff/volunteer name cards (mirrors sub-room cards) |
| ~4669 | `// --- NEW RESOURCE WITH IMPORT OPTION ---` | Creating resources with option to clone settings from existing ones |
| ~4862 | `async function deleteResource()` | Delete resource with password protection |
| ~4916 | `async function saveAllSettings()` | Main settings save; also calls `runLazyJanitor()` on the saved resource |
| ~4995 | `checkAndRunJanitor()` / `runLazyJanitor()` | Monthly janitor gate + the batched anonymization worker |
| ~5153 | `// --- BOOKING POPOVER & HIGHLIGHTS ---` | Hover popover (`showBookingPopover`), highlighting, `deleteBooking()` with series-aware logic |
| ~5309 | `// --- UTILITY FUNCTIONS ---` | `closeModal()`, `createDiv()`, `showLoading()`, modal toggles, advance-limit checking |
| ~5449 | `// --- STATS FUNCTIONS ---` | Statistics modal: summary tiles, year calendar (twelve month cards: `drawStatsCalendar`, `fitStatsGrid`), dashboard charts, shared hover tooltip (`statsTipAttrs`), CSV export (to end of file) |

## Key Patterns & Conventions

### DOM Manipulation
- All UI is built with direct DOM manipulation (`document.createElement`, `innerHTML`).
- Modals are shown/hidden by toggling `style.display` between `'flex'` and `'none'`.
- The grid is fully re-rendered on every data change via `renderGrid()`.

### Data Flow
- Firestore real-time listeners (`onSnapshot`) update the in-memory `allBookings` map and trigger `renderGrid()`.
- Resources are stored in-memory in the `resources` array and synced to the single `system/resources` document.
- A `loadVersion` counter (incremented per load request) prevents stale listener callbacks from overwriting newer data.
- `classifyResourceSnapshot()` / `shouldPersistResourceList()` (in utils.js) guard against a transiently empty/missing `system/resources` document silently wiping real configuration.

### Slot ID Convention
Slot IDs encode position: `{resId}_{weekKey}_{dayIndex}_{time}[_{subRoomIndex}]`. This is used both as Firestore document IDs and as HTML `data-slot-id` attributes. Many functions parse these IDs (`parseSlotId`) to extract day index, time, etc.

### Booking Overlay Positioning
Bookings are not grid cells — they are absolutely-positioned `.booking-float` overlays placed on top of the 30-minute DOM slots. The DOM only ever renders 30-minute slots; 15-minute (quarter-hour) bookings are positioned *within* a slot, not given their own rows. The time→pixel mapping lives in `renderGrid()`:

- `slotHeight` is the **measured** start-slot rect height. Rows use `grid-auto-rows: 1fr`, so heights are fractional and collapse to the 30px `min-height` on a full schedule.
- **Top** = measured slot top + a half-slot offset for `:15`/`:45` starts + a small symmetric `gap`.
- **Height** = `duration * 2 * slotHeight - gap * 2`, with a small floor so a 15-minute block never exceeds its half-slot on compact rows.
- The half-slot offset is aligned to the dashed midline drawn by `.quarter-hour-slot::before` (`50% - 0.5px` of the padding box, ≈ `slotHeight/2 - 1`), and `container.clientTop`/`clientLeft` are subtracted because absolute `top`/`left` resolve against the padding box while the measured rects are border-box.

The grid's first row is the earliest opening hour among *open* days. A closed day is saved as start = end (the admin "Closed" checkbox writes 0-0), so it must be skipped: `renderGrid()` does this inline and the drag handler uses `getGridStartHour()` (utils.js). A past version of `handleBookedSlotDragOver()` included closed days, so on any resource with a closed weekday the drag target box jumped to the top of the column while the pointer was over a booking.

**Known duplication / candidate refactor:** this same math is copied — with small variations — into `computeGridBlockRect()` (BOOKING PRESENCE section; a faithful container-relative copy of the `renderGrid()` math, and the natural starting point for a shared helper), the drag-move highlight (DRAG-AND-DROP HANDLERS section), the drag-to-create overlay (DRAG-TO-CREATE HANDLERS), and the resize overlay (RESIZE HANDLERS). Only the `renderGrid()` copy currently carries the alignment corrections above, so the interactive previews can sit ~1px off from where the block finally lands. If you touch this geometry again, strongly consider extracting a single `computeBlockRect(...)`-style helper (ideally pure, in `utils.js`, so it can be unit-tested) and pointing all four call sites at it — the scattered copies are what made a past 15-minute-block alignment bug hard to find. The sites differ in inputs (a measured `positions[]` array vs. a `gridRowRect` vs. a raw `slotRect`) and coordinate space (the render is container-relative; the previews are body-appended / viewport-relative), so unifying them is a real refactor, not a copy-paste.

### State Objects
Three state objects track interactive operations:
- `dragState` - dragging an existing booking to a new slot
- `selectionState` - drag-to-create a new booking
- `resizeState` - dragging the bottom edge of a booking to change duration

Each follows the pattern: start handler sets state, move handler updates visuals, end handler shows confirmation or saves.

### Reschedule Mode
Distinct from drag-to-move. Allows navigating to a different week before placing a booking. Flow: enter reschedule mode → navigate to target date → click target slot → confirm. Managed by the `rescheduleMode` state object.

In the booking modal the entry point lives in its own `#rescheduleRow` below the Save/Delete/Cancel row, as an outline button labelled "Move to another week…" (or "…day…" for day-view resources) beside a hint that drag handles moves within the visible view. This is deliberate: staff kept reading a prominent "Reschedule" button as *the* way to move any booking. `openBookingModal()` sets the label and hint per `viewMode`, and shows the row under the same conditions that make a booking draggable in `renderGrid()` (`canEdit && !locked`), so the hint is never wrong.

### Settings Editor Working Copies
The admin settings editor never mutates the live `resources` objects while editing. Sub-rooms (`editingSubRooms`), closure dates (`editingClosures`), and staff names (`editingStaffNames`) are per-resource working copies initialized by `loadSettingsForEditor()` and folded into the list only by `saveAllSettings()`. A snapshot taken at load time (`captureSettingsSnapshot`) backs the unsaved-changes guard: Cancel, Escape, and switching resources confirm before discarding, and the resources realtime listener skips refreshing a dirty editor. The "apply to other resources" flows are the deliberate exception — they write the *target* resources to Firestore immediately (sourced from the working copy), while the edited resource itself still waits for Save. If you add a new list-like setting to the editor, follow this pattern rather than mutating the live resource.

### Future-Date Confirm
When a resource has `confirmFutureBooking` on, both new-booking entry points (the slot `onclick` in `renderGrid()` and `endSelection()` for drag-to-create) route through `confirmFutureBooking(res, weekKey, dayIdx, proceed)`, which shows `#futureBookingModal` for any day after today (`getDaysFromToday` in utils.js) and only then opens the booking modal. Moves and reschedules are not gated; they have their own confirmation modals. Related: `handleResourceChange()` resets the view to today when switching from a week-view resource to a day-view one.

### Same-Day Name Warning
When a resource has `sameDayNameCheck` on, typing in the booking modal's name field (`oninput`, debounced `SAME_DAY_NAME_DEBOUNCE_MS`) runs `findSameDayNameMatches()` (utils.js) over `allBookings` for the same resource, week and day. That map already holds the whole week (week view) or every sub-room of the day (day view), so the check costs no Firestore reads and spans sub-rooms. Once the match count reaches `sameDayNameLimit`, `#sameDayNameWarning` shows the resource's `sameDayNameMessage` (or `DEFAULT_SAME_DAY_NAME_MESSAGE`) and each match's name, time and sub-room. It applies to new bookings only (`bookingModalIsNew`), skips scrubbed bookings, refreshes when the bookings listener fires, and is reset by both modal openers and `closeModal('bookingModal')`. With `sameDayNameConfirmSave`, `saveBooking()` opens `#sameDayConfirmModal` after its other validations; "Save Anyway" calls `saveBooking(true)`, and "Go Back" takes focus so a reflexive Enter doesn't save through it. Name similarity lives in `namesLookAlike()`: strict (same words in order, ignoring case, accents, punctuation), standard (adds any word order, a one-word name inside a longer one, a shared word plus an agreeing initial, so "Maria L" matches "Maria Lopez", "L. Maria" and "Maria L (tutoring)" but not "Maria C"; filler words like "of"/"the" don't count), loose (adds one-letter typos on words of 3+ letters, two on 7+). It is advisory only: nothing is blocked or stored, and it does not look at other resources.

### Booking Presence (advisory holds)
While the booking modal is open on an empty slot, the tab writes a hold to `presence/{sessionId}` (`setPresenceHold`), refreshes it every `PRESENCE_HEARTBEAT_MS`, and deletes it in `closeModal('bookingModal')` (`clearPresenceHold`). `ensurePresenceListener(resId)` (called from `loadBookingsForCurrentView()`) subscribes to holds for the current resource only; `renderPresenceHolds()` draws them as `.presence-hold` overlays without calling `renderGrid()`, using the layout `renderGrid()` stashes in `lastGridLayout`. Firestore cannot detect a closed tab, so holds older than `PRESENCE_TTL_MS` are ignored (`isPresenceHoldFresh`) and ones older than `PRESENCE_PURGE_MS` are deleted by whoever sees them. Holds never block anything, and every presence failure is swallowed so booking works even if the `presence` rule is not deployed.

The actual double-booking guard is in `saveBooking()`: a modal opened on an empty slot (`bookingModalIsNew`) refuses to save if a booking has since landed there, and new bookings are written in a create-only transaction. Overlapping bookings with *different* start times saved at the same instant are still only caught by the client-side `checkTimeConflict` check.

### Lazy Janitor (Anonymization)
Two functions work together to scrub old patron names based on each resource's `anonymityBufferMonths` (0–3):
- `checkAndRunJanitor()` runs on app load. It uses a Firestore transaction on `system/janitor` (`lastRunMonth`) so the sweep runs at most once per month, then calls `runLazyJanitor()` for every resource.
- `runLazyJanitor(res)` is the worker. `saveAllSettings()` also calls it directly on the just-saved resource. It processes `appointments` in 500-document batches with cursor-based pagination (`startAfter`), resuming from the per-resource `lastScrubbedWeekKey` bookmark, and anonymizes bookings older than the cutoff (`isBookingAnonymized`).

### Stats Caching
Multi-layer caching for statistics performance:
- **Session cache:** In-memory `statsBookingsCache` map with a 5-minute TTL (`STATS_CACHE_TTL`). Invalidated on booking writes.
- **Firestore cache:** Year and monthly cache documents created on demand under `system/`.
- YTD calculations only include bookings up to today.

### Stats Modal Presentation
`renderStatsGrid()` does all the aggregation, fills the summary tiles (`setStatsTile(id, value, sub)` writes `#id` and `#idSub`), stores everything in `statsData`, then calls `renderStatsChart()` for the dashboard. Its month-by-month pass only adds things up and collects per-day records into `statsCalendarModel`; `drawStatsCalendar()` draws the Grid view from that model, so the Dates/Hours toggle (`setStatsDayLabel`) redraws without recomputing. The title bar doubles as the toolbar, and the summary strip (`#statsSummary`) is pinned outside the scroll area, so only `.stats-body` scrolls. Both views are meant to fit one screen: `fitStatsGrid()` picks 6, 4 or 3 month cards across (whichever gives the biggest day cells) and sizes the cells (CSS variables `--sc-cols`, `--sc-cell-h`, clamped to a readable floor) to the space left, and the dashboard is a 12-column CSS grid (`.dash-grid`, panel order and widths set by the `.dash-p-*` classes plus `has-rooms` / `has-staff`) whose two rows stretch to fill the height. The Grid view is twelve month cards laid out as Sunday-first wall calendars (`monthCalendarCells` in utils.js gives each a fixed 6-week layout so cards line up). Staff mostly come to it for a monthly number for a report, so each card leads with the month's total hours, then bookings and % full (with a thin bar); the current month says "so far" and has an accent border, and the header's hover separates hours still upcoming. Days are secondary: color says how full, and the cell shows the date (default) or the hours, per the Dates/Hours toggle; the rest is in the hover. Future days are outlined unless already full, named closures carry a small dot with the name in the hover, today has a dark ring. Hover details come from one delegated tooltip: any element with `data-tip-h` / `data-tip` attributes (build them with `statsTipAttrs(heading, detail)`, which escapes) gets it for free, so new marks should use that rather than `title`. Color: the year calendar is colored by how *full* each day was, not raw hours: `classifyDayFullness()` (utils.js) marks days at or above `STATS_FULL_DAY_PCT` (75%) of their open hours as `.sc-full` (blue) and finished days below the room's quiet line as `.sc-quiet` (amber); everything else is a plain `.sc-normal`, so only the unusual days stand out (staff found an all-blue heat scale hard to look at). Full is absolute; quiet is relative: `getQuietDayCutoff()` sets the line at half the room's median finished open day (`STATS_QUIET_DAY_FRACTION`), rounded to a whole percent, and the legend states it ("Under 15% full", hover explains). A fixed 30% line used to paint half the year amber on rooms that normally run near 30%. If the typical day is empty the line is 0, nothing is quiet and the legend item hides. Today and future days are never "quiet". Hours in the grid, its tooltips and the month totals are plain decimals via `formatHoursDecimal()`, exact to the quarter hour (5.75, not rounded to 5.8), to match the tiles and dashboard. An earlier version used fractions (5¾); staff preferred one number style throughout. The summary facts are ranked by utilization, so they read "Fullest month / Fullest day / Quietest day" and lead with "% full", with hours as "avg x of yh" (a short Sunday can be the fullest day with the fewest hours). The dashboard day-by-hour heatmap keeps its single-hue scale (`.dash-hm-lvl-N`, 0-8); the staff panel is the one categorical chart: stacked monthly bars, one segment per person, colored from `STATS_SERIES_COLORS` in fixed order (a ninth person onward reuses the colors with stripes). Staff copy monthly numbers from it, so `labelStaffSegments()` prints each segment's count inside it when it is tall enough, the month total sits on top, and the hover lists every person. Booking Length is a histogram on an even 15/30-minute axis, labelled at whole hours, so it stays compact however many lengths a resource allows. The resource's `maxDuration` bar is drawn dark (`.is-limit`) and tagged "Limit" while the rest are soft (`.is-soft`), every bar carries its % when there are 12 or fewer. When the limit bar towers over the rest (it is the mode and at least `BREAK_MIN_RATIO`, 2×, the next-tallest), it is cut short to a fixed height with a white `.dash-vbar-break` slash and the other bars are scaled to the next-tallest, so their shape stays readable; its % label and tooltip ("Bar shortened to fit") keep the real value, and the subtitle ends with a note (keyed by a tiny slashed bar, `.dash-break-key`) saying what the slash means. Charts with a Limit tag add `.has-limit`, which gives every axis label the tag's two-line height so all bars share one baseline. When the most common length *is* the limit the subtitle says so ("53% book the full 2 hours, the most this room allows") instead of quoting a median that every booking satisfies. Room Usage (day-view resources with 2+ active sub-rooms) shows how full each room was, on the same `statsUtilScaleMax()` scale, with each room's share of bookings under its bar: shares alone always split near-evenly (three rooms hover around 33%), so they could never show a difference. Per-room hours come from `subRoomHours` (YTD, alongside `subRoomCounts`); each room's open time is the YTD open hours divided by the active room count, since sub-rooms share the resource's hours. It is one row per room (`.dash-rooms`, rows spread to fill the panel, `contain: size` so many rooms scroll inside it instead of making the row taller). Vertical bars were tried and rejected: the panel is two columns wide, and at 1280px the room names and shares collided. Room names stay on one line and trim with an ellipsis on narrow screens; the hover has the full name, hours and booking count. The Weekly and Monthly utilization bars use a stated axis from `statsUtilScaleMax()` (0-100% once the peak passes 50%, otherwise 0-50% or 0-25%) rather than scaling to the tallest bar, so bar height reads as real utilization.

### Keyboard Shortcuts
- **Escape** closes the topmost open modal (priority list in the UTILITY FUNCTIONS section).
- **Alt+N** jumps to now (`jumpToNow()`, JUMP TO NOW section): it goes to today like the Today button, scrolls the grid so "now" is in view, and highlights a forward-looking window for `NOW_FLASH_MS` with a `.now-flash` overlay: from the start of the current booking slot (15 or 30 minutes, per `useQuarterHour`) to an hour later, clipped to opening hours (`getNowFlashWindow` in utils.js). Forward-looking because after Alt+N the question is usually "is it free now, and for how long?"; an earlier clock-hour version spent most of its glow on the past. The window spans across every sub-room in day view and in today's column in week view. The flash is keyed to a start timestamp, not a DOM node, so when the bookings listener re-renders mid-animation `renderGrid()` redraws it via `drawNowFlash()` with a negative `animation-delay` and it carries on where it was. Outside the resource's hours it shows a toast instead. The Today button's tooltip names the shortcut. N was chosen to avoid the known Alt+letter keys on Windows (Chrome: Alt+F/E/D; Firefox menu-bar letters); confirm on a library machine by tapping Alt in Firefox and checking N is not underlined.
- Both Alt shortcuts share one `keydown` listener and the `gridShortcutAllowed()` guard. The guard blocks them while a text field has focus, but deliberately not the header's date box (`isDateBox`): it keeps focus after a date is picked and Alt+letter never types into it, so it used to leave Alt+R / Alt+N dead until the user clicked elsewhere. A shortcut fired from the date box also blurs it, so the next press works too. Date inputs inside dialogs or the settings panel are still covered by the dialog-open check.
- **Alt+R** switches to the next resource, wrapping around at the end (`cycleResource()`, defined just before the BOOKING POPOVER section). It goes through `handleResourceChange()`, so it behaves exactly like picking from the dropdown, and is ignored while a dialog is open, during a drag or reschedule, or while a text field has focus. R was chosen over S because Alt+S opens Firefox's History menu on Windows, and Firefox handles its menu keys before the page can intercept them. There is deliberately no Alt+Shift+R "previous" binding, since Left Alt+Shift is the Windows keyboard-language hotkey.

### Today Marker
In week view, today's column header gets `.header-today` (lighter, red underline) in `renderGrid()`, and the red time line is drawn across today's column only (positioned inline by `placeTimeIndicator()`). Day view keeps the full-width line. The line deliberately sits below booking overlays (z-index 9 vs 10) so it never crosses a patron's name. To make up for that, the booking in progress marks itself (`updateNowMarkers()`, called from `placeTimeIndicator()` on every render and on the 60-second tick): a still white "Now" pill (`.now-pill`, a dot via `.now-pill-dot` on compact or narrow blocks) and `.now-notch` marks at its edges where the line runs underneath. Booking overlays carry `data-now-day` / `data-now-start` / `data-now-end` for this.

Motion is reserved for moments, not states: when a booking *becomes* live while the page is open, it pulses once (`.now-arrive`, three beats over `NOW_PULSE_MS`), tracked per booking id in `nowSeenLive` / `nowPulseStartedAt` so grid redraws never replay it and bookings already live on page load never pulse. Like the Alt+N flash, a re-render mid-pulse resumes it via negative `animation-delay`. Every animation stays under five seconds (WCAG 2.2.2), and under `prefers-reduced-motion: reduce` the pulse is dropped, the Alt+N highlight appears and leaves without blinking, and its scroll is instant. The Alt+N flash sits above bookings (z-index 15).

### Error Handling
- Firestore operations are wrapped in try/catch with `showToast()` for error display.
- A loading overlay (`showLoading(true/false)`) is shown during saves.
- Navigation is debounced (150ms) to batch quick successive clicks.

### Time Representation
- Times are floats: 10.0 = 10:00 AM, 10.5 = 10:30 AM, 10.25 = 10:15 AM.
- Duration is also in float hours: 1.5 = 1 hour 30 minutes.
- `formatTime(val)` converts a float to a display string (e.g. "10:30am").

## Common Tasks

References below use section markers and function names rather than line numbers (search for them in `app.js`).

### Adding a new field to bookings
1. Add the field to the save logic in `saveBooking()` (MODAL & SAVE section), and to `saveRecurringBooking()` if recurring bookings should carry it.
2. Add the control to the modal form in `index.html` inside `#bookingModal`.
3. Populate it in `openBookingModal()`.
4. If it should display on the grid, update the booking overlay rendering in `renderGrid()`.
5. If it should appear in the popover, update `showBookingPopover()` (BOOKING POPOVER & HIGHLIGHTS section).
6. If it should appear in stats/CSV export, update `renderStatsChart()` and `exportStatsCSV()` (STATS FUNCTIONS section).

### Adding a new resource setting
1. Add the form control to the admin panel in `index.html` inside `#settingsOverlay`.
2. Load the value into the control in `loadSettingsForEditor()` (ADMIN PANEL section).
3. Save the value in `saveAllSettings()`.
4. Add a default (and clone behavior) for it in the NEW RESOURCE WITH IMPORT OPTION section so new/cloned resources get a sensible value.
5. Use the setting where needed (typically in `renderGrid()` or `openBookingModal()`).

### Adding a new pure utility function
1. Add the function to `utils.js` in the appropriate section.
2. Add it to the `module.exports` block at the bottom of `utils.js`.
3. Add it to the `require('./utils')` destructure at the top of `utils.test.js` and write tests, then verify with `npm test`.
4. The function is automatically available as a global in the browser (no import needed in app.js).

### Adding a new modal
1. Add the HTML markup in `index.html` following the existing modal pattern (a `class="modal"` wrapper with a `class="modal-content"` child).
2. Show it with `document.getElementById('myModal').style.display = 'flex'`.
3. Hide it with `closeModal('myModal')`.

## Testing

Run the test suite with:

```
npm test             # run all tests once
npm run test:watch   # re-run on file changes
npm run test:verbose # show individual test names
```

Tests cover the pure utility functions in `utils.js` (one `describe` group per exported function). For the current totals, see the "Tests:" summary line printed by `npm test`. After making changes to any utility function, run `npm test` to verify nothing is broken.

### What's tested

- Time/date formatting (`formatTime`, `formatDateISO`, `formatDateShort`, `getWeekKey`, `getWeekStart`, `getCurrentTimeFloat`, `formatCosmeticTime`)
- HTML escaping (`escapeHtml`)
- Slot ID parsing and construction (`parseSlotId`, `buildSlotId`, `normalizeSubIndex`)
- Closure date logic (`getClosureReason`, `migrateClosureDates`, `getClosuresForYear`, `getAllClosures`)
- Sub-room helpers (`getActiveSubRooms`, `migrateSubRooms`, `getSubRoomName`)
- Recurring date math (`getNthWeekdayOfMonth`, `getLastWeekdayOfMonth`)
- Booking anonymization (`isBookingAnonymized`, `isBookingLocked`)
- Conflict detection (`checkTimeConflict`)
- Staff name normalization (`normalizeStaffName`)
- Resource-list persistence safeguards (`classifyResourceSnapshot`, `shouldPersistResourceList`)
- Future-date and presence helpers (`getDaysFromToday`, `isPresenceHoldFresh`)
- Alt+N highlight window (`getNowFlashWindow`)
- Grid start hour, skipping closed days (`getGridStartHour`)
- Stats display helpers (`formatHoursDecimal`, `getQuietDayCutoff`, `classifyDayFullness`, `monthCalendarCells`)
- Same-day name matching (`nameWords`, `namesLookAlike`, `findSameDayNameMatches`)

### Adding new tests

When adding a pure function to `utils.js`, add corresponding tests in `utils.test.js`. The pattern:
1. Add the function to `utils.js`.
2. Add it to the `module.exports` block at the bottom of `utils.js`.
3. Add it to the `require('./utils')` destructure at the top of `utils.test.js`.
4. Write test cases in a new `describe()` block.

### What's NOT tested

DOM-dependent code in `app.js` (grid rendering, drag handlers, modal logic, Firebase operations) is not unit tested. These are tested manually in the browser.

## Deployment

**The live site is hosted on GitHub Pages, served from the `main` branch.** Pushing to `main` *is* the deploy: there is no manual upload step and no build. After a push, Pages republishes on its own; staff may need a hard refresh (Ctrl+F5) to drop cached copies of `app.js` / `utils.js` / `styles.css`. Feature work happens on a branch and reaches the live site only when it is merged or pushed to `main`, so treat a push to `main` as a release.

The site needs only `index.html`, `utils.js`, `app.js`, and `styles.css` (no build step). Pages also serves the rest of the repository as-is; the `node_modules/`, `package.json`, and test files are dev-only and unused by the app. Since the app files load each other, a change that adds a function to `utils.js` and calls it from `app.js` must land on `main` together.

Firestore Security Rules live in `firestore.rules` and are the real access-control boundary. Deploy them with `firebase deploy --only firestore:rules` (or paste into Firebase Console → Firestore Database → Rules).

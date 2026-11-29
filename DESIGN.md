---
name: MediOS AI
description: Hospital OS · AI Agent Swarm. A dark night-console workstation where hospital staff watch the agents work, live.
colors:
  night-ground: "#020f22"
  sidebar-navy: "#011629"
  header-navy: "#011429"
  card-navy: "#03172d"
  card-raised: "#061d38"
  subtle-navy: "#061b34"
  hover-navy: "#0a2444"
  tab-navy: "#051a32"
  tab-active-navy: "#0b2c55"
  input-navy: "#061f3a"
  rim: "#12294a"
  rim-subtle: "#0b2039"
  rim-strong: "#1d3c63"
  sidebar-rim: "#0f2742"
  text-primary: "#eef3ff"
  text-secondary: "#b2bfd8"
  text-muted: "#8796b2"
  text-white: "#ffffff"
  azure: "#0a6cf0"
  azure-hover: "#2a82ff"
  azure-text: "#6cb0ff"
  azure-tint: "#0a2a52"
  azure-border: "#1b4d8c"
  emerald: "#10d6a3"
  emerald-text: "#3ee8b9"
  emerald-tint: "#04302f"
  emerald-border: "#0d5a4e"
  amber: "#ffb21e"
  amber-text: "#ffc252"
  amber-tint: "#2e2410"
  amber-border: "#6e4b10"
  rose: "#ff4d5e"
  rose-text: "#ff7a87"
  rose-tint: "#331628"
  rose-border: "#6b2742"
  violet: "#9b5cff"
  violet-text: "#bb91ff"
  violet-tint: "#1d1543"
  violet-border: "#4a2d8c"
  cyan: "#22d3ee"
  cyan-tint: "#062f3f"
  cyan-border: "#0e5970"
  pill-gray-text: "#b2bfd8"
  pill-gray-bg: "#0b2039"
  pill-gray-border: "#1d3c63"
  live-mint: "#08f6c2"
  ink-on-bright: "#021226"
  agent-coordinator: "#0a6cf0"
  agent-er: "#e5293d"
  agent-bed: "#0fb985"
  agent-lab: "#8d4dff"
  agent-pharmacy: "#ff7417"
  agent-discharge: "#0a83e0"
  agent-scheduling: "#0a6cf0"
  agent-revenue: "#eda10c"
  agent-support: "#e23f93"
  triage-red: "#e3283b"
  triage-orange: "#d9620b"
  triage-yellow: "#f6c82e"
  triage-yellow-text: "#2b2000"
  triage-green: "#0d9a66"
  triage-red-ink: "#ff8f99"
  triage-orange-ink: "#ffae70"
  triage-yellow-ink: "#ffd84d"
  triage-green-ink: "#4ade9b"
  flow-white: "#cfdcf5"
  flow-blue: "#2f8bff"
  flow-amber: "#ffb21e"
  flow-orange: "#ff8a3d"
  bed-occupied: "#8a4dff"
  bed-occupied-ink: "#c9b1ff"
  bed-blocked: "#6d82a8"
  bed-blocked-ink: "#b9c6dc"
typography:
  display:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
    fontSize: "32px"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
    fontSize: "27px"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.01em"
  tab:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
    fontSize: "14px"
    fontWeight: 500
    lineHeight: 1.2
  kpi-figure:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
    fontSize: "22px"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.01em"
    fontFeature: "'tnum'"
  stat-number:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
    fontSize: "30px"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "-0.02em"
    fontFeature: "'tnum'"
  title:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
    fontSize: "16px"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.4
  label:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: 1.3
  badge:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
    fontSize: "10.5px"
    fontWeight: 500
    lineHeight: 1
  mono:
    fontFamily: "'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: "12px"
    fontWeight: 400
rounded:
  xs: "4px"
  sm: "6px"
  md: "8px"
  lg: "10px"
  card: "12px"
  xl: "14px"
  head-tile: "16px"
  mark: "2px"
  full: "9999px"
spacing:
  row: "9px"
  gap: "14px"
  card-y: "15px"
  card-x: "17px"
  page-gutter: "18px"
  sidebar: "228px"
  header: "60px"
components:
  button-primary:
    backgroundColor: "{colors.azure}"
    textColor: "{colors.text-white}"
    rounded: "{rounded.sm}"
    padding: "0 14px"
    height: "34px"
  button-primary-hover:
    backgroundColor: "{colors.azure-hover}"
    textColor: "{colors.text-white}"
  button-secondary:
    backgroundColor: "{colors.card-raised}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.sm}"
    padding: "0 14px"
    height: "34px"
  button-outline-blue:
    backgroundColor: "{colors.card-raised}"
    textColor: "{colors.azure-text}"
    rounded: "{rounded.sm}"
    padding: "0 14px"
    height: "34px"
  chip:
    backgroundColor: "{colors.tab-navy}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.sm}"
    padding: "0 11px"
    height: "26px"
  chip-active:
    backgroundColor: "{colors.azure-tint}"
    textColor: "{colors.text-white}"
  card:
    backgroundColor: "{colors.card-navy}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.card}"
    padding: "15px 17px"
  stat-card:
    backgroundColor: "{colors.card-navy}"
    textColor: "{colors.text-white}"
    rounded: "{rounded.card}"
    padding: "16px 18px"
  status-pill:
    backgroundColor: "{colors.azure-tint}"
    textColor: "{colors.azure-text}"
    typography: "{typography.badge}"
    rounded: "{rounded.xs}"
    padding: "0 7px"
    height: "18px"
  status-pill-critical:
    backgroundColor: "{colors.rose}"
    textColor: "{colors.text-white}"
  live-pill:
    backgroundColor: "{colors.pill-gray-bg}"
    textColor: "{colors.live-mint}"
    rounded: "{rounded.sm}"
    padding: "0 11px"
    height: "25px"
  input:
    backgroundColor: "{colors.input-navy}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.md}"
    height: "36px"
  nav-item:
    backgroundColor: "transparent"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.md}"
    height: "38px"
  nav-item-active:
    backgroundColor: "{colors.azure}"
    textColor: "{colors.text-white}"
---

# Design System: MediOS AI

## Overview

**Creative North Star: "The Night Console"**

MediOS AI is a hospital's operations console seen at night: a deep navy ground with a faint blue glow at the top, dark cards with thin cool rims, and a swarm of agents that each glow in their own neon hue. It is a workstation for staff on real shifts, so it is dense and calm, with a lot on one sheet. Light comes from what is happening: a live pill breathing mint, a pulse travelling along a workflow edge, an agent's icon tile lit in its colour. The rest stays quiet so the work that needs a person is impossible to miss.

The world was pinned by the user on 10 Nov 2026 with eleven mockups ("Hospital OS · AI Agent Swarm", `docs/design/hospital-os-mockups/` at the workspace root) and is applied app-wide. Each agent page follows its own mockup's layout, one agent at a time; the Coordinator Agent page (mockup 04) is the first built and is the reference for the agent page template below. The mockups' numbers, IDs, names and trends are illustrative and never copied as data.

It refuses the light admin dashboard of equal white cards. Paper is the one exception: anything printed goes back to ink on white.

**Key Characteristics:**
- Night navy ground (`night-ground`) with a radial top glow; cards one step lighter (`card-navy`) with a 1px rim and 12px corners.
- One neon hue per agent, used on its sidebar pill, its icon tiles, its diagram node and its load bar.
- Glowing gradient icon tiles (a hue lightened at the top-left, darkened at the bottom-right, plus a coloured halo).
- Tinted outline status badges; a mint LIVE pill whose dot sends out a ring.
- Inter throughout, tabular numerals for every live figure.
- Real data only: a panel the backend cannot fill is left out.

## Colors

A deep navy night ground lit by a small set of neon families, each with a vivid fill, a light readable text shade, a dark tint and a tint border.

### Primary
- **Console Azure** (`azure`): the one action colour. Primary buttons, the active filter chip's rim and glow, focus rings (#4d9bff outline), the Coordinator's and Scheduling's hue, and the default sidebar active pill. Its readable shade **Signal Blue** (`azure-text`) carries links and blue badge text; **Deep Azure Tint** (`azure-tint`) with `azure-border` is the In progress and Medium badge ground.

### Secondary
- **Pulse Mint** (`live-mint`): liveness only. The LIVE pill, its dot, "Online" and "All agents online", the diagram's live node states, the sidebar's activity dot. Never a decorative accent.

### Tertiary: the semantic families
- **Emerald** (`emerald`, text `emerald-text`, tint `emerald-tint`, border `emerald-border`): done, good news, Low priority, Completed, Delivered, Acknowledged, a good trend.
- **Amber** (`amber`, text `amber-text`, tint `amber-tint`, border `amber-border`): Overdue, Pending, warnings, the orange banner.
- **Rose** (`rose`, text `rose-text`, tint `rose-tint`, border `rose-border`): High priority, Escalated, Failed, a bad trend, the header's count badge. Solid rose with white text is Critical.
- **Violet** (`violet`, …): AI content and SAMPLE marks.
- **Cyan** (`cyan`, …): lab tags.
- **Triage fills** (`triage-red`, `triage-orange`, `triage-yellow` with `triage-yellow-text`, `triage-green`): the ER's four colours, solid, used only for triage: the visit panel's colour badge and the triage cards' icon tiles.
- **Triage inks** (`triage-red-ink`, `triage-orange-ink`, `triage-yellow-ink`, `triage-green-ink`): the readable text shade of each triage colour on the night ground, for the tinted triage tags in lists, the queue's filter chips and arrival icons.
- **Bed states** (bed pages): free is emerald, occupied `bed-occupied` (the mockups' violet, with `bed-occupied-ink` for text), cleaning amber, held azure, blocked `bed-blocked` slate (with `bed-blocked-ink`). Tiles, the legend, the occupancy ring and the bed panel all read them from `BED_STATE_META` in `utils/beds.ts`. On the bed pages violet means occupied, not AI.
- **Unit hues** (`utils/wardVisuals.ts`): each kind of unit has an icon and a colour taken from the tokens above (emergency triage red, ICU and private flow blue, HDU blue text, isolation emerald, general and deluxe amber, paediatric pink, maternity violet, twin orange). They tint unit tiles, room tiles and the availability table's icons.
- **Flow step colours** (`flow-white`, `flow-blue`, `flow-amber`, `flow-orange`): workflow-diagram steps that are not an agent (an arrival, triage, doctor review, deadline clocks). A step that is an agent takes that agent's hue.

### Agent hues
Each agent owns one hue, held in an `--agent-*` token and mapped in `src/utils/agentVisuals.ts` together with its lucide icon and full title:

| Agent | Token | Icon |
|---|---|---|
| Coordinator | `agent-coordinator` (azure) | Bot |
| ER | `agent-er` (red) | BriefcaseMedical |
| Bed | `agent-bed` (emerald mint) | BedDouble |
| Lab | `agent-lab` (violet) | FlaskConical |
| Pharmacy | `agent-pharmacy` (orange) | Pill |
| Discharge | `agent-discharge` (ocean blue) | DoorOpen |
| Scheduling | `agent-scheduling` (azure, shared with Coordinator) | CalendarDays |
| Revenue | `agent-revenue` (amber) | Coins |
| Patient Support | `agent-support` (pink) | Headset |

The hue is passed as `--accent` (or `--pill` in the sidebar) and every agent-coloured part derives from it with `color-mix`, so a new agent page never invents its own shades.

### Neutral
- **Night Ground** (`night-ground`), with `--bg-body-glow` (two radial blue glows, top centre and bottom right): the page.
- **Sidebar Navy** (`sidebar-navy`, a vertical gradient to #01111f) and **Header Navy** (`header-navy`, at 92% opacity): the shell, separated by `sidebar-rim`.
- **Card Navy** (`card-navy`): every card. `card-raised` for secondary buttons and icon buttons; `subtle-navy` for table heads and row hover; `hover-navy` for list-row hover; `tab-active-navy` for a selected row or tab; `input-navy` for fields.
- **Rims** (`rim`, `rim-subtle`, `rim-strong`): card borders, row dividers, and control borders.
- **Text** (`text-primary` near-white, `text-white` for titles and figures, `text-secondary` blue-grey, `text-muted` slate): three steps, all at full opacity.

### Named Rules
**The One Hue Per Agent Rule.** An agent's colour comes only from its `--agent-*` token, applied as `--accent`. Never hard-code an agent's colour in a screen.

**The Readable Fill Rule.** White text and glyphs sit on the azure, red, violet, orange and pink fills. On the bright emerald, mint and amber fills, text and glyphs use `ink-on-bright` (#021226); white cannot be read there. Triage yellow takes `triage-yellow-text`.

**The Mint Means Live Rule.** Pulse Mint appears only where something is live or online.

## Typography

**Display Font:** Inter (with -apple-system, Segoe UI, Roboto, Helvetica, Arial)
**Body Font:** Inter
**Label/Mono Font:** IBM Plex Mono, for codes where alignment matters

**Character:** One neutral sans at many weights. Titles are white and tight; everything else is small, dense and blue-grey, so the eye goes to titles, figures and badges.

### Hierarchy
- **Display** (700, 32px, 1.15, −0.025em): the agent page title. 25px at ≤640px.
- **Headline** (700, 27px, 1.2): titles of the classic (non-agent) screens.
- **Stat number** (700, 30px in a roomy stat card, 26px in a narrow one, tabular): the big figure on a stat card.
- **Title** (600, 16px): card titles, white; also the workflow hub's name.
- **Tab** (500, 14px; 600 when open): the agent tab row.
- **KPI figure** (700, 22px, tabular): head KPI tiles, capacity and metric tiles.
- **Body** (400, 13px): rows and text. Row summaries are 500. Table text 12.5px.
- **Label** (500, 12px): chips, meta lines, hints; table heads 11.5px in `text-muted`.
- **Badge** (500, 10.5px in a small pill, 11.5px in a regular one): status pills.

### Named Rules
**The Tabular Figures Rule.** Every live number, time and count uses tabular numerals so a ticking value never shifts its row.

**The Sentence Case Rule.** Titles, buttons and badges are in sentence or title case as written. The only letter-spaced capitals are the LIVE marker.

## Layout

The shell is a 228px sidebar and a 60px top bar; the page scrolls inside the main area with an 18px gutter and 12px between blocks. Cards sit 14px apart (`gap`).

**The agent page template**, top to bottom (the Coordinator page is the reference):
1. **Head**: breadcrumb "Agent Swarm OS > X Agent"; the 32px title with the LIVE pill; one line on what the agent does; optionally a 62px gradient icon tile in the agent's hue before the title. The aside on the right holds the clinic clock (date over time) and the range select, or the agent's KPI tiles.
2. **Tab row** (pages with tabs): `AgentTabs`, a full-width bar under the head with the active tab filled with the page's `--accent` (set on the page root). Only tabs with real data behind them are shown, and a tab a role cannot read is left out (the ER's Diagnostics for front desk).
3. **Stat cards**: four (`.cols-4`), each a stat card; or the agent's own row (the ER's five triage cards).
4. **Main row of three**: on the Coordinator, the queue and the workflow diagram on the left (0.76fr : 1fr), with a right column (clamp(300px, 25vw, 392px)) of Agent Status, Rules and the Ask box running the full height.
5. **Bottom row**: the live log beside escalations/approvals (1.14fr : 1fr); other agents put log, metrics and insights here.

**Bed pages:** the Bed Agent overview runs availability, the live bed map and the request queue three across from 1400px over movements, discharges and insights (two across below, the map full width); Beds & Rooms runs occupancy beside unit status, the floor map beside the queue, then rooms, movements and cleaning, then the trend, insights and maintenance (three across from 1400px; pairs below). Both use named areas on one grid.

**Patient Support page:** the pink `agent-support` hue on the head tile, the active tab and the hub. Six cards (`.cols-6`, folding to three at 1500px and below), then the open questions beside the workflow, the day's tickets, satisfaction and communication, insights and recent feedback, in named areas that change by width. Mockup 11's Calls, Messages and Analytics tabs have no data of their own and are left out; the page shows tickets, family updates, check-up calls, feedback and templates instead. Insights are fixed rules, badged "Rules". The AI day summary is marked SAMPLE. Status colours: a held or waiting update is amber, a skipped one muted, a worrying check-up red; a rating of 2 or less reads red, 3 amber, 4 and 5 emerald. The shared workflow diagram wraps a three-word hub name to three lines (Patient Support Agent).

**When an agent page's cards differ in height**, put the main and bottom cards in one grid with named areas that change by width (the ER's `.er-grid`): from 1560px the mockup's three columns, with the queue and workflow spanning the two right-hand cards; from 1101px two halves, then a row of three equal cards, then two; below, one column. Cards in a row stretch to the row, and the queue scrolls inside its card (with a soft fade at the foot) only where the grid sets its height.

Responsive behaviour:
- **≤1366px**: the right column folds under the page and becomes two columns (the Ask box spans both).
- **≤900px**: every row is one column. Long lists (log, approvals) show a few rows and a "Show all N" link instead of scrolling inside the card; inner scroll and fade masks are removed.
- **With a detail panel open** (a case), the right column always goes under, and the row pairs stack from 1440px.
- **Cards size their insides with container queries**, not the viewport: the stat card switches to the roomy layout from 250px, the queue wraps its request line under 520px, the status table shows only the dot under 345px, the log moves the action under the trigger under 480px, and approvals drop the agent tag under 440px.
- **The workflow diagram** is one SVG drawn at the card's own width (one unit is one CSS pixel), so text keeps its real size; edge labels are placed to avoid colliding with nodes and each other, and on narrow cards they move into a legend below.
- Every screen is checked at 390, 768, 1024, 1280, 1366, 1440 and 1920px. Page-level grids use the `index.css` classes (`.ws-3`, `.split`, `.cols-*`), never inline `gridTemplateColumns`.

### Named Rules
**The Real Data Only Rule.** No invented figures, names, IDs or trends. A panel the backend cannot fill is left out, or shows an honest empty line. A card hugs its real rows; a short queue leaves no empty frame.

## Elevation & Depth

Depth on the night ground comes from black falloff under each card plus a faint rim, and colour light comes from glows on the things that matter. Cards carry a 5% blue sheen in their top 42%; stat cards carry a radial wash of their tone from the top-left corner.

### Shadow Vocabulary
- **Card** (`--shadow-card`: `0 1px 2px 0 rgba(0,4,12,.45), 0 8px 24px -12px rgba(0,8,24,.7)`): every card.
- **Menus** (`--shadow-md`, `--shadow-lg`) and **modal** (`--shadow-modal`, with a 1px blue rim).
- **Hue glow**: a 1px ring of the hue plus a coloured drop halo (`0 8px 22px -6px` at 85%) on gradient icon tiles, the sidebar's active pill, the primary button and the active chip.
- **Live glow**: a soft mint halo on the LIVE pill and online dots.

### Named Rules
**The Glow Is Information Rule.** Only hue tiles, the active selection, the primary action and live markers glow. Plain cards never do.

## Shapes

Gently rounded, never pill-soft for containers. Cards 12px; buttons, chips and inputs 6px (inputs and nav rows 8px); status badges are rectangles with 4px corners ("as in the designs"); agent icon tiles are rounded squares (7px in a row, 12px at 44px and 14px at 56px in a stat card, 16px for the 62px head tile). Chart bars take the 2px `mark` radius at their top. Only counters, dots and the load bar are fully round. Diagram edges are dashed when merely connected, solid with an underglow when active in the last hour.

## Components

### Buttons
- **Shape:** 6px corners, 34px tall (28px small, 42px in page heads).
- **Primary:** azure fill, white text, a 1px lighter rim and an azure drop glow. Hover lightens to `azure-hover`. Disabled goes to `rim-strong` with muted text.
- **Secondary:** `card-raised` with a `rim-strong` border. **Outline blue** puts `azure-text` on it. **Danger soft** is the rose tint family.
- **Focus:** a 2px #4d9bff outline.

### Chips (filters)
- **Style:** 26px, 6px corners, `tab-navy` with a `rim-strong` border, counts in the label ("High (3)").
- **Active:** azure tint, azure border, white text, a small azure glow.

### Status badges
Tinted outline rectangles: the family's tint, its border and its light text shade.
- **Priority:** Critical is solid rose with white text (600); High rose; Medium azure; Low emerald. Use the colour classes (`red`, `red is-solid`, `blue`, `green`), not the older word classes, whose `medium` and `low` still map to amber and gray on classic screens.
- **Results:** Escalated rose; Overdue amber; Pending amber; Failed rose; Completed, Delivered and Acknowledged emerald; In progress azure.

### Cards / Containers
- **Corner Style:** 12px.
- **Background:** `card-navy` with the top sheen.
- **Shadow Strategy:** the card shadow (see Elevation & Depth).
- **Border:** 1px `rim`.
- **Internal Padding:** 15px 17px. The title row is a white 16px title with an optional hint or LIVE pill and a right-aligned note; a foot row of text links sits above a `rim-subtle` line.

### Stat card
A glowing gradient icon tile in the card's tone, the white title, the big number (rolling when it changes) with "/ total" and the trend, a note line, and a sparkline that draws in once (600ms). Tones: blue, sky, indigo, purple, green, amber, red, slate. Narrow cards stack the sparkline along the bottom; from 250px it sits beside the number. The trend compares with the same hour yesterday, green when the change is good for that figure; from ±300% it shows the count ("+33") instead of a percentage, because a percentage against a near-empty yesterday says nothing.

### LIVE pill
25px, 6px corners. Connected: a mint-tinted ground and rim, mint text with 0.08em tracking, a mint dot sending out a ring every 1.6s (stopped under reduced motion). Disconnected: the gray pill with secondary text.

### Agent icon tile
A rounded square filled with the agent's hue as a 140° gradient (lightened, pure, darkened) and a hue halo, with a white lucide icon. Used at the start of queue, log, status and approval rows (so a row names its agent by colour), in the page head, and as diagram nodes.

### Tab row
`AgentTabs`: a 12px-corner card bar with 5px padding; tabs share the width (scrolling sideways with a right-edge fade below 900px, the open tab kept in view), 40px tall, 14px, `text-secondary`. The active tab is filled with the page's `--accent` as a top-light gradient, with a 1px lighter ring and a hue glow, in white 600; a page in a bright hue (Bed's emerald, Revenue's amber) also sets `--accent-ink` to `ink-on-bright`, so the label is dark. Arrow keys, Home and End move between tabs.

### KPI tiles (head)
`KpiTile`: 62px tall, 10px corners, a 135° tint of its colour over `card-navy` with a 45% rim; a 26px outline icon in a light shade of the colour with a glow, the figure in `kpi-figure` (white, unit in 14px) and a 12px `text-secondary` label. Four sit in the head's aside; when the head is narrower than 1120px they take the full width in four equal columns, and two under 640px. Their colours follow the mockup.

### Triage cards (ER)
Five cards: one per triage colour (a button that filters the queue, pressed with a ring and glow in its colour) and arrivals today. Each has a gradient tile in its triage fill, the count, "Critical (Red)" and "Doctor within 10 min", and today's average wait against the target as a figure and a meter (green, amber from 70%, red over). Cards lay themselves out by their own width: under 200px the "(Red)" part drops; from 280px the wait sits to the right, as in the mockup. Two per row on phones.

### Triage tags
`.tri-tag`: a tinted outline rectangle (4px corners, 20px) in a triage colour, with its ink shade for text. Used in lists; the solid `.tri-pill` stays for the visit panel's own colour badge.

### Agent workflow diagram
`AgentFlowDiagram`: the agent as a glowing gradient hub (robot glyph, its name, two lines under it), with up to eight steps on the mockups' ring (top, the four corners, left, right, bottom). A step is a neon outline tile: a 15% tint of its colour, a 1.6px rim in the colour, a soft glow and the icon in a light shade, with its name and one live line under it ("3 waiting"). Links are gradient lines from the step's colour to the hub's, with an underglow and arrowheads that say which way work moves (in, out or both). A new message runs a white dot along the step's link and flashes its tile once (no motion under reduced motion). Drawn at the card's width; under 360px the tiles shrink, names go to one word and notes to their short form (`noteShort`, such as "15 today"), so three notes share a row without touching. A hub name too long for the tile ("Pharmacy Agent") goes on two lines. A bright hub (Revenue's amber) passes `bright`, and its name and glyph use `ink-on-bright`. A hidden list gives screen readers every step.

### Line chart
`GlowLineChart`: series as 2px glowing lines with a faint fill to the axis, a round-number axis, hour or day marks thinned to fit, and a read-out above that follows the pointer or the arrow keys (at rest: the latest point of the first series). A series with different units gets its own chart, stacked.

### Bed tile
A 44px neon square, 8px corners: a tint of its state's colour, a 1.5px rim in the colour with a soft glow inside and out, its state's icon (a bed when free, a person when occupied, sparkles, a clock or a stop sign) over the bed number in the state's ink. A leaving marker sits in the corner of an occupied bed with a discharge order. Selected: a white ring 2px out.

### Unit and room tiles
Unit status tiles (Beds & Rooms) are buttons tinted from the top with the unit's hue: its glowing icon, the name in a light shade of the hue, "occupied/total" with the occupied figure in 22px white, a 5px bar in the hue and the free count. Room tiles are a 38px hue icon tile beside the type, the total in 22px and "N occupied" in the hue.

### Floor map
`FloorMapCard`: the title with a dot key (Available, Occupied, Cleaning, Blocked), floor chips, and each ward on the floor as a block of bed tiles (twin rooms boxed, beds by the nurses' station grouped). On an overview a bed opens the page's own bed map with its panel; where the grid sets the card's height the map scrolls inside with a fade at the foot.

### Tooltip
`app-tooltip`: `hover-navy` with a `rim-strong` border, `text-primary`, the menu shadow; it appears in 140ms.

### Agent Swarm OS hub
The hub (`AgentSwarmScreen`, the sidebar's "Agent Swarm OS" row, whose chevron alone shows or hides the agents) follows mockup 01: four KPI tiles; nine agent cards (a 52px glowing tile, the name, a mint Online state, one line on what the agent does, "N open · N% on time"; a card opens the agent's page, and a not-built agent is muted with "Not built yet"); then real-time events, the Coordinator's agent network and active tasks by agent (open of capacity in the agent's hue); then performance, escalations and approvals, and the Ask box. Pharmacists and lab staff, who cannot read the Coordinator, keep the row as a plain toggle.

### Insights
Rows of a tinted icon tile, a 13px title, an 11.5px muted line and a small primary button with a real verb (Open, Triage, View, Fill in). When the suggestions come from fixed rules, the badge says "Rules", never "AI".

### Inputs / Fields
- **Style:** `input-navy`, a `rim-strong` border, 8px corners, 36px tall; placeholder in `text-muted`.
- **Focus:** the border and a ring move to azure.

### Navigation
- **Sidebar:** the navy gradient; rows 38px (34px inside the Agent Swarm OS group), 13.5px, light blue-grey text and icons that go white on hover. The active row is a pill filled with the agent's hue (`data-accent`), a lighter rim and a hue glow; it glides between rows on screen change (view transition). The Agent Swarm OS group lights azure while one of its agents is open. A not-built agent shows in `text-muted` with a "Soon" outline tag.
- **Top bar:** search field, the alert bell with a rose count, the user.
- **Phones:** the sidebar becomes a drawer behind a menu button.

### Workflow diagram (signature)
The Coordinator node glows in the centre; each agent is a hue tile with its name and Online state around it; edges carry short labels; a white dot pulses along an edge when a message is routed (no pulses under reduced motion).

### Agent status table
Agent tile and name, an online dot, a load bar in the agent's hue with "n / cap" or "n open", and the SLA figure. A not-built agent keeps its name in `text-muted` at full opacity, its tile desaturated, and "Not built yet".

## Do's and Don'ts

### Do:
- **Do** take every agent colour from its `--agent-*` token through `--accent`, and the icon and title from `agentVisuals.ts`.
- **Do** put white text on azure, red, violet, orange and pink fills, and `ink-on-bright` (#021226) on the mint, emerald and amber fills.
- **Do** show not-built or not-yet items in `text-muted` at full opacity.
- **Do** build each agent page on the template: head, (tabs), stat cards, three-column main row, bottom row of log, metrics and AI insights.
- **Do** lay out a card's insides with container queries, and fold the right column under the page at ≤1366px.
- **Do** cap long lists below 900px with "Show all N".
- **Do** give every animation a `prefers-reduced-motion` path; routine motion stays under 300ms.
- **Do** return printouts to ink on white through the `@media print` token reset.
- **Do** reuse `AgentTabs`, `KpiTile`, `AgentFlowDiagram` and `GlowLineChart` on every agent page, and take step colours from the flow tokens.

### Don't:
- **Don't** show a figure, trend, name or ID the backend did not supply; leave the panel out instead.
- **Don't** dim not-built items or their text with `opacity`.
- **Don't** put white text on the mint, emerald or amber fills.
- **Don't** use Pulse Mint for anything that is not live or online.
- **Don't** restyle the patient-facing kiosk, waiting-room display and phone track pages with this world; they keep their own look.
- **Don't** copy the mockups' numbers, patient IDs, staff names or percentages.
- **Don't** hard-code page grid columns in inline styles.
- **Don't** put a coloured stripe on the left of a row or card to mark it; tint the row instead.
- **Don't** label rule-based suggestions as AI.
- **Don't** colour a bed state outside `BED_STATE_META`, or a unit outside `WARD_VISUALS`.
- **Don't** give a colour token a light fallback (`var(--x, #fff)`): a token that does not exist falls back to white on the night ground. Use a defined token.

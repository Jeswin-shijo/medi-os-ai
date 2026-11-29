---
version: 1
slug: "src-components-screens-bedagentscreen-tsx"
primary_target: "src/components/screens/BedAgentScreen.tsx"
related_targets: ["src/components/screens/BedsScreen.tsx","src/components/beds/BedTile.tsx","src/components/beds/FloorMapCard.tsx","src/components/beds/RequestQueueCard.tsx","src/components/beds/AvailabilityTable.tsx","src/components/beds/UnitStatusCards.tsx","src/components/beds/RoomsOverview.tsx","src/components/beds/MaintenanceList.tsx","src/components/beds/UtilizationPanel.tsx","src/utils/wardVisuals.ts"]
---

# Bed Agent and Beds & Rooms pages

Scope: the Bed Agent screen (seven tabs) and the Beds & Rooms screen (seven tabs), with the bed tiles, unit visuals and panels they share. Visitor mode: Operate. Audience: doctors and admins (admit, assign), nurses and front desk (watch the boards, clean, block, discharge). Task: see where beds are free, what the Bed Agent decided for each request, what is leaving, being cleaned or out of use, and open a bed to act on it. Constraints: real data only; role gates unchanged (Rules & Settings admin only; Admit for admin and doctor); live updates unchanged; 390–1920 px.

## Direction contract
THESIS: The hospital's beds as a lit console: neon bed tiles in their state's colour on a live floor map, the Bed Agent's queue beside it, and every unit's load at a glance, with each panel opening the bed or request it is about.
OWN-WORLD: The app's Night Console (DESIGN.md). Bed Agent in its emerald hue (`agent-bed`) on the head tile and active tab; Beds & Rooms in azure. Bed states from `BED_STATE_META` (emerald free, violet occupied, amber cleaning, slate blocked); unit hues and icons from `WARD_VISUALS`.
STORY: An admin lands on the Bed Agent, reads 22 available and 3 requests open, sees ICU at 75% in the availability table, taps a cleaning bed on the live map and lands on Bed Availability with that bed's panel, marks it cleaned, then checks the queue's "Waiting for a bed" rows.
FIRST VIEWPORT: Breadcrumb, the head icon tile, title with LIVE, the one-line description; four (Bed Agent) or five (Beds & Rooms) KPI tiles at the right. The tab row. Bed Agent: five stat cards, then availability by unit, the live bed map and the request queue. Beds & Rooms: the occupancy ring beside unit status tiles, then the floor map beside the bed queue.
FORM: pinned by the user (mockups 03-bed-agent.png and 02-beds-and-rooms.png in docs/design/hospital-os-mockups/ at the workspace root). Real-data departures: the floor map is a flat plan of wards and rooms, not the mockup's 3D drawing (there is no room geometry); no "Rooms" and "Settings" tabs on Beds & Rooms (no data for them; Bed Agent rules live on the Bed Agent); no per-type counts on the queue's filter chips (the overview holds only the newest page); maintenance shows the reason staff gave when blocking, without the mockup's Routine/Repair categories; insights are the Bed Agent's fixed rules, badged "Rules".
seed: none (skipped: the user pinned the design; no roll was run)
FINISH: self-reviewed against mockups 03 and 02 at 390–1920 px, every tab of both pages, the bed click-through on each overview, and the admin, doctor, nurse and front desk roles; the detector is clean for the new files; DESIGN.md records the new parts. An independent finish review was not run this round.

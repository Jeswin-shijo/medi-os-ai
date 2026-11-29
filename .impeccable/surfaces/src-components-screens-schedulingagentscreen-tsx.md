---
version: 1
slug: "src-components-screens-schedulingagentscreen-tsx"
primary_target: "src/components/screens/SchedulingAgentScreen.tsx"
related_targets: ["src/components/scheduling/SchedulingOverview.tsx","src/components/scheduling/SchedulingFlowCard.tsx"]
---

# Scheduling Agent page

Scope: the Scheduling Agent screen and its six tabs (Overview, Appointments, OT & Procedures, Consults, Staff Scheduling, Waitlist & Reschedule). Visitor mode: Operate. Audience: front desk (book, waitlist), doctors and admins (procedures, consults, cath lab), nurses (start and finish procedures), admins (roster, rooms, settings). Task: see the day's bookings by doctor and room, open consults, who waits for a new time, and every conflict. Constraints: real data only (patients shown by UHID, as the API gives them); role gates unchanged; 390–1920 px.

## Direction contract
THESIS: The hospital's day as one booking board: today's schedule beside the Scheduling Agent at the centre of what it books, the doctors' calendar, how full each room is, and the conflicts and waits that need a person.
OWN-WORLD: The app's Night Console (DESIGN.md) with the Scheduling azure (`agent-scheduling`) on the head tile, the active tab and the hub; room use as glowing rings (emerald, amber from 70%, rose from 85%).
STORY: A front-desk clerk lands, reads 5 on the waitlist and 4 conflicts, sees "Doctor on leave" against four patients in the waitlist card, opens Waitlist & Reschedule and books an offered time.
FIRST VIEWPORT: Head with four KPI tiles (appointments, procedures, waitlist, conflicts); the tab row with counts on Consults and Waitlist; five stat cards; then today's schedule, the workflow and the calendar (three across from 1700 px; the calendar takes its own row below).
FORM: pinned by the user (mockup 08-scheduling-agent.png in docs/design/hospital-os-mockups/ at the workspace root). Real-data departures: no Resource Booking, Patient Flow, Analytics or Rules tabs (Rules & Settings live under Settings → Scheduling); no walk-in prediction card (no prediction); the workflow hub does not claim AI optimisation; insights are fixed rules, badged "Rules"; the AI day summary stays (SAMPLE).
seed: none (skipped: the user pinned the design; no roll was run)
FINISH: self-reviewed against mockup 08 at 390–1920 px, every tab, and the admin, nurse and front desk roles (the doctor run hit the login rate limit from repeated test sign-ins). The detector is clean. An independent finish review was not run this round.

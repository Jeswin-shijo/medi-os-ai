---
version: 1
slug: "src-components-screens-labagentscreen-tsx"
primary_target: "src/components/screens/LabAgentScreen.tsx"
related_targets: ["src/components/lab/LabOverview.tsx","src/components/lab/LabFlowCard.tsx","src/components/lab/LabAnalytics.tsx","src/components/lab/LabOverviewCards.tsx"]
---

# Lab Agent page

Scope: the Lab Agent screen and its seven tabs (Overview, Test Orders, Sample Collection, Processing & QC, Results & Reporting, Critical Alerts, Analytics). Visitor mode: Operate. Audience: lab staff and the pathologist (receive, enter, validate, release), nurses (collect), doctors and admins (order, acknowledge criticals), pharmacists (read). Task: see what is ordered, waiting to be collected, on the bench and awaiting validation, and act on critical results within 15 minutes. Constraints: real data only; role gates unchanged; live updates unchanged; 390–1920 px.

## Direction contract
THESIS: The lab's day on one sheet: recent orders and the collection queue either side of the Lab Agent glowing at the centre of its route, with turnaround, the day's metrics and every critical result below.
OWN-WORLD: The app's Night Console (DESIGN.md) with the Lab's violet (`agent-lab`) on the head tile, the active tab and the workflow hub; steps coloured by role in the route (blue order, emerald collection, amber processing, violet validation, light blue report, rose critical).
STORY: A pathologist lands, reads 28 in processing, sees "10 to validate" on the workflow, checks one critical waiting for a doctor in Critical Results & Alerts, opens Results & Reporting and validates the oldest STAT.
FIRST VIEWPORT: Breadcrumb, the violet head tile, title with LIVE and the description; five KPI tiles. The tab row with the open-critical count on Critical Alerts. Five stat cards. Then Recent Lab Orders (with New order), the Lab Agent Workflow and the Sample Collection Queue (three across from 1560 px; pairs below).
FORM: pinned by the user (mockup 06-lab-agent.png in docs/design/hospital-os-mockups/ at the workspace root). Real-data departures: no Inventory & Equipment tab (no data); the collection queue lists samples still to collect (Due, Delayed, Later for repeats not yet due), since collected samples move on to processing; the workflow hub says what the agent does, not "AI Orchestrator" (the AI only writes de-identified summaries); performance tiles carry no trends (the backend has none for them); no row menus.
seed: none (skipped: the user pinned the design; no roll was run)
FINISH: self-reviewed against mockup 06 at 390–1920 px, every tab, and the admin, doctor, nurse, lab and pharmacist roles; the detector is clean for the Lab files and the Lab's old left-edge stripes are gone. An independent finish review was not run this round.

---
version: 1
slug: "src-components-screens-coordinatorscreen-tsx"
primary_target: "src/components/screens/CoordinatorScreen.tsx"
related_targets: ["src/components/layout/Sidebar.tsx","src/components/layout/Header.tsx"]
---

# Coordinator Agent page (and the app shell)

Scope: the app shell (top bar, sidebar, dark tokens app-wide) and the Coordinator Agent screen. Visitor mode: Operate. Audience: staff and admins on shift (doctors, admin, nurses, front desk). Task: see what the Coordinator is routing right now, open a case, act on approvals, check the agents' health and rules, ask a question. Constraints: real data only; role gates unchanged; live updates unchanged; 390–1920 px.

## Direction contract
THESIS: The hospital's agents seen at work on one night-console sheet: the Coordinator in the middle of a live wiring diagram, with the queue it is routing on the left and the agents' health on the right. It refuses the light admin-dashboard grid of equal white cards.
OWN-WORLD: Night navy ground (#020f22 with a faint top glow), cards #03172d with 1px #12294a rims and 12px corners. White headings; blue-grey secondary text. Each agent owns a neon hue (Coordinator azure #0a6cf0, ER red #e5293d, Bed emerald #0fb985, Lab violet #8d4dff, Pharmacy orange #ff7417, Discharge ocean blue #0a83e0, Scheduling azure, Revenue amber #eda10c, Patient Support pink #e23f93); white sits on their deepened mids. Glowing gradient icon tiles, tinted outline status badges, a mint LIVE pill, and an azure active pill with a glow. Inter throughout.
STORY: A doctor or admin lands, sees four live counts with trends, scans the coordination queue for High rows, follows a message pulse across the diagram, checks every agent is online, and approves what waits on them, without leaving the page.
FIRST VIEWPORT: Breadcrumb "Agent Swarm OS > Coordinator Agent"; 34px white title, LIVE pill, one-line description. Right: the clinic date and time, plus the range select. Below: four wide stat cards (52px gradient icon tile, title, big number with trend, sparkline, subtitle). Then three columns: Coordination Queue (filter chips, rows with an agent icon, P-number, request, area, priority badge), Workflow Orchestration (the Coordinator node glowing in the centre, eight agent nodes around it, gradient links with labels, live pulses), and Agent Status (a table with load bars) running down the right beside Coordination Rules and the Ask box. Bottom left: Live Decisions & Routing Log, then Escalations & Approvals.
FORM: pinned by the user, so no direction was rolled. On 10 Nov 2026 the user supplied 11 mockups (docs/design/hospital-os-mockups/ at the workspace root; this page is 04-coordinator-agent.png) and wrote "we need exact this design with this theme for each agents", then twice "use the theme which i have send". The world and the composition are theirs; this build matches mockup 04 with real data.
seed: none (skipped: the user pinned the design; no roll was run)
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

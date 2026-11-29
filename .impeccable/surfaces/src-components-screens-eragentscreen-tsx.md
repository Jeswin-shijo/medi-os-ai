---
version: 1
slug: "src-components-screens-eragentscreen-tsx"
primary_target: "src/components/screens/ErAgentScreen.tsx"
related_targets: ["src/components/er/ErTriageCards.tsx","src/components/er/ErLiveQueue.tsx","src/components/er/ErFlowCard.tsx","src/components/er/ErSideCards.tsx","src/components/er/ErInsightsCard.tsx","src/components/agents/AgentFlowDiagram.tsx","src/components/agents/AgentTabs.tsx","src/components/agents/KpiTile.tsx","src/components/agents/GlowLineChart.tsx"]
---

# ER Agent page

Scope: the ER Agent screen and its six tabs (Overview, Triage & Prioritisation, Patient Flow, Diagnostics, Bed Allocation, Reports), plus the shared agent-page parts it introduced (tab row, KPI tiles, workflow diagram, line chart). Visitor mode: Operate. Audience: ER nurses, doctors, admins and front desk on shift. Task: see who is in the ER and how urgent, spot missed deadlines, open a visit to triage or decide, register an arrival. Constraints: real data only; role gates unchanged (front desk gets no Diagnostics); live updates unchanged; 390–1920 px.

## Direction contract
THESIS: The ER at a glance on the night console: five triage cards that double as the queue's filter, the live queue beside the ER Agent glowing at the centre of its workflow, and what needs a person surfaced as insights with a button that opens it.
OWN-WORLD: The app's Night Console (DESIGN.md), with the ER's crimson (`agent-er`) on the active tab, the workflow hub and the first KPI tile; the four triage colours as tinted tags in lists and gradient tiles on the cards; step colours from the flow tokens.
STORY: A nurse lands, reads 15 in the ER with 2 critical, taps the Critical card to filter the queue, sees a red patient 9 h past the doctor target flagged in the queue and in the insights, presses Open and lands on that visit beside the full queue on Triage & Prioritisation.
FIRST VIEWPORT: Breadcrumb "Agent Swarm OS > ER Agent"; title with LIVE and the one-line description; four KPI tiles at the right (Patients in ER, Critical (Red), Avg. triage time, On-time response). The full-width tab row with Overview filled crimson. Five triage cards (Critical, Urgent, Stable, Non-urgent with their doctor targets and today's average wait; arrivals today by hour). Then the live queue, the ER Agent workflow, and capacity over staff on duty (three columns from 1560 px).
FORM: pinned by the user (mockup 05-er-agent.png in docs/design/hospital-os-mockups/ at the workspace root; "we need exact this design with this theme for each agents"). Real-data departures: no patient satisfaction tile (no data); the triage cards show today's wait against the target where the mockup has sparklines (no per-colour history); staff rows show the roster shift, not Online/Busy (no presence data); no row menus (no actions behind them); insights come from fixed rules over the live board and say "Rules", not "AI"; tabs Procedures and Live Monitoring are left out (no ER-specific data).
seed: none (skipped: the user pinned the design; no roll was run)
FINISH: self-reviewed against mockup 05 at 390–1920 px, every tab, and the admin, doctor, nurse and front desk roles; the detector is clean for the new files; DESIGN.md records the new shared parts. An independent finish review was not run this round.

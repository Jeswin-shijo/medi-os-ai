---
version: 1
slug: "src-components-screens-dischargeagentscreen-tsx"
primary_target: "src/components/screens/DischargeAgentScreen.tsx"
related_targets: ["src/components/discharge/DischargeOverview.tsx","src/components/discharge/DischargeFlowCard.tsx"]
---

# Discharge Agent page

Scope: the Discharge Agent screen and its four tabs (Overview, Discharge Queue, Discharge Summaries, Today's Discharges). Visitor mode: Operate. Audience: doctors and admins (order, sign, cancel), nurses (teaching, Patient left), front desk (gate pass, bill). Task: see who leaves today and tomorrow, what each discharge waits on, sign summaries, and close each stay on time. Constraints: real data only; role gates unchanged; live updates unchanged; 390–1920 px.

## Direction contract
THESIS: Each discharge as a lit checklist: the queue beside the Discharge Agent at the centre of its lines (order, summary, medicines, bill, teaching, follow-up, bed, gate pass), and the chosen patient's real checklist at the right.
OWN-WORLD: The app's Night Console (DESIGN.md) with the Discharge's ocean blue (`agent-discharge`) on the head tile, the active tab and the hub; linked steps in their agents' hues (Pharmacy orange, Revenue amber, Scheduling azure, Bed emerald).
STORY: A doctor lands, reads 2 summaries to sign in the head, sees the first patient's 7-of-7 checklist, opens Discharge Summaries and signs, then follows an overdue stay from the insights.
FIRST VIEWPORT: Head with four KPI tiles (ready, clearing, summaries to sign, average order to leaving); the tab row with counts; five stat cards; the queue with filters, the workflow and the checklist (three across from 1700 px; below that the checklist runs beside the queue and the workflow).
FORM: pinned by the user (mockup 09-discharge-agent.png in docs/design/hospital-os-mockups/ at the workspace root). Real-data departures: tabs Clearance Checklist, Pharmacy & Billing, Bed Release, Follow-up & Home Care and Reports are left out (the checklist lives beside the queue; the others have no data of their own); no "Add case" (a discharge starts from the doctor's order); the checklist shows the first patient's real lines until another is chosen; insights are fixed rules, badged "Rules"; the AI day summary stays, marked SAMPLE.
seed: none (skipped: the user pinned the design; no roll was run)
FINISH: self-reviewed against mockup 09 at 390–1920 px, every tab, and the doctor, admin, nurse and front desk roles; the detector is clean. An independent finish review was not run this round.

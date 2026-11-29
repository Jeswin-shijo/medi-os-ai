---
version: 1
slug: "src-components-screens-revenueagentscreen-tsx"
primary_target: "src/components/screens/RevenueAgentScreen.tsx"
related_targets: ["src/components/revenue/RevenueOverview.tsx","src/components/revenue/RevenueFlowCard.tsx"]
---

# Revenue Agent page

Scope: the Revenue Agent screen and its six tabs (Overview, Patient Billing, Estimates, Receivables & Payments, Price List, Approvals). Visitor mode: Operate. Audience: admins and front desk (bills, payments, approvals, prices). Task: see what is collected and outstanding, which bills need the desk, and act on deposits, final bills, refunds and missing prices. Constraints: real data only; role gates unchanged; 390–1920 px.

## Direction contract
THESIS: The hospital's money on one sheet: charges flowing in from the other agents to the Revenue Agent at the centre, the desk's work flowing out, and what is still owed.
OWN-WORLD: The app's Night Console (DESIGN.md) with Revenue's amber (`agent-revenue`) on the head tile, the active tab and the hub, all with dark ink (`ink-on-bright`) on the amber; bill types and payment modes in fixed tokens.
STORY: A desk clerk lands, reads ₹75,640 collected and 4 final bills waiting, opens the oldest final bill from the insights, prepares it, then checks the outstanding ring.
FIRST VIEWPORT: Head with five KPI tiles; the tab row with the needs-action count on Patient Billing; five stat cards; then revenue by bill type, the workflow and recent payments (three across from 1700 px).
FORM: pinned by the user (mockup 10-revenue-agent.png in docs/design/hospital-os-mockups/ at the workspace root). Real-data departures: no insurance, claims or denials (the system bills patients only, payer "self"), so the Insurance & Claims, Revenue Cycle, Financial Reports and Analytics tabs, the claims cards and the denials table are left out; revenue by department is revenue by bill type (OPD, ER, admission, walk-in) across every bill on record; insights are fixed rules, badged "Rules", with the AI explain-and-summarise box (SAMPLE) under them.
seed: none (skipped: the user pinned the design; no roll was run)
FINISH: self-reviewed against mockup 10 at 390–1920 px, every tab, and the admin and front desk roles; the detector is clean. An independent finish review was not run this round.

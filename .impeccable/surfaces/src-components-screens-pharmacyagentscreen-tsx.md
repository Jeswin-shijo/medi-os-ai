---
version: 1
slug: "src-components-screens-pharmacyagentscreen-tsx"
primary_target: "src/components/screens/PharmacyAgentScreen.tsx"
related_targets: ["src/components/pharmacy/PharmacyOverview.tsx","src/components/pharmacy/PharmacyFlowCard.tsx","src/components/pharmacy/PharmacyInsights.tsx","src/components/pharmacy/PharmacyOrderList.tsx","src/components/pharmacy/PharmacyAnalytics.tsx"]
---

# Pharmacy Agent page

Scope: the Pharmacy Agent screen and its seven tabs (Overview, Prescription Queue, Verification, Dispensing & Handover, Clarifications, Stock & Inventory, Reports & Analytics). Visitor mode: Operate. Audience: pharmacists (check, issue, stock), doctors and admins (order, answer queries), nurses (read). Task: see what is ordered by department, what waits to be checked or issued, which STAT medicines and queries are open, and what stock is low or expiring. Constraints: real data only; role gates unchanged; live updates unchanged; 390–1920 px.

## Direction contract
THESIS: The pharmacy's shift on one sheet: the prescription queue by department beside the Pharmacy Agent glowing at the centre of a medicine's route, STAT orders and open clarifications at the right, then what was issued, what stock is short or expiring, and what needs a person.
OWN-WORLD: The app's Night Console (DESIGN.md) with the Pharmacy's orange (`agent-pharmacy`) on the head tile, the active tab and the workflow hub; the route's steps coloured by role (blue intake and stock, emerald checks, violet pharmacist, amber issue, pink clarification, light blue inventory).
STORY: A pharmacist lands, reads 9 to check on the Verification tab badge, sees "STAT 3" and a red-flag order in insights, opens Verification and approves the oldest STAT, then checks the four low-stock lines.
FIRST VIEWPORT: Breadcrumb, the orange head tile, title with LIVE and the description; four KPI tiles (OPD, IPD and ER orders today, issued today). The tab row with counts on Verification, Dispensing & Handover and Clarifications. Five stat cards. Then the Prescription Queue (by department, with New order), the workflow and the STAT and clarification lists (three across from 1760 px; below that the queue takes its own row).
FORM: pinned by the user (mockup 07-pharmacy-agent.png in docs/design/hospital-os-mockups/ at the workspace root). Real-data departures: no OT orders tile or chip (orders come from OPD, wards and the ER); no Controlled Medicines or Staff & Workflow tabs and no Controlled Medicines Register (no data); no Pharmacy Staff on Duty card (pharmacists cannot read the roster); the On hold card is open queries; the workflow hub says what the agent does, not "AI Verification"; insights are fixed rules, badged "Rules".
seed: none (skipped: the user pinned the design; no roll was run)
FINISH: self-reviewed against mockup 07 at 390–1920 px, every tab, and the pharmacist, admin, doctor and nurse roles; the detector is clean for the Pharmacy files and its two old stripes are gone; a missing `--bg-surface` token that fell back to white (batch choices and flag explanations) is fixed. An independent finish review was not run this round.

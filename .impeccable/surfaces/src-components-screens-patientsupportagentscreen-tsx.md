---
version: 1
slug: "src-components-screens-patientsupportagentscreen-tsx"
primary_target: "src/components/screens/PatientSupportAgentScreen.tsx"
related_targets: ["src/components/support/SupportOverview.tsx","src/components/support/SupportFlowCard.tsx","src/components/support/SupportTicketsTab.tsx","src/components/support/SupportUpdatesTab.tsx","src/components/support/SupportCheckupsTab.tsx","src/components/support/SupportFeedbackTab.tsx","src/components/support/SupportTextsTab.tsx"]
---

# Patient Support Agent page

Scope: the Patient Support Agent screen and its six tabs (Overview, Inquiries & Tickets, Family Updates, Check-up Calls, Feedback & Complaints, Templates & FAQs). Visitor mode: Operate. Audience: front desk (new inquiries, consent, held updates), nurses (check-up calls by hand), doctors and admins (review worrying check-ups), admins (templates and settings). Task: see what families asked and were told, answer each question before its clock runs out, make the day-2 check-up calls, and catch a worrying answer or a complaint. Constraints: real data only; role gates unchanged; live updates unchanged; 390–1920 px.

## Direction contract
THESIS: Every family question as a ticket on a clock: the open questions beside the Patient Support Agent at the centre of what it sends and asks (updates, tickets, check-up calls, ratings), with the day's tickets and satisfaction below.
OWN-WORLD: The app's Night Console (DESIGN.md) with the pink `agent-support` hue on the head tile, the active tab and the hub; the hub card for the Headset glyph.
STORY: A front desk user lands, sees 2 escalated tickets in the head, opens the first open question, adds a note, and then sends a held family update from the Family Updates tab; later a doctor opens a worrying check-up call and marks it reviewed.
FIRST VIEWPORT: Head with six stat cards (Open tickets, Updates today, First response, Satisfaction, Escalated, Resolved today); the tab row; the open questions with type chips, and the workflow (side by side from 1500 px; stacked below).
FORM: pinned by the user (mockup 11-patient-support-agent.png in docs/design/hospital-os-mockups/ at the workspace root). Real-data departures: the mockup's Calls, Messages and Analytics tabs are left out (no data of their own; the page's tabs are tickets, family updates, check-up calls, feedback and templates); no invented figures; insights are fixed rules, badged "Rules"; the AI day summary stays, marked SAMPLE.
seed: none (skipped: the user pinned the design; no roll was run)
FINISH: reviewed at 390–1920 px by the task reviewers, every tab, and the admin, doctor, nurse and front desk roles; an independent whole-page design review was not run.

# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Hospital staff and admins on real shifts (confirmed by the user, 10 Nov 2026): doctors, nurses, pharmacists, lab staff, front desk and administrators at an Indian multi-speciality hospital. The demo hospital is St. Mary's in Nagercoil, Tamil Nadu. They work the clinical workstation all day, in wards, the ER, the lab, pharmacy and the front desk, often on shared desktop screens and sometimes on tablets or phones. Patients never sign in; they reach the hospital through calls, the reception kiosk and the waiting-room display, and those surfaces are out of scope here.

## Product Purpose
MediOS AI runs hospital operations with a swarm of cooperating agents: a Coordinator plus ER, Bed, Lab, Pharmacy, Discharge, Scheduling and Revenue agents, with Patient Support still to come. They are backed by one shared backend. The web workstation is where staff see what each agent is doing, act on what needs a person (approvals, triage confirmation, sign-off, payment), and work the classic clinical screens (patients, appointments, consultation, EMR, prescriptions, billing). Success means staff find what needs them within seconds, and never act on stale or invented information.

## Positioning
Agents act on fixed hospital rules and log every decision with its reason. People approve anything that needs a human, and every escalation follows a named duty ladder. The interface shows the agents at work, live, not a static report.

## Operating Context
- Live screens update over a server event stream. Clocks run on real time; the demo pins a clinic day (26 Sep 2026).
- Roles gate pages and actions: pharmacist and lab staff see only their agents, and so on.
- Printed artefacts (bills, receipts, gate passes, lab labels, discharge summaries) are paper and stay black-on-white.
- The AI runs in SAMPLE mode until an Anthropic key is added. Canned AI text is labelled SAMPLE.

## Capabilities and Constraints
- React 19, TypeScript, Vite; no CSS framework; design tokens in `src/index.css`, inline styles in screens; lucide-react icons.
- Every screen must work at 390, 768, 1024, 1280, 1366, 1440 and 1920 px.
- Real data only on working screens. A panel the backend cannot fill is left out or shown empty, never filled with made-up figures (user, 10 Nov 2026: the screens are for staff and admins on real shifts).
- Patient names, UHIDs and phones never go to the AI.

## Brand Commitments
- Name: MediOS AI.
- Visual world pinned by the user on 10 Nov 2026: the dark neon "Hospital OS · AI Agent Swarm" mockups in `docs/design/hospital-os-mockups/` at the workspace root, applied app-wide ("use the theme which I have sent"). Every agent page follows its own mockup's layout, one agent at a time.

## Evidence on Hand
- 11 mockups (`docs/design/hospital-os-mockups/01…11`).
- The live demo database (seeded) behind every agent page. The mockups' numbers, patient IDs, staff names and trend percentages are illustrative and must not be copied as data.

## Product Principles
1. What needs a person comes first and is impossible to miss.
2. Every figure on screen is real and current, or it is not shown.
3. The agents' work is visible: who did what, why, and what happens next.
4. One consistent vocabulary across every agent page, so learning one teaches all.

## Accessibility & Inclusion
WCAG AA contrast on the dark ground. Keyboard focus visible everywhere. Reduced-motion path for every animation. Icon-only buttons carry aria-labels.

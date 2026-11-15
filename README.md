# MediOS AI — Clinical Workstation (web)

React 19 + TypeScript + Vite web app for doctors: patients, appointments, consultation and EMR notes, labs, imaging, prescriptions, medications, billing, follow-ups, tasks, messages and settings. All records come from the MediOS backend in `../hospital backend`.

## Run it

```bash
# 1. Backend (see ../hospital backend/README.md)
cd "../hospital backend"
docker compose up -d mongodb
npm run seed          # demo hospital; login doctor@medios.ai / Admin@123
npm run start:dev     # API on http://localhost:4000/api

# 2. This app
cd "../hospital saas"
npm install
npm run dev           # http://localhost:5173, sign in with "Use demo account"
```

```bash
npm run build         # typecheck + production build
npm run lint          # oxlint
```

## Configuration

| Variable | Default | Purpose |
|---|---|---|
| `VITE_API_URL` | `http://localhost:4000/api` | Backend base URL, including `/api` |
| `VITE_CLINIC_DATE` | real date | Pins the clinic's "today" (`YYYY-MM-DD`) |

`.env.development` sets `VITE_CLINIC_DATE=2026-09-26` because the seeded demo data is one clinic day on 26 Sep 2026; schedules, ranges and new records line up with it. Production builds use the real date.

## How it is wired

```
src/
├── services/api.ts        fetch client: in-memory access token, cookie refresh + retry on 401, unwraps { data }, ApiError
├── services/index.ts      one service per backend module (patients, appointments, consultations, …)
├── context/AppContext.tsx session (restore, sign in/out, idle sign-out), shared patient list, active patient, toasts
├── hooks/useLoader.ts     load a screen's records when deps change; errors become toasts
├── hooks/usePatientChart.ts  a patient's meds, labs, imaging, timeline and visits for summary panels
├── utils/clinicDate.ts    the clinic's "today" and the record date formats
├── hooks/useCallRunner.ts  start an AI call and report its outcome
├── display/               the waiting-room display (/display): live feed, announcer, full-screen layout
├── kiosk/                 the card check-in kiosk (/kiosk): taps, result screen, slip printing
├── components/screens/    one screen per sidebar item (+ Login, Timeline, Vitals, Documents)
└── mock/                  reference content only: templates, guideline/knowledge library, demo AI text
```

Sessions:
- The access token (15 minutes) lives only in memory, never in `localStorage`. The refresh token is an httpOnly cookie the page cannot read. On a page load the app asks `/auth/refresh` whether a session exists. On a `401` it refreshes once (concurrent requests share one refresh) and retries, then signs out.
- The API must list this app's origin in `CORS_ORIGIN`, and the app sends `X-MediOS-Client` on every request (the API's CSRF check).
- Settings → General has a working **Change password** dialog. Settings → Security lists **active sessions** with per-device and all-device sign-out. The **Session Timeout** setting signs out an idle workstation.
- 2FA, login alerts, IP restrictions and audit-log access are shown as "coming soon": the API does not enforce them yet.

AI Call Agent:
- **AI Call Agent** screen (sidebar):
  - today's call numbers;
  - the call log with each conversation, the slots offered and what the system changed;
  - automation settings (automatic confirmations, calling hours, retries, bookable sessions, closed days);
  - the agent scripts to paste into the voice provider.
- **Appointments**:
  - each scheduled row shows a confirmation icon;
  - the details panel has **Call to confirm** and the latest call's result;
  - **Book by AI Call** in the header.
- **Follow-ups**: **Book by AI Call** in a row's menu. A booked slot updates the follow-up.
- **Going live with SnapServe:**
  - **Check connection** in the header reads each agent and the wallet without placing a call.
  - The **Agent Scripts** tab lists everything to set up: the scripts, the post-call notify URL, and the inbound agent's eight tools with their URLs, built from the public address under Automation.
  - A call whose result could not be read shows "What the provider sent", so the outcome names can be checked.
- **Inbound calls** (patients phoning the hospital) appear in the log with the purpose **Inbound**. They show what the call changed for the verified patient, or "Unverified caller".
  - Automation → **Calls to the hospital** decides whether callers may change appointments themselves. Only an admin can change it, or the API's public address (https only; a trailing `/api` is dropped).
  - The phone line checks a patient's date of birth, so **Add New Patient** (and an ER patient's **Fill in details**) take an optional date of birth, saved as "14 Mar 1992".
- `hooks/useCallRunner.ts` starts a call and follows it to the end with toasts. With the backend's simulated provider no phone rings; the screen says so and lets you pick how the pretend patient answers.

Token queue:
- **Token Queue** screen (sidebar):
  - check patients in: today's expected appointments, or search any registered patient for a walk-in, with priority and a note;
  - the room's current token with **Done, call next**, **Announce again**, **Did not come** and **Done only**;
  - the waiting line, skipped tokens and today's completed ones. Token slips can be printed.
  - Admins and doctors also get **Displays & Settings**: rooms, token prefix, announcements, names on the display, and display links.
- **Appointments**: **Check In** issues the token, and today's rows show their token number.
- **Card taps at the front desk.** A USB NFC reader on the reception computer works on the Token Queue screen:
  - a linked card checks its patient in;
  - an unknown card opens **New card**: pick the patient, link the card, and they are checked in.

  The card icon on a search result lists a patient's cards and links a new one: the reader types into the focused field. `hooks/useCardReader.ts` tells a reader's burst of keystrokes from typing by its speed. It ignores keys typed into text boxes.
- **Check-in kiosk** at `/kiosk#key=…`, on the computer the reader is plugged into:
  - The patient taps their card. The kiosk shows "Welcome, David R.", their token and how many are ahead, then resets after 10 s.
  - If the kiosk is set to print, it prints an 80 mm slip. For printing without a dialog, start Chrome with `--kiosk --kiosk-printing` and make the receipt printer the default.
  - An unknown card is sent to the front desk. A double tap shows the same token and does not reprint.
  - Add `&test=1` to the link for a box to type a card number in, for trying it without a reader.
  - Kiosks are added under **Displays & Settings**, each with a print switch.
- **Waiting-room display** at `/display#key=…`: full screen and without sign-in, made for a TV or monitor. It shows the called tokens with their rooms and who is next, and updates live. After one click it plays a chime and reads each call aloud, and it asks the screen to stay awake.
  - The key stays in the URL fragment, which browsers never send to a server.
  - The host must serve `index.html` for `/display` and `/kiosk`, as for any single-page app.

Beds:
- **Beds & Rooms** (sidebar; admin, doctor, nurse and front desk) has two tabs and a **LIVE** badge that follows the API's `/beds/stream`. **Overview** shows five cards (total, occupied, available, cleaning, blocked) with a trend and sparkline, an occupancy ring, unit cards, a floor plan, rooms, the movement log, the cleaning list, a trend chart and bed suggestions. **Bed map** is the tile board of every ward and bed (free, occupied, cleaning, held, blocked), with a floor filter and a details panel.
- **Bed Agent** (same roles) has five tabs: **Overview** (queue, discharge and admission outlook, availability by unit), **Requests** (every request with its decision detail and actions), **Discharge planning**, **Utilization** and **Settings** (admin).
- **Admit patient** (admin and doctor) is one short form: patient, needs, notes and a priority, then **Find a bed**. The Bed Agent picks the bed on its own within the fixed rules; a toast follows the request. Oxygen or fall risk found in the notes is added automatically. Needs that change the ward (isolation, ventilator, pregnancy, monitor) hold the request as **Needs attention**: a doctor confirms or dismisses them. When no bed fits, the request waits, raises an alert (header bell, Tasks & Alerts with **Open request** for roles with bed pages) and retries as beds free up. Anyone on Beds & Rooms or Bed Agent sees a toast when that happens, and the bell re-counts every minute. Each request shows who decided and why: AI, AI (sample), Rules or Staff.
- **Assign by hand** (admin and doctor), from a request, opens the choose-a-bed and confirm steps. A bed is held for 5 minutes with a countdown, and choosing a bed outside the rules needs a reason.
- **Nurses and front desk** cannot admit. From the bed panel they **Mark cleaned**, **Block** and **Unblock**, and release a sample occupant with **Release sample bed**. A real patient leaves only through the Discharge Agent (below). Admins have the **Allocate beds automatically** switch in Settings; when it is off, new requests wait for someone to assign a bed by hand.
- **AI** wording shows a **SAMPLE** label while the API runs in sample mode; if the AI is off or slow, the rule-based choice is used with no error. Settings → AI Assistant has the on/off switch and **Check connection** (admin).

AI Agents and the Coordinator:
- **AI Agents** is a group in the sidebar (admin, doctor, nurse and front desk; pharmacists see the Lab and Pharmacy Agents, lab staff only the Lab Agent). It lists the Coordinator Agent, ER, Bed, Lab, Pharmacy, Discharge, Scheduling, Revenue and Patient Support. Every agent is built. The group can be collapsed.
- **Coordinator Agent** page, live through the API's `/coordinator/stream` (a **LIVE** badge; it reloads every 30 seconds if the stream drops):
  - four cards: active workflows, agents coordinated, tasks routed today, escalations, with a 24-hour or 7-day range;
  - **Coordination queue**: open work waiting on an agent or a person, listed emergency first (critical, then high, medium, low; newest first within each), filtered by priority. **New request** (roles that may raise one) opens a short form;
  - **Workflow diagram**: the agents and the links between them. A link pulses when a message passes;
  - **Agent status** and **Coordination rules**. Admins switch rules on and off. Two are locked on (emergency first, escalate overdue). Rules for agents not built yet show "Coming with the … Agent";
  - **Decisions log**: the latest 50 messages, newest first: what each agent decided and why;
  - **Escalations and approvals**: open escalations first, each with its step, duty title, who holds it and **Acknowledge** (the same as in Tasks & Alerts; if your role may not, the server's reason shows). Then approvals: things that need a person (for example, a ward-changing need the Bed Agent could not decide). Only the roles an approval names can act on it; they and admins can **Reassign** it. **Open** goes to the request itself;
  - **Case view**: pick any row to see one patient's case: its number, state, agents, clocks (running and overdue) and the message timeline, until every agent's close check passes. Approvals are not shown there; they are in the card above. Opening and closing times also appear on the patient's **Timeline**.
- **Ask box** at the foot of the page answers questions about the hospital's activity ("Pending approvals", "Show agent workload"). It only answers: it never creates, changes or sends anything. Names, UHIDs, phones and database ids are replaced on the server before any text goes to the AI, and are put back only in the answer you see. With the AI off or slow, a plain rule-based answer is shown.
- **Settings → Coordinator** (admin only): escalation ladders (which duty title is told, step by step, and how many minutes to wait), duty titles and who holds each one, and the rules. A title nobody holds goes to every admin.
- **Acknowledge** on escalation alerts: when a clock runs out (for example a bed request waiting too long) the alert goes to the holders of the ladder's duty title, else to admins, and shows in the header bell and **Tasks & Alerts**. **Acknowledge** stops the ladder from moving up. If nobody does, it goes to the next step.
- **Who sees what:** admin, doctor, nurse and front desk see the Coordinator page, cases and the Ask box. Admin only: Settings → Coordinator. Pharmacist and lab have no access.

ER Agent:
- **ER Agent** page (AI Agents group; admin, doctor, nurse and front desk; not pharmacist or lab), live through the Coordinator stream (a **LIVE** badge):
  - four cards (patients in the ER, critical, average triage time, on-time doctor response) and a row of the four triage colours (red 10 min, orange 30, yellow 120, green 240 to the doctor) with counts and average waits;
  - **Expected arrivals**: calls and ambulances on the way, each with a countdown and **Add**; they drop off two hours after the expected time or when the patient arrives;
  - **ER queue**: everyone in the ER, red first, filtered by colour, with status, bay and a deadline (minutes left, or late). A patient with no name yet shows as `Unknown male, ER-0024` with a **Details pending** tag (also on the Patients list) until someone fills in the details;
  - **Visit panel** (select a row; it opens below the queue on narrow screens): triage and **Re-triage**, bay, pathways and their steps, **Seen by doctor**, a handover note with **Draft with AI**, the disposition, and the triage history;
  - **ER workflow** diagram, performance today, bay and bed capacity, staff on duty and recent ER events.
  - Reseed right before a demo: clocks run on real time.
- **New arrival**: search a registered patient, tap a card, or record an emergency with no ID (gender, approximate age, a description). Pick the complaint and how they came.
- **Triage form** (admin, doctor, nurse): complaint, the vitals and pain, then a **suggested colour** with its reasons, from fixed rules (the AI only words the explanation; a **SAMPLE** label shows in sample mode). Choosing a colour lower than suggested needs a reason. **Re-triage** always needs a reason and is kept in the history.
- **Bays**: after triage the panel suggests a bay (red goes to a resus bay when one is free). **Use** it or choose another.
- **Pathways** (chest pain, stroke, sepsis) start by themselves from the complaint and vitals, or by hand. Each step has a deadline and is ticked off in the panel. A step that runs late raises a clock and goes up the `er` ladder: ER nurse in charge, then ER consultant, then the medical superintendent. **Acknowledge** it in Tasks & Alerts.
- **Disposition** (admin and doctor): **Admit** opens the bed form; once the Bed Agent assigns a bed the patient leaves the ER and the case stays open. **Home**, **Transfer**, **Left against advice** and **Died** ask for an optional note; the visit leaves and the case closes once every agent's check passes.
- **Settings → ER** (admin only): the bays and stretchers (name, kind, out of use; a bay with a patient cannot be removed), the pathway step targets (1 to 240 minutes) and the **Start pathways automatically** switch.
- **Who can do what:** reads, arrivals and expected arrivals: admin, doctor, nurse and front desk. Triage, bays, steps and pathways: admin, doctor and nurse. Seen by doctor and disposition: admin and doctor. Re-triage: admin, doctor and nurse. Settings → ER and bay editing: admin only. Pharmacist and lab have no access.
- The demo seed makes `nurse@medios.ai` the ER nurse in charge and `doctor@medios.ai` the ER consultant. Test copy for this branch: API on 4400, web on 5184, database `medios_er_dev`.

Lab Agent:
- **Lab Agent** page (AI Agents group; admin, doctor, nurse, lab and pharmacist can open it; front desk cannot), live through the Coordinator stream (a **LIVE** badge). Title "Lab Agent": coordinates lab orders, sample collection, testing, result validation and reporting. Six tabs; the last one you used is remembered in this browser:
  - **Overview**: cards for orders, samples waiting, results waiting and critical results, a lab workflow diagram, recent orders, the sample collection queue, turnaround by test, performance today and open critical results;
  - **Orders**: every lab request with a search (patient, UHID or order number) and a status filter (All, Pending, In progress, Completed, Critical). **New order** (admin and doctor) picks the patient, up to 10 tests, a priority (**STAT**, **Urgent** or **Routine**), an optional note and an optional repeat after 1 to 72 hours. A line can be cancelled with a reason (the doctor who ordered it, or an admin);
  - **Collection**: samples still to be collected, grouped by location (ER, OPD, wards), each with its collect-by time. The **Scan or type the sample number** field takes a USB scanner (it types the number and presses Enter); numbers look like `S-261030-0001`. A request can be marked **Not collected** with a reason. **Labels** opens the print view, one label per tube (sample number, tube colour, tests, priority), and **Print** uses the browser's print box. Admin, nurse and lab collect and print;
  - **Processing** (admin and lab): **To receive** (mark a sample received, or **Reject** it with a reason: haemolysed, clotted, wrong tube, unlabelled, not enough sample, or other, which needs a note; a rejection makes a new sample on the same request for recollection) and **To enter** (type the values, which are flagged Low, High, Abnormal or **Critical** against the limits as you type);
  - **Results** (admin and lab): **Awaiting validation** and **Recently released**. A second person must **Release** a result: the person who entered it cannot. **Send back** returns it for re-entry with a reason. **Amend** changes a released result with a reason; it goes through validation again and is marked amended;
  - **Critical**: critical values with the time left to acknowledge (15 minutes). **Acknowledge** (admin and doctor) takes an optional note and records who and when.
- **Order tests** also appears in the ER visit panel (a **Tests** section for that visit, with each test's status, a critical badge and the release time) and on the Patients screen (admin and doctor). Collecting a blood culture for a patient on the sepsis pathway ticks "Blood cultures taken" by itself.
- **Critical results**: fixed limits (for example potassium below 2.8 or above 6.2, troponin I above 0.04, any growth in a blood culture) raise an alert in the header bell and **Tasks & Alerts**. If nobody acknowledges within 15 minutes it goes to the **Duty doctor** and then the Medical superintendent. A critical alert closes only when the result is acknowledged: **Acknowledge** it on the Critical tab or from the alert in Tasks & Alerts (admin and doctor; others see **Open in Lab Agent**). Such alerts have no checkbox and the escalation alert has no separate Acknowledge.
- **Lab Reports** screen: a released result appears as a report with its trend, one point for each release (a repeat shows two points). The report's AI summary is worded from a fixed template; no patient name, UHID, phone or id goes to the AI.
- **Coordinator**: Lab shows as online under Agent status. Its messages (ordered, collected, received, rejected, resulted, critical) appear in the decisions log and on the patient's case. A case stays open until every lab line is released or cancelled and every critical value is acknowledged.
- **Settings → Lab** (admin only): turnaround targets for each test (STAT and routine, in minutes; urgent is twice STAT) and the critical limits, each with its own Save button.
- **Who can do what:** reads: admin, doctor, nurse, lab and pharmacist. Order and cancel own lines: admin and doctor. Collect, not collected and labels: admin, nurse and lab. Receive, reject, enter, send back, release and amend: admin and lab. Acknowledge: admin and doctor. Settings → Lab: admin only. Front desk has no access.
- The demo seed makes `lab@medios.ai` Lab in charge and `doctor@medios.ai` the Duty doctor, and adds `pathologist@medios.ai` (role lab) as the second person for validation. Clocks run on real time, so reseed right before a demo. Test copy for this branch: API on 4600, web on 5186, database `medios_lab_dev`.

Pharmacy Agent:
- **Pharmacy Agent** page (AI Agents group; admin, doctor, nurse and pharmacist can open it; lab and front desk cannot), live through the Coordinator stream (a **LIVE** badge). It checks every medicine order for allergy, clashes, doubles, dose and kidney function, queues it for the pharmacist and issues it from stock. Five tabs; the last one you used is remembered in this browser:
  - **Overview**: cards for orders, to check, to issue and low stock, a pharmacy workflow diagram, recent orders (with a status filter), check time against target, stock alerts and performance today;
  - **To check**: lines waiting for the pharmacist. Each shows the medicine, dose, route, store and its flags (**red** or **amber**, each with an **Explain** button that gives a one-sentence, de-identified reason). The pharmacist **Approves** (a red flag needs a reason; a penicillin-class allergy needs an allergy review), sends a **Query** to the doctor (allergy, medicine clash, dose, kidney or other) or **Rejects** with a reason;
  - **To issue**: approved lines grouped as **ER**, **Main pharmacy** and **OPD counter**. The **Scan or type the batch number** field takes a USB scanner (it types the number and presses Enter); left blank, the oldest expiry is used. Issuing takes stock from the chosen store (ER store or main store). **Out of stock** raises a stock query to the doctor;
  - **Queries**: open queries with the time left (STAT 30 min, urgent 30 min, routine 120 min by default) and **Answered in the last 24 hours**. A doctor or admin **Answers**: change the product, dose, route, frequency or days (the new version is checked again and returns to To check), keep with a reason, cancel the line, stop an issued medicine, switch to another medicine, or wait for stock;
  - **Stock** (receive, adjust and reorder levels for admin and pharmacist): every product by store with batches, expiry and near-expiry marks, a **Low stock only** filter, **Receive stock**, adjust, remove expired (after a confirm) and a movement log. Receiving a low product clears its low-stock alert.
- **New order** (admin and doctor) picks the patient, up to 10 medicines from the list, a priority (**STAT**, **Urgent** or **Routine**) and an optional note. The flags show as you type. A red allergy needs the doctor's reason. **Order medicines** also appears in the ER visit panel (a **Medicines** section for that visit, with each line's status and issue time) and on the Patients screen.
- **Prescriptions** screen: a saved prescription is sent to Pharmacy by itself, and each medicine shows where it is (**To check**, **To issue**, **Issued**, **Not sent**, with a red-flag mark). Approved OPD lines wait at the **OPD counter** until handed over.
- **Tasks & Alerts**: a doctor's unanswered query raises a "Pharmacy query" alert, and a late one escalates to the **Duty doctor** and then the Medical superintendent. These alerts have **Answer** (admin and doctor) and no checkbox; they close when the query is answered. Low-stock alerts are ordinary Medication alerts that clear when the product is received.
- **Coordinator**: Pharmacy shows as online under Agent status, and its messages appear in the decisions log and on the patient's case. A case stays open while a line waits to be checked, has an unanswered query, or is approved but not issued in the ER or a ward.
- **Settings → Pharmacy** (admin only): the check, issue and query-answer targets for each priority (1 to 1440 minutes), the near-expiry window (1 to 365 days) and the locked-on medicine safety checks rule.
- **Who can do what:** reads and Explain: admin, doctor, nurse and pharmacist. Order, cancel an unissued line and answer queries: admin and doctor. Approve, query, reject, issue and out of stock: admin and pharmacist. Receive, adjust, remove expired and reorder levels: admin and pharmacist. Settings → Pharmacy: admin only. Lab and front desk have no access. The AI never receives a name, UHID, phone, id or free text.
- The demo seed makes `pharmacy@medios.ai` the pharmacist and `doctor@medios.ai` the Duty doctor. Clocks run on real time, so reseed right before a demo. Test copy for this branch: API on 4700, web on 5187, database `medios_pharmacy_dev`.

Scheduling Agent:
- **Scheduling Agent** page (AI Agents group; admin, doctor, nurse and front desk can open it; pharmacist and lab cannot), live through the Coordinator stream (a **LIVE** badge). It books appointments by doctor, procedures by room and team, pages consults, keeps the duty roster and offers new times when a booking has to move. Six tabs; the last one you used is remembered in this browser:
  - **Overview**: cards for appointments today, procedures today, open consults, the waitlist and conflicts, a workflow diagram, today's schedule, a day calendar, conflicts and alerts, room use today, and **Summarise today** (counts only go to the AI; a **SAMPLE** label shows in sample mode);
  - **Appointments**: the day's appointments by doctor (day picker and doctor filter). **Book appointment** (admin, doctor, front desk) picks the patient, doctor, a free slot, type and condition. **Move**, **Wants earlier** and **Cancel** act on a row, and **Add leave** (admin, or a doctor for themselves) moves that doctor's booked appointments to the Waitlist;
  - **Procedures & OT**: a room-by-hour day calendar with blocks, plus a list filtered by status (including **Can't book yet**). **Book procedure** picks the patient, procedure, priority (STAT, Urgent or Routine), earliest day and a note, and can also order the procedure's pre-tests in Lab. **Activate cath lab** (admin and doctor) asks to confirm, books a STAT angiography now and bumps any planned case in its way. **Start** and **Done** (admin, doctor, nurse), **Cancel** with a reason. Blocked rooms show on the calendar (admins set blocks in Settings → Scheduling);
  - **Consults**: open consults with the time left, who was paged and **Accept**, **Seen**, **Re-page** and **Cancel**. **Request consult** picks the patient, department, priority and a reason;
  - **Roster** (a week at a time, with **Copy last week**; admin edits with **Add to roster**: staff member, day, shift and the duty titles held on that shift);
  - **Waitlist**: everyone who has to move, with the reason (Doctor leave, Bumped, Wants an earlier time) and two offered times. **Book offered** (after speaking to the patient), **Find another**, **Cancel booking**, and **Call patient** (only when the AI call agent is switched on).
- **ER visit panel** has a **Consults & procedures** section: **Request consult**, **Book procedure**, **Activate cath lab** and **Order follow-up**, then the patient's consults and procedures with their status and time. **Patients** (the row menu) has the same four actions.
- **Tasks & Alerts**: a consult page is a High alert with **Accept** (admin and doctor; others see **Open in Scheduling**) and no checkbox. It closes when the consult is marked Seen. Late consults escalate to the Medical superintendent. Procedure pages, "Bumped" notices and "No <skill> available" alerts for unfilled roles are ordinary alerts for the fallback title. Conflicts raise one System alert each that clears itself.
- **Settings → Scheduling** (admin only): shift times, consult and waitlist targets, the Emergencies switch (**Emergencies may bump planned procedures**, the same rule as on the Coordinator page), room hours, turnover and blocks, procedure minutes, staff and skills, and the slot length of each doctor. A bad value shows the server's message next to the field.
- **Coordinator**: Scheduling shows as online under Agent status. Its messages appear in the decisions log and on the patient's case, and a case stays open while a consult is waiting or a procedure is booked.
- **Who can do what:** reads: admin, doctor, nurse and front desk. Book, move and cancel appointments and every waitlist action: admin, doctor and front desk. Request procedures and consults, Activate cath lab, follow-ups, Accept and Seen: admin and doctor. Start and Done: admin, doctor and nurse. Roster, rooms, staff and Settings → Scheduling: admin only. Pharmacist and lab have no access.
- The demo seed makes `nurse@medios.ai` ER nurse in charge and OT and cath lab in charge, `pharmacy@medios.ai` Pharmacist on duty, and adds doctor logins such as `rajesh@medios.ai` (cardiologist) and `kavitha@medios.ai`; password `Admin@123`, local only. Clocks and the roster run on real time of day (the morning shift starts at 08:00), so reseed right before a demo. Test copy for this branch: API on 4800, web on 5188, database `medios_scheduling_dev`.

Revenue Agent:
- **Revenue Agent** page (AI Agents group; admin and front desk, the billing desk, can open it; doctor, nurse, pharmacist and lab cannot), live through the Coordinator stream (a **LIVE** badge). It keeps every patient's running bill, asks for deposits and top-ups, drafts estimates, takes payments, prepares the final bill and pays refunds. It never holds care for money. Six tabs; the last one you used is remembered in this browser:
  - **Overview**: cards for collected today, open bills, deposits due, final bills waiting and refunds due, a workflow diagram, **Bills needing action** (deposit, top-up, final bill, refund, oldest first), collections by mode, charges that still **Need a price**, and **Summarise today** (counts only go to the AI; a **SAMPLE** label shows in sample mode);
  - **Running bills**: every bill with a search and state and type filters. A selected bill shows its charges by category (each with **Correct**), payments with **Receipt** and **Cancel payment** (admin), and a totals panel that says Balance due, Nothing due, Refund owed or In credit. **Take payment** (amount chips for the deposit, top-up or balance; cash, UPI or card; then **Print receipt**), **Add charge**, **Ask for discount**, **Write off balance**, **Print bill**, **Explain this bill**, and the final bill panel (**Prepare final bill** with its warnings, **Settle bill**, **Request refund**, **Pay refund**);
  - **Estimates**: the drafted estimate for each admission or booked procedure, with a low to high range. The desk edits the days and adds lines, and can print it;
  - **Payments**: the clinic day's receipts, newest first, with **Receipt** reprint and cancelled payments marked;
  - **Price list** (the desk reads; admin edits): every priced item by category, with a search. Items at 0 show **Needs price**; every change is logged;
  - **Approvals**: discounts, write-offs, charge changes, reversals and refunds waiting for an admin, with **Approve**, **Reject** and **Open bill**. A correction an admin asks for applies at once and never appears here.
- **Doctors and nurses** see only a patient's running total (charges, paid, balance) in the ER visit panel and on Patients, never a money screen. Pharmacist and lab see nothing of Revenue.
- **Billing** (sidebar) and the Patients billing tab now show Revenue bills for the billing desk; the Dashboard billing card and **Create Invoice** show only for admin and front desk (doctors and nurses get no billing card).
- **Tasks & Alerts**: deposit, top-up, final bill and refund tasks for the billing desk (for example **Collect advance** and **Pay refund RF-0001**). A task completes when the money is taken; late ones escalate to Billing in charge.
- **Settings → Revenue** (admin only): deposits by ward group, estimate days and daily allowance by ward, the top-up threshold, the final bill, top-up and refund targets and the receipt header. A bad value shows the server's message next to the field.
- **Coordinator**: Revenue shows as online under Agent status; its messages appear in the decisions log, and a case stays open until its bill is settled (the close check **Bill settled**).
- **Who can do what:** reads, payments, charges, correction and refund requests, prepare and settle: admin and front desk. Approve, reject, cancel a payment, price list and Settings → Revenue: admin only. Running total only: doctor and nurse.
- The demo seed makes the admin Billing in charge and loads about 27 bills in every state (Mohan Raj's open ER bill with an estimate, James Wilson's top-up, David Raj's final bill, settled bills, refund RF-0001 to pay, a discount waiting); password `Admin@123`, local only. Reseed right before a demo. Test copy for this branch: API on 4900, web on 5189, database `medios_revenue_dev`.
- **Checks:** `npm run build` and `npm run lint`. Print layouts (bill, receipt, estimate) use `src/utils/revenuePrint.ts`.

Discharge Agent:
- **Discharge Agent** page (AI Agents group; admin, doctor, nurse and front desk can open it; pharmacist and lab cannot), live through the Coordinator stream (a **LIVE** badge). It plans each discharge from the day of admission, runs the checklist after the doctor's order, drafts the summary for the doctor to sign and prints the gate pass. Four tabs; the last one you used is remembered in this browser:
  - **Overview**: five cards (Due today, with how many have no order yet; Clearing; Ready to leave; Order to leaving, today's average against the 2-hour target; Beds freeing today), **Today and tomorrow** (longest waiting first, with the patient and doctor, bed, kind, checklist progress, what it waits on and the clock), the chosen patient's **checklist panel** beside it (below it on narrow screens), a workflow diagram, and **Summarise today** (counts only go to the AI; a **SAMPLE** label shows in sample mode);
  - **Queue**: every plan in progress, filtered by ward, doctor and status and searchable, with the same panel. Doctors and admins **Change target** on a row;
  - **Summaries to sign**: unsigned summaries of open orders, oldest first, each opening the summary editor;
  - **Left today**: who left and how it ended, the times, order to leaving with an **Over target** mark, and reprints of the gate pass and the summary.
- **Checklist panel**:
  - **The order**: who ordered it, the **Order to leaving** and **Summary signed** clocks (or when the window opens), the planned leaving, diagnosis, condition and note, with **Start now** and **Cancel order**;
  - **The checklist**: each line with its owner, its state, what it waits for and who ticked it. The Lab line lists the stay's tests, with **Follow up later**. The actions follow the role: **Mark done**, **No take-home medicines**, **No follow-up needed**, **Open in Pharmacy**, **Open bill**, **Open summary** and the admin's **Mark done (no bill)**. The bill line shows **Settle last** while another agent's line still waits;
  - **Leaving**: **Print gate pass**, then **Patient left** (or **Body released** for a death) behind a confirm; **Left without discharge** (nurse and admin) asks for a reason and the time last seen; afterwards it shows how the stay ended.
- **Order discharge** (admin and doctor), from the panel, the bed panel or a patient's menu. The form has:
  - the kind (Home, Transfer, Against advice, Died) and the planned leaving time (today or tomorrow; now plus the target by default);
  - the diagnosis and condition, or for a death the time and cause of death;
  - the receiving hospital and reason (Transfer);
  - take-home medicines with the live safety flags. A red allergy needs "I know about this allergy" and a reason; a medicine that continues a ward medicine shows the note "Continues ward medicine";
  - the follow-up in N days with a doctor or department, or **No follow-up needed**;
  - a note for the summary, never sent to the AI.

  The hint under the form names the first thing still missing.
- **Summary editor** (**Open summary**, or a row of Summaries to sign): one box per heading. The "Course in hospital" paragraph shows where it came from (AI, **SAMPLE**, "From the record" or "Written by hand") and has **Redraft**. Then **Save**, **Sign** (**Save and sign** while there are unsaved changes), **Print** (A4) and, once signed and while the order is open, **Edit and re-sign**. If someone else changed the summary meanwhile, the editor says which sections changed and does not sign: a doctor never signs text they didn't see. Nurses and front desk can read it. A signed summary appears on the patient's Documents (an earlier signed version shows **Archived**) and Timeline.
- **Gate pass** (admin, nurse and front desk) prints on A5 once every required line is done. It shows the number, patient, UHID, bed, admitted and planned leaving times, and the bill line: "Bill settled: BL-0003", "Refund due: billing informed", or for a transfer "Balance due: billing informed". It also shows who issued it and two signature lines. A reprint says REPRINT. The header comes from Settings → Discharge, else the hospital's name.
- **Elsewhere in the app:**
  - **Beds & Rooms**: a bed whose patient has an order gets a Leaving soon marker (green once Ready to leave), with the planned time in its tip and a legend key. The bed panel shows "Discharge · 5 of 7 done · leaving ~09:32 AM" with **Open discharge**. **Order discharge** (admin and doctor) replaces the old Discharge button for real patients, and sample occupants keep **Release sample bed** (admin, nurse and front desk);
  - **Bed Agent**: its discharge planning shows **Ordered** stays, and a waiting request lists the **Beds leaving soon** that suit it (nothing is held);
  - **Patients**: **Order discharge** in an admitted patient's menu, a "Discharge 5 of 7 done · leaving ~…" line with **Open discharge**, and the statuses **Deceased** and **Left without discharge** (also in the Status filter);
  - **Pharmacy Agent**: take-home lines carry a **Take-home** tag and the planned leaving time;
  - **Tasks & Alerts**: the morning reminder ("Discharge due today, no order yet") and the discharge clock alerts have **Open discharge** and no checkbox; they close by themselves;
  - **Settings → Discharge** (admin only): the locked "Never discharge without a doctor's order" rule and the morning reminder switch, the order-to-leaving and summary targets, the reminder time, the default warning signs and the gate-pass header. **Settings → Revenue** gains **Checkout grace** (hours).
- **Coordinator**: Discharge shows as online under Agent status, its messages appear in the decisions log and on the patient's case, and a case stays open until the patient has left (close check **Discharge complete**).
- **Who can do what:** reads: admin, doctor, nurse and front desk. Order, change, cancel, Start now, the target day, Follow up later, the "not needed" choices, the summary and the cause-of-death certificate: admin and doctor. Teaching and documents, the against-advice form, Body handed over and Left without discharge: admin and nurse. Gate pass, Patient left and Body released: admin, nurse and front desk. Settings → Discharge and Mark done (no bill): admin only. Pharmacist and lab have no access.
- The demo seed loads David Raj's Home discharge (5 of 7 done: the nurse's teaching and the bill wait; his bill BL-0003 has a Needs price line and is in credit) and nine more stays in every state, and makes `nurse@medios.ai` the Ward nurse in charge; password `Admin@123`, local only. Seed after 09:00 and reseed right before a demo: clocks run on real time. Test copy for this branch: API on 4910, web on 5190, database `medios_discharge_dev`.
- **Checks:** `npx tsc --noEmit -p tsconfig.app.json`, `npm run lint` and `npm run build`. The print layouts (gate pass and summary) are in `src/utils/dischargePrint.ts`.

Patient Support Agent:
- **Patient Support Agent** page (AI Agents group; admin, doctor, nurse and front desk can open it; pharmacist and lab cannot), live through the Coordinator stream (a **LIVE** badge). It keeps families informed, takes questions as tickets with an owner and a clock, makes the check-up call after a patient goes home, and records ratings and complaints. Six tabs; the last one you used is remembered in this browser:
  - **Overview**: six cards (Open tickets, Updates today, First response against the target, Satisfaction, Escalated, Resolved today), the open questions with type chips (a row opens that ticket), the glowing workflow with live counts, tickets today with status chips, patient satisfaction (the average, a spark and ratings by aspect), communication today (phone, desk, family updates, check-up calls), insights from fixed rules (badged **Rules**, never AI), recent feedback, and the AI day summary (marked SAMPLE);
  - **Inquiries & Tickets**: every ticket, filtered and searched, with a panel: the caller, what was asked, the notes, the clock, and **Add note**, **In progress**, **Waiting on caller**, **Hand on** and **Resolve**. **New inquiry** (the desk) takes the caller, the patient (optional), the type, an Urgent tick and "At the desk" or "By phone", and **Answered on the spot** records it resolved at once. The hospital FAQ search sits in the dialog: a found answer fills in the resolution (a `{placeholder}` that has no value cannot be saved);
  - **Family Updates**: every update with its status (Sent or Sample, Waiting, Held, Skipped, Failed) and the reason in words. A phone is masked except for admins. On a **Held** row (the "automatic" switch is off), **Send now** and **Dismiss** (admin and front desk);
  - **Check-up Calls**: the calls due, done and needing a doctor. Opening a call shows the question form (the general or the cardiac list; the caller can switch). An emergency answer (for example severe chest pain) makes an ER expected-arrival card and a Critical alert, and then only **Save** remains (it works even when an earlier question was not reached). **No answer** records a try; after a missed try, or after the last one, the form stays open for a patient who rings back. **Mark reviewed** (admin and doctor) closes a worrying call;
  - **Feedback & Complaints**: ratings with their aspects, and **Record feedback** (the desk); a rating of 2 or less opens a Complaint ticket for the Patient relations officer;
  - **Templates & FAQs**: the family-update templates in English and Tamil, and the approved hospital facts. Admins edit and approve them. A template no one has approved is never sent.
- **Contact and consent** (admin, doctor, nurse and front desk): a patient's contact line on the Patients screen has **Edit** (the family contacts, language, and the two consent ticks for messages and calls, with who may be told what), and Add Patient and Fill in details save it after saving the patient. The line shows the language, who gets updates, the two ticks (Messages, Check-up calls) or "No consent recorded", and the Timeline gains a **Communication** category (admin, doctor, nurse and front desk only; an unknown category now falls back safely instead of breaking the page).
- **Tasks & Alerts**: an urgent ticket, an escalation and a worrying check-up show **Open ticket** or **Open check-up**, and have no checkbox; they close by themselves.
- **AI Call Agent**: the call log shows the new **Check-up** purpose and the call-back tickets; the inbound script and tools changed (see the backend README).
- **Settings → Patient Support** (admin only): quiet hours, working hours, the urgent and normal response targets, the check-up day and its calling window, the owner of each ticket type, one switch per family update, and the visiting hours text. **Settings → Integrations** now shows WhatsApp and SMS as "Sample mode · not connected" (they used to say Connected).
- **Hub and Coordinator**: Patient Support is a live card on the Agent Swarm OS hub, shows as online under the Coordinator's Agent status, and its messages appear in the decisions log.
- **Who can do what:** reads, tickets, contact and consent, and the check-up calls by hand: admin, doctor, nurse and front desk. Send now and Dismiss: admin and front desk. Mark reviewed: admin and doctor. Templates, FAQs and Settings → Patient Support: admin only. Pharmacist and lab have no access.
- The demo seed loads about 43 family updates, 15 tickets (two escalated), 7 check-up calls and 10 ratings, with consent for 9 patients. Deepika S has a check-up call due (try it by hand with a worrying answer), the `auto-off` update is the Held row to Send now, and `frontdesk@medios.ai` is the Patient relations officer; password `Admin@123`, local only. Reseed right before a demo: clocks run on real time. Test copy for this branch: API on 4930, web on 5192, database `medios_support_dev`.
- **Messaging is sample only.** No update reaches a real family yet: the API's `MESSAGE_PROVIDER` is `sample` or `none`.
- **Checks:** `npx tsc --noEmit -p tsconfig.app.json`, `npm run lint` and `npm run build`. Shared bits are in `src/utils/support.ts`.

Conventions:
- Patient-scoped records are always fetched by UHID. A screen never shows one patient's data under another patient's name; panels show an empty state instead.
- Missing clinical values render as "—", never as a typical reading.
- Writes go through the services and update local state from the server's response.

## Not connected yet

- **AI.** The Bed Agent is the only AI feature wired to the API (sample until the host has an Anthropic key). Panels marked **SAMPLE** (Consultation and EMR assistants, Voice to Notes) show canned demo text. Other "AI" answers summarise the open patient's record and say that AI is not connected.
- **Messaging providers.** No real WhatsApp or SMS provider: the Patient Support Agent's family updates are sample only (logged, never delivered), and with messaging off they are skipped.
- **Not built yet:** creating invoices, tasks and follow-ups; file upload for documents. These buttons say so when clicked. (Lab and medicine ordering work from Patients, the ER panel and their agent pages.)
- The guideline and knowledge libraries are bundled in `src/mock`, though the backend has `/api/knowledge` endpoints.

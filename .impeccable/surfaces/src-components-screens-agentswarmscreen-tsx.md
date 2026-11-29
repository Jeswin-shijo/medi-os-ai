---
version: 1
slug: "src-components-screens-agentswarmscreen-tsx"
primary_target: "src/components/screens/AgentSwarmScreen.tsx"
related_targets: ["src/components/layout/Sidebar.tsx","src/components/agents/WorkflowDiagram.tsx","src/components/agents/AskBox.tsx","src/components/agents/ApprovalsList.tsx"]
---

# Agent Swarm OS hub

Scope: the new hub page and the sidebar row that opens it. Visitor mode: Operate. Audience: admins, doctors, nurses and front desk (the roles that read the Coordinator). Task: see every agent's state and load at a glance, follow what the agents are doing, act on escalations and approvals, and ask the Coordinator a question. Constraints: real data only; 390–1920 px.

## Direction contract
THESIS: The whole swarm on one sheet: nine glowing agent cards, the live network with the Coordinator at its centre, and the work that needs a person.
OWN-WORLD: The app's Night Console (DESIGN.md); each agent in its own hue; the Coordinator's azure for the head.
STORY: An admin lands, reads 8/8 online and 72 escalations, sees the ER at 75% of capacity, acknowledges a lab escalation, then asks the Coordinator for the pending approvals.
FIRST VIEWPORT: Head with four KPI tiles (agents online, active workflows, tasks routed today, escalations); the agent cards (five across from 1560 px); then events, the network and active tasks.
FORM: pinned by the user (mockup 01-agent-swarm-os.png in docs/design/hospital-os-mockups/ at the workspace root). Real-data departures: no Inventory Agent (not part of MediOS); Patient Support shows "Not built yet"; the network is the Coordinator's real one, not an "AI Orchestrator"; the agent activity log is folded into the events card; the command centre is the Coordinator's Ask box (it answers, never acts).
seed: none (skipped: the user pinned the design; no roll was run)
FINISH: self-reviewed against mockup 01 at 390–1920 px and the admin, nurse and pharmacist roles; the detector is clean. An independent finish review was not run this round.

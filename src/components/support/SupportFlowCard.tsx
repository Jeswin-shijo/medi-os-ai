import React from 'react';
import { BookCheck, MessageCircleQuestion, PhoneCall, Send, ShieldCheck, Siren, Star, UsersRound } from 'lucide-react';
import type { CoordinatorEvent, SupportOverview } from '../../types';
import { AgentFlowDiagram, type FlowNode, type FlowPulse } from '../agents/AgentFlowDiagram';

/**
 * Which step a live Patient Support message touched, from its summary: "SP-0004 opened: Billing (Urgent)",
 * "SP-0004 handed on to Billing in charge", "MHK202600001: Admitted update (Sample)", "… update skipped (no-consent)",
 * "CU-0003: check-up done (sent-to-er)", "SP-0013: complaint from feedback (rated 2)".
 */
function stepOf(e: CoordinatorEvent): string | null {
  const s = (e.summary ?? '').toLowerCase();
  if (/from feedback/.test(s)) return 'feedback';
  if (/sent-to-er/.test(s)) return 'er';
  if (/check-up/.test(s)) return 'checkups';
  if (/handed on/.test(s)) return 'handoff';
  if (/update skipped/.test(s)) return 'consent';
  if (/ update \(/.test(s)) return 'updates';
  if (/opened|answered|resolved/.test(s)) return 'inquiries';
  return null;
}

interface SupportFlowCardProps {
  overview: SupportOverview | null;
  lastEvent: CoordinatorEvent | null;
}

/**
 * The mockup's "Patient Support Agent Workflow": the agent in the centre, questions and feedback coming in, family updates,
 * check-up calls, emergencies and hand-offs going out, each with today's live figure.
 */
export const SupportFlowCard: React.FC<SupportFlowCardProps> = ({ overview, lastEvent }) => {
  const f = overview?.flow;
  const nodes: FlowNode[] = f
    ? [
        {
          key: 'inquiries',
          icon: MessageCircleQuestion,
          title: ['Inquiries'],
          short: 'Inquiries',
          note: `${f.inquiries} today`,
          tip: 'Questions from the phone agent and the desk become numbered tickets, each with an owner and a target time',
          accent: 'var(--flow-blue)',
          spot: 'top-left',
          flow: 'in'
        },
        {
          key: 'updates',
          icon: Send,
          title: ['Family updates'],
          short: 'Updates',
          note: `${f.updates} sent today`,
          noteShort: `${f.updates} sent`,
          tip: 'Admission, procedure, bill, discharge and follow-up updates to the family, from approved templates',
          accent: 'var(--green-emerald)',
          spot: 'top',
          flow: 'out'
        },
        {
          key: 'feedback',
          icon: Star,
          title: ['Feedback'],
          short: 'Feedback',
          note: `${f.feedback} today`,
          tip: 'Ratings from check-up calls and the desk; a rating of 1 or 2, or a complaint, opens a complaint ticket',
          accent: 'var(--flow-amber)',
          spot: 'top-right',
          flow: 'in'
        },
        {
          key: 'answers',
          icon: BookCheck,
          title: ['Approved', 'answers'],
          short: 'Answers',
          tip: 'Every text and hospital fact comes from an approved template; the agent never writes clinical advice',
          accent: 'var(--flow-white)',
          spot: 'left',
          flow: 'both'
        },
        {
          key: 'handoff',
          icon: UsersRound,
          title: ['Staff', 'hand-off'],
          short: 'Hand-off',
          note: `${f.handOns} handed on today`,
          noteShort: `${f.handOns} today`,
          tip: 'A ticket goes to the right owner (front desk, billing, ward, duty doctor or patient relations), and up the ladder when it waits too long',
          accent: 'var(--flow-orange)',
          spot: 'right',
          flow: 'out'
        },
        {
          key: 'checkups',
          icon: PhoneCall,
          title: ['Check-up', 'calls'],
          short: 'Check-ups',
          note: `${f.checkupsDue} to do`,
          tip: 'A call a few days after going home: medicines, warning signs and the follow-up',
          accent: 'var(--agent-lab)',
          spot: 'bottom-left',
          flow: 'out'
        },
        {
          key: 'er',
          icon: Siren,
          title: ['Emergencies', 'to the ER'],
          short: 'ER',
          note: `${f.emergencies} today`,
          tip: 'An emergency call or an emergency answer on a check-up tells the ER at once and reads the emergency line',
          accent: 'var(--agent-er)',
          spot: 'bottom',
          flow: 'out'
        },
        {
          key: 'consent',
          icon: ShieldCheck,
          title: ['Consent', '& skips'],
          short: 'Consent',
          note: `${f.skipped} skipped · ${f.held} held`,
          noteShort: `${f.skipped} skipped`,
          tip: 'Nothing goes without consent: an update is skipped with its reason, or held for a person to send',
          accent: 'var(--cyan-lab)',
          spot: 'bottom-right',
          flow: 'both'
        }
      ]
    : [];
  const key = lastEvent ? stepOf(lastEvent) : null;
  const pulses: FlowPulse[] = lastEvent && key ? [{ id: lastEvent.id, key }] : [];
  return (
    <section className="medios-card bagent-card er-card er-flowcard supov-flow" aria-label="Patient Support Agent workflow">
      <div className="card-header-row">
        <h3 className="card-title">Patient Support Agent Workflow</h3>
      </div>
      {f ? (
        <AgentFlowDiagram
          hub={{ title: 'Patient Support Agent', lines: ['Consent first', 'Approved texts only', 'Hand-off to staff'], accent: 'var(--agent-support)' }}
          nodes={nodes}
          pulses={pulses}
          label={`Patient Support workflow: ${f.inquiries} questions today, ${f.updates} family updates sent, ${f.checkupsDue} check-up calls to do`}
        />
      ) : (
        <p className="data-empty">Loading the workflow…</p>
      )}
    </section>
  );
};

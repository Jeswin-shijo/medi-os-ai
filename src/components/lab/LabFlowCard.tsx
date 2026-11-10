import React from 'react';
import { BadgeCheck, ClipboardList, FileCheck, Microscope, Siren, TestTube } from 'lucide-react';
import type { CoordinatorEvent, LabCollectionItem, LabCriticalRow, LabOverview, LabRequestView } from '../../types';
import { AgentFlowDiagram, type FlowNode, type FlowPulse } from '../agents/AgentFlowDiagram';

/** Which step a live Lab message touched, from its summary ("LR-0001: S-… collected (…)", "… released", "… critical …"). */
function stepOf(e: CoordinatorEvent): string | null {
  const s = (e.summary ?? '').toLowerCase();
  if (/critical/.test(s)) return 'critical';
  if (/released|finished/.test(s)) return 'report';
  if (/received/.test(s)) return 'processing';
  if (/collected|rejected|recollect/.test(s)) return 'collection';
  if (/\((stat|urgent|routine)\)|cancelled/.test(s)) return 'order';
  return null;
}

const count = (n: number | null | undefined, words: string, none: string) => (n ? `${n} ${words}` : none);
/** The note in a few characters, for a narrow card. */
const brief = (n: number | null | undefined, word: string) => `${n ?? 0} ${word}`;

interface LabFlowCardProps {
  overview: LabOverview | null;
  requests: LabRequestView[] | null;
  collection: LabCollectionItem[] | null;
  critical: LabCriticalRow[] | null;
  lastEvent: CoordinatorEvent | null;
}

/** The mockup's "Lab Agent Workflow": the Lab Agent in the centre and a request's route around it, each step with its live count. */
export const LabFlowCard: React.FC<LabFlowCardProps> = ({ overview, requests, collection, critical, lastEvent }) => {
  const cards = overview?.cards;
  const toValidate = (requests ?? []).reduce((n, r) => n + r.lines.filter((l) => l.status === 'awaiting-validation').length, 0);
  const openCritical = (critical ?? []).filter((c) => !c.ackAt).length;
  const nodes: FlowNode[] = [
    {
      key: 'order',
      icon: ClipboardList,
      title: ['Test order', 'intake'],
      short: 'Order',
      note: count(cards?.ordersToday.value, 'today', 'None today'),
      noteShort: brief(cards?.ordersToday.value, 'today'),
      tip: 'Doctors order tests from Patients, the ER or here; samples are grouped by tube and labels print with a barcode',
      accent: 'var(--flow-blue)',
      spot: 'top-left',
      flow: 'in'
    },
    {
      key: 'collection',
      icon: TestTube,
      title: ['Sample', 'collection'],
      short: 'Collect',
      note: collection ? count(collection.length, 'waiting', 'None waiting') : undefined,
      noteShort: collection ? brief(collection.length, 'waiting') : undefined,
      tip: 'Nurses and lab staff scan the barcode to collect; collecting more than 15 minutes early is refused',
      accent: 'var(--green-emerald)',
      spot: 'top',
      flow: 'out'
    },
    {
      key: 'processing',
      icon: Microscope,
      title: ['Sample', 'processing'],
      short: 'Process',
      note: count(cards?.inProcessing.value, 'in progress', 'None in progress'),
      noteShort: brief(cards?.inProcessing.value, 'now'),
      tip: 'The lab receives or rejects each sample (a rejection orders a recollection) and enters results, flagged by fixed rules',
      accent: 'var(--orange-amber)',
      spot: 'top-right',
      flow: 'in'
    },
    {
      key: 'validation',
      icon: BadgeCheck,
      title: ['Result', 'validation'],
      short: 'Validate',
      note: requests ? count(toValidate, 'to validate', 'None waiting') : undefined,
      noteShort: requests ? brief(toValidate, 'waiting') : undefined,
      tip: 'A second person, such as the pathologist, validates: whoever entered a result cannot release it',
      accent: 'var(--agent-lab)',
      spot: 'bottom-left',
      flow: 'out'
    },
    {
      key: 'report',
      icon: FileCheck,
      title: ['Report', 'release'],
      short: 'Report',
      note: count(cards?.resultsCompleted.value, 'released today', 'None yet today'),
      noteShort: brief(cards?.resultsCompleted.value, 'today'),
      tip: 'Release writes the Lab Report; an amendment keeps its history and needs a second person',
      accent: 'var(--blue-text)',
      spot: 'bottom',
      flow: 'out'
    },
    {
      key: 'critical',
      icon: Siren,
      title: ['Critical alert', '& acknowledgement'],
      short: 'Critical',
      note: critical ? count(openCritical, 'to acknowledge', 'None open') : undefined,
      noteShort: critical ? brief(openCritical, 'open') : undefined,
      tip: 'A critical value alerts the duty doctor, who must acknowledge it within 15 minutes, or it escalates',
      accent: 'var(--red-rose)',
      spot: 'bottom-right',
      flow: 'out'
    }
  ];
  const key = lastEvent ? stepOf(lastEvent) : null;
  const pulses: FlowPulse[] = lastEvent && key ? [{ id: lastEvent.id, key }] : [];
  return (
    <section className="medios-card bagent-card er-card er-flowcard labov-flow" aria-label="Lab Agent workflow">
      <div className="card-header-row">
        <h3 className="card-title">Lab Agent Workflow</h3>
      </div>
      {overview ? (
        <AgentFlowDiagram
          hub={{ title: 'Lab Agent', lines: ['Order · Collect · Test', 'Validate · Release'], accent: 'var(--agent-lab)' }}
          nodes={nodes}
          pulses={pulses}
          label={`Lab workflow: ${collection?.length ?? 0} samples waiting, ${openCritical} critical results to acknowledge`}
        />
      ) : (
        <p className="data-empty">Loading the workflow…</p>
      )}
    </section>
  );
};

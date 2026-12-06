import {
  OUTREACH_STATUS_CATALOG,
  OUTREACH_STATUSES,
  transitionOutreachStatus,
} from '../src/outreach-status.ts';

const FIXTURE_PROSPECTS = [
  { id: 'fixture-001', restaurant: 'Spice Garden Jaipur (Fixture)', email: 'demo-spice@example.test' },
  { id: 'fixture-002', restaurant: 'Royal Tandoor Test (Fixture)', email: 'demo-tandoor@example.test' },
  { id: 'fixture-003', restaurant: 'Bistro Nine Sandbox (Fixture)', email: 'demo-bistro@example.test' },
];

console.log('=== N03 Outreach Status Catalog (11 Unambiguous Statuses) ===');
console.table(
  OUTREACH_STATUSES.map((status) => ({
    status,
    slug: OUTREACH_STATUS_CATALOG[status].slug,
    uiLabel: OUTREACH_STATUS_CATALOG[status].label,
    timestampField: OUTREACH_STATUS_CATALOG[status].timestampField,
  })),
);

console.log('\n=== Fixture 1: Happy Path Lifecycle (Imported -> Replied) ===');
let happyRecord = { id: FIXTURE_PROSPECTS[0].id, recipientEmail: FIXTURE_PROSPECTS[0].email };
const happySequence = [
  'IMPORTED',
  'ELIGIBLE',
  'APPROVED',
  'QUEUED',
  'PROVIDER_ACCEPTED',
  'SENT',
  'DELIVERED',
  'REPLIED',
];

for (const [idx, nextStatus] of happySequence.entries()) {
  const ts = new Date(Date.UTC(2026, 11, 1, 10, idx * 5, 0));
  happyRecord = { ...happyRecord, ...transitionOutreachStatus(happyRecord, nextStatus, ts) };
}
console.log(JSON.stringify(happyRecord, null, 2));

console.log('\n=== Fixture 2: Illegal Transition Guard Verification ===');
for (const [from, to] of [
  ['QUEUED', 'DELIVERED'],
  ['PROVIDER_ACCEPTED', 'DELIVERED'],
  ['OPTED_OUT', 'QUEUED'],
]) {
  try {
    transitionOutreachStatus({ sendStatus: from }, to);
    console.error(`ERROR: Expected ${from} -> ${to} to throw!`);
    process.exitCode = 1;
  } catch (err) {
    console.log(`BLOCKED [${from} -> ${to}]: ${err.message}`);
  }
}

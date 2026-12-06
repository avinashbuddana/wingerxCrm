import assert from 'node:assert/strict';
import test from 'node:test';

import {
  canTransitionOutreachStatus,
  getOutreachStatusLabel,
  OUTREACH_STATUS_CATALOG,
  OUTREACH_STATUSES,
  transitionOutreachStatus,
} from '../src/outreach-status.ts';

test('defines all 11 required outreach statuses with consistent labels and timestamp fields', () => {
  assert.deepEqual(
    OUTREACH_STATUSES.map((status) => OUTREACH_STATUS_CATALOG[status].slug),
    [
      'imported',
      'eligible',
      'approved',
      'queued',
      'provider-accepted',
      'sent',
      'delivered',
      'bounced',
      'failed',
      'replied',
      'opted-out',
    ],
  );

  for (const status of OUTREACH_STATUSES) {
    const meta = OUTREACH_STATUS_CATALOG[status];
    assert.equal(getOutreachStatusLabel(status), meta.label);
    assert.ok(meta.timestampField.endsWith('At'));
  }
});

test('walks a valid lifecycle from imported to delivered and replied with event timestamps', () => {
  let record: Record<string, unknown> = {};
  const steps = [
    ['IMPORTED', 'importedAt', '2026-12-01T10:00:00.000Z'],
    ['ELIGIBLE', 'eligibleAt', '2026-12-01T10:05:00.000Z'],
    ['APPROVED', 'approvedAt', '2026-12-01T10:10:00.000Z'],
    ['QUEUED', 'queuedAt', '2026-12-01T10:15:00.000Z'],
    ['PROVIDER_ACCEPTED', 'providerAcceptedAt', '2026-12-01T10:16:00.000Z'],
    ['SENT', 'sentAt', '2026-12-01T10:17:00.000Z'],
    ['DELIVERED', 'deliveredAt', '2026-12-01T10:18:00.000Z'],
    ['REPLIED', 'repliedAt', '2026-12-01T12:00:00.000Z'],
  ] as const;

  for (const [status, timestampField, iso] of steps) {
    const patch = transitionOutreachStatus(record, status, new Date(iso));
    record = { ...record, ...patch };
    assert.equal(record.sendStatus, status);
    assert.equal(record[timestampField], iso);
  }

  assert.equal((record.timeline as unknown[]).length, 8);
});

test('rejects illegal transitions and prevents queued or provider-accepted from appearing as delivered', () => {
  assert.equal(canTransitionOutreachStatus('QUEUED', 'DELIVERED'), false);
  assert.equal(canTransitionOutreachStatus('PROVIDER_ACCEPTED', 'DELIVERED'), false);
  assert.equal(canTransitionOutreachStatus('QUEUED', 'SENT'), false);
  assert.equal(canTransitionOutreachStatus('OPTED_OUT', 'QUEUED'), false);

  assert.throws(
    () => transitionOutreachStatus({ sendStatus: 'QUEUED' }, 'DELIVERED'),
    /Illegal outreach status transition from QUEUED \(Queued\) to DELIVERED \(Delivered\)/,
  );

  assert.throws(
    () => transitionOutreachStatus({ sendStatus: 'PROVIDER_ACCEPTED' }, 'DELIVERED'),
    /Illegal outreach status transition from PROVIDER_ACCEPTED \(Provider accepted\) to DELIVERED \(Delivered\)/,
  );

  assert.throws(
    () => transitionOutreachStatus({ sendStatus: 'OPTED_OUT' }, 'SENT'),
    /Illegal outreach status transition from OPTED_OUT/,
  );
});

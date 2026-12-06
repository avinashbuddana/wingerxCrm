export const OUTREACH_STATUSES = [
  'IMPORTED',
  'ELIGIBLE',
  'APPROVED',
  'QUEUED',
  'PROVIDER_ACCEPTED',
  'SENT',
  'DELIVERED',
  'BOUNCED',
  'FAILED',
  'REPLIED',
  'OPTED_OUT',
] as const;

export type OutreachStatus = (typeof OUTREACH_STATUSES)[number];

export type OutreachTimestampField =
  | 'importedAt'
  | 'eligibleAt'
  | 'approvedAt'
  | 'queuedAt'
  | 'providerAcceptedAt'
  | 'sentAt'
  | 'deliveredAt'
  | 'bouncedAt'
  | 'failedAt'
  | 'repliedAt'
  | 'optedOutAt';

export interface OutreachStatusMetadata {
  value: OutreachStatus;
  slug: string;
  label: string;
  color: 'gray' | 'blue' | 'purple' | 'yellow' | 'turquoise' | 'green' | 'orange' | 'red';
  timestampField: OutreachTimestampField;
  position: number;
}

/**
 * Single source of truth for status chips and timeline labels across every screen.
 */
export const OUTREACH_STATUS_CATALOG: Record<OutreachStatus, OutreachStatusMetadata> = {
  IMPORTED: {
    value: 'IMPORTED',
    slug: 'imported',
    label: 'Imported',
    color: 'gray',
    timestampField: 'importedAt',
    position: 0,
  },
  ELIGIBLE: {
    value: 'ELIGIBLE',
    slug: 'eligible',
    label: 'Eligible',
    color: 'blue',
    timestampField: 'eligibleAt',
    position: 1,
  },
  APPROVED: {
    value: 'APPROVED',
    slug: 'approved',
    label: 'Approved',
    color: 'purple',
    timestampField: 'approvedAt',
    position: 2,
  },
  QUEUED: {
    value: 'QUEUED',
    slug: 'queued',
    label: 'Queued',
    color: 'yellow',
    timestampField: 'queuedAt',
    position: 3,
  },
  PROVIDER_ACCEPTED: {
    value: 'PROVIDER_ACCEPTED',
    slug: 'provider-accepted',
    label: 'Provider accepted',
    color: 'turquoise',
    timestampField: 'providerAcceptedAt',
    position: 4,
  },
  SENT: {
    value: 'SENT',
    slug: 'sent',
    label: 'Sent',
    color: 'blue',
    timestampField: 'sentAt',
    position: 5,
  },
  DELIVERED: {
    value: 'DELIVERED',
    slug: 'delivered',
    label: 'Delivered',
    color: 'green',
    timestampField: 'deliveredAt',
    position: 6,
  },
  BOUNCED: {
    value: 'BOUNCED',
    slug: 'bounced',
    label: 'Bounced',
    color: 'orange',
    timestampField: 'bouncedAt',
    position: 7,
  },
  FAILED: {
    value: 'FAILED',
    slug: 'failed',
    label: 'Failed',
    color: 'red',
    timestampField: 'failedAt',
    position: 8,
  },
  REPLIED: {
    value: 'REPLIED',
    slug: 'replied',
    label: 'Replied',
    color: 'green',
    timestampField: 'repliedAt',
    position: 9,
  },
  OPTED_OUT: {
    value: 'OPTED_OUT',
    slug: 'opted-out',
    label: 'Opted out',
    color: 'red',
    timestampField: 'optedOutAt',
    position: 10,
  },
};

/**
 * Allowed state transitions.
 * Prevents skipping delivery stages (e.g. QUEUED or PROVIDER_ACCEPTED cannot jump to DELIVERED).
 */
export const ALLOWED_OUTREACH_TRANSITIONS: Record<OutreachStatus, readonly OutreachStatus[]> = {
  IMPORTED: ['ELIGIBLE', 'FAILED', 'OPTED_OUT'],
  ELIGIBLE: ['APPROVED', 'FAILED', 'OPTED_OUT'],
  APPROVED: ['QUEUED', 'FAILED', 'OPTED_OUT'],
  QUEUED: ['PROVIDER_ACCEPTED', 'FAILED', 'OPTED_OUT'],
  PROVIDER_ACCEPTED: ['SENT', 'BOUNCED', 'FAILED', 'OPTED_OUT'],
  SENT: ['DELIVERED', 'BOUNCED', 'FAILED', 'REPLIED', 'OPTED_OUT'],
  DELIVERED: ['REPLIED', 'BOUNCED', 'OPTED_OUT'],
  BOUNCED: ['OPTED_OUT'],
  FAILED: ['QUEUED', 'OPTED_OUT'],
  REPLIED: ['OPTED_OUT'],
  OPTED_OUT: [],
};

export interface OutreachTimelineEvent {
  status: OutreachStatus;
  label: string;
  timestamp: string;
}

export function canTransitionOutreachStatus(
  fromStatus: OutreachStatus,
  toStatus: OutreachStatus,
): boolean {
  const allowed = ALLOWED_OUTREACH_TRANSITIONS[fromStatus];
  return Array.isArray(allowed) && allowed.includes(toStatus);
}

export function getOutreachStatusLabel(status: OutreachStatus): string {
  const meta = OUTREACH_STATUS_CATALOG[status];
  if (!meta) {
    throw new Error(`Unknown outreach status: ${String(status)}`);
  }
  return meta.label;
}

export function transitionOutreachStatus(
  record: Record<string, unknown>,
  nextStatus: OutreachStatus,
  at: Date = new Date(),
): Record<string, unknown> {
  const currentStatus = record.sendStatus as OutreachStatus | undefined;
  const nextMeta = OUTREACH_STATUS_CATALOG[nextStatus];

  if (!nextMeta) {
    throw new Error(`Invalid target outreach status: ${String(nextStatus)}`);
  }

  if (currentStatus) {
    if (!OUTREACH_STATUS_CATALOG[currentStatus]) {
      throw new Error(`Invalid current outreach status: ${String(currentStatus)}`);
    }
    if (!canTransitionOutreachStatus(currentStatus, nextStatus)) {
      throw new Error(
        `Illegal outreach status transition from ${currentStatus} (${getOutreachStatusLabel(currentStatus)}) to ${nextStatus} (${nextMeta.label})`,
      );
    }
  }

  const isoTimestamp = at.toISOString();
  const existingTimeline: OutreachTimelineEvent[] = Array.isArray(record.timeline)
    ? [...(record.timeline as OutreachTimelineEvent[])]
    : [];

  existingTimeline.push({
    status: nextStatus,
    label: nextMeta.label,
    timestamp: isoTimestamp,
  });

  return {
    sendStatus: nextStatus,
    [nextMeta.timestampField]: isoTimestamp,
    timeline: existingTimeline,
  };
}

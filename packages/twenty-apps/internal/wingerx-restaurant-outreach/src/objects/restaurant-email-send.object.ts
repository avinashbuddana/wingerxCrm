import { defineObject, FieldType } from 'twenty-sdk/define';
import { OUTREACH_STATUS_CATALOG, OUTREACH_STATUSES } from '../outreach-status';

export const RESTAURANT_EMAIL_SEND_ID = 'ba75fd20-8c0c-4d24-8f35-176d5973b100';
export const RESTAURANT_EMAIL_SEND_FIELDS = {
  name: 'ba75fd20-8c0c-4d24-8f35-176d5973b101',
  recipientEmail: 'ba75fd20-8c0c-4d24-8f35-176d5973b102',
  prospectReference: 'ba75fd20-8c0c-4d24-8f35-176d5973b103',
  dispatchKey: 'ba75fd20-8c0c-4d24-8f35-176d5973b104',
  dispatchSlot: 'ba75fd20-8c0c-4d24-8f35-176d5973b105',
  dispatchDay: 'ba75fd20-8c0c-4d24-8f35-176d5973b106',
  sendStatus: 'ba75fd20-8c0c-4d24-8f35-176d5973b107',
  providerMessageId: 'ba75fd20-8c0c-4d24-8f35-176d5973b108',
  sentAt: 'ba75fd20-8c0c-4d24-8f35-176d5973b109',
  pipelineCheckedAt: 'ba75fd20-8c0c-4d24-8f35-176d5973b110',
  importedAt: 'ba75fd20-8c0c-4d24-8f35-176d5973b111',
  eligibleAt: 'ba75fd20-8c0c-4d24-8f35-176d5973b112',
  approvedAt: 'ba75fd20-8c0c-4d24-8f35-176d5973b113',
  queuedAt: 'ba75fd20-8c0c-4d24-8f35-176d5973b114',
  providerAcceptedAt: 'ba75fd20-8c0c-4d24-8f35-176d5973b115',
  deliveredAt: 'ba75fd20-8c0c-4d24-8f35-176d5973b116',
  bouncedAt: 'ba75fd20-8c0c-4d24-8f35-176d5973b117',
  failedAt: 'ba75fd20-8c0c-4d24-8f35-176d5973b118',
  repliedAt: 'ba75fd20-8c0c-4d24-8f35-176d5973b119',
  optedOutAt: 'ba75fd20-8c0c-4d24-8f35-176d5973b120',
};

const textFields = [
  ['name', 'Restaurant'],
  ['recipientEmail', 'Recipient email'],
  ['prospectReference', 'Restaurant record ID'],
  ['dispatchKey', 'Send key'],
  ['dispatchSlot', 'Daily slot'],
  ['dispatchDay', 'Outreach date (IST)'],
  ['providerMessageId', 'Message ID'],
] as const;

const timestampFields = [
  ['importedAt', 'Imported at'],
  ['eligibleAt', 'Eligible at'],
  ['approvedAt', 'Approved at'],
  ['queuedAt', 'Queued at'],
  ['providerAcceptedAt', 'Provider accepted at'],
  ['sentAt', 'Sent at'],
  ['deliveredAt', 'Delivered at'],
  ['bouncedAt', 'Bounced at'],
  ['failedAt', 'Failed at'],
  ['repliedAt', 'Replied at'],
  ['optedOutAt', 'Opted out at'],
  ['pipelineCheckedAt', 'Pipeline checked at'],
] as const;

const STATUS_OPTION_IDS: Record<(typeof OUTREACH_STATUSES)[number], string> = {
  IMPORTED: 'ba75fd20-8c0c-4d24-8f35-176d5973b121',
  ELIGIBLE: 'ba75fd20-8c0c-4d24-8f35-176d5973b122',
  APPROVED: 'ba75fd20-8c0c-4d24-8f35-176d5973b123',
  QUEUED: 'ba75fd20-8c0c-4d24-8f35-176d5973b124',
  PROVIDER_ACCEPTED: 'ba75fd20-8c0c-4d24-8f35-176d5973b125',
  SENT: 'ba75fd20-8c0c-4d24-8f35-176d5973b126',
  DELIVERED: 'ba75fd20-8c0c-4d24-8f35-176d5973b127',
  BOUNCED: 'ba75fd20-8c0c-4d24-8f35-176d5973b128',
  FAILED: 'ba75fd20-8c0c-4d24-8f35-176d5973b129',
  REPLIED: 'ba75fd20-8c0c-4d24-8f35-176d5973b130',
  OPTED_OUT: 'ba75fd20-8c0c-4d24-8f35-176d5973b131',
};

export default defineObject({
  universalIdentifier: RESTAURANT_EMAIL_SEND_ID,
  nameSingular: 'restaurantEmailSend',
  namePlural: 'restaurantEmailSends',
  labelSingular: 'Restaurant email send',
  labelPlural: 'Restaurant email sends',
  description: 'Daily POS outreach lifecycle, unambiguous status transitions, and event timestamps.',
  icon: 'IconMail',
  labelIdentifierFieldMetadataUniversalIdentifier: RESTAURANT_EMAIL_SEND_FIELDS.name,
  fields: [
    ...textFields.map(([name, label]) => ({
      name,
      label,
      type: FieldType.TEXT as const,
      universalIdentifier: RESTAURANT_EMAIL_SEND_FIELDS[name],
    })),
    {
      name: 'sendStatus',
      label: 'Status',
      type: FieldType.SELECT,
      universalIdentifier: RESTAURANT_EMAIL_SEND_FIELDS.sendStatus,
      defaultValue: "'QUEUED'",
      options: OUTREACH_STATUSES.map((status) => {
        const meta = OUTREACH_STATUS_CATALOG[status];
        return {
          id: STATUS_OPTION_IDS[status],
          value: meta.value,
          label: meta.label,
          position: meta.position,
          color: meta.color,
        };
      }),
    },
    ...timestampFields.map(([name, label]) => ({
      name,
      label,
      type: FieldType.DATE_TIME as const,
      universalIdentifier: RESTAURANT_EMAIL_SEND_FIELDS[name],
      isNullable: true,
      defaultValue: null,
    })),
  ],
});

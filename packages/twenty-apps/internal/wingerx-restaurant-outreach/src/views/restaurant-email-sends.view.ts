import { defineView, ViewType } from 'twenty-sdk/define';

import { RESTAURANT_EMAIL_SEND_FIELDS, RESTAURANT_EMAIL_SEND_ID } from '../objects/restaurant-email-send.object';

export const RESTAURANT_EMAIL_SENDS_VIEW_ID = 'ba75fd20-8c0c-4d24-8f35-176d5973b140';
const fields = [
  ['name', 220],
  ['recipientEmail', 240],
  ['sendStatus', 190],
  ['dispatchDay', 155],
  ['queuedAt', 180],
  ['providerAcceptedAt', 195],
  ['sentAt', 180],
  ['deliveredAt', 180],
  ['providerMessageId', 260],
  ['pipelineCheckedAt', 180],
] as const;

export default defineView({
  universalIdentifier: RESTAURANT_EMAIL_SENDS_VIEW_ID,
  name: 'Outreach Queue',
  objectUniversalIdentifier: RESTAURANT_EMAIL_SEND_ID,
  type: ViewType.TABLE,
  icon: 'IconMail',
  position: 0,
  fields: fields.map(([field, size], position) => ({
    universalIdentifier: `ba75fd20-8c0c-4d24-8f35-176d5973b2${String(position + 1).padStart(2, "0")}`,
    fieldMetadataUniversalIdentifier: RESTAURANT_EMAIL_SEND_FIELDS[field],
    position,
    size,
    isVisible: true,
  })),
});

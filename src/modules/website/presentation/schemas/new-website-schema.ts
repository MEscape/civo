import { z } from 'zod';

import {
  BUNDESLAND_CODES,
  JURISDICTION_COUNTRIES,
  LEGAL_ENTITY_KINDS,
} from '@modules/legal/client';

import {
  TEMPLATE_KEYS,
  WEBSITE_VALIDATION_CODES as CODES,
} from '../../application/contracts/website-constraints';

import {
  websiteDescriptionSchema,
  websiteNameSchema,
  websiteSlugSchema,
} from './website-fields-schema';

export const newWebsiteLegalSchema = z.object({
  country: z.enum(JURISDICTION_COUNTRIES),
  bundesland: z.enum(BUNDESLAND_CODES),
  entityKind: z.enum(LEGAL_ENTITY_KINDS),
});

export const newWebsiteSchema = z.object({
  name: websiteNameSchema,
  slug: websiteSlugSchema,
  description: websiteDescriptionSchema.optional(),
  templateKey: z.enum(TEMPLATE_KEYS, { message: CODES.templateUnknown }),
  legal: newWebsiteLegalSchema,
});

export type NewWebsite = z.infer<typeof newWebsiteSchema>;

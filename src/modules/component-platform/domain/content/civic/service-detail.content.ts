import { list, optionalField, text } from '../../models/field-schema';
import { CONTENT_LIMITS as LIMITS } from '../content-limits';
import { defineContent } from '../define-content';
import { label } from '../shared-fields';

import { SERVICE_SHAPE } from './service.content';

/** A service with everything the searchable directory needs. The directory is searched whole. */
export const serviceDetailContent = defineContent({
  scale: 'dataset',
  shape: {
    ...SERVICE_SHAPE,
    category: label(),
    department: label(),
    processingNote: label(),
    keywords: optionalField(list(text({ min: 1, max: LIMITS.label }), LIMITS.keywords)),
  },
  rule: {
    categoryOf: (service) => service.category,
  },
}).withSample(() => [
  {
    id: 'sample-detail-1',
    title: 'Personalausweis beantragen',
    description: 'Neuer Ausweis oder Verlängerung.',
    href: '/leistungen/personalausweis',
    category: 'Bürgerservice',
    department: 'Bürgerbüro',
    processingNote: 'ca. 3 Wochen',
    keywords: ['Ausweis', 'Identität'],
  },
  {
    id: 'sample-detail-2',
    title: 'Baugenehmigung',
    description: 'Antrag auf Genehmigung eines Bauvorhabens.',
    href: '/leistungen/baugenehmigung',
    category: 'Bauen',
    department: 'Bauamt',
    keywords: ['Bauantrag', 'Neubau'],
  },
  {
    id: 'sample-detail-3',
    title: 'Hund anmelden',
    href: '/leistungen/hundesteuer',
    category: 'Steuern',
  },
]);

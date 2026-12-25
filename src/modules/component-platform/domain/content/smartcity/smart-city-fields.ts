import { withFallback } from '../../models/field-schema';
import { label } from '../shared-fields';

/**
 * The source's own taxonomy, as opaque text. An unusable value leaves the
 * record ungrouped instead of dropping it.
 */
export const smartCityCategory = () => withFallback(label(), undefined);

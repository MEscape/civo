import { unique } from '@lib/utils';

import { optionsByKey } from './options-by-key';

import type { CategoryOptionsDto } from '../dto/category-options-dto';

interface CategoryChoiceRequest {
  readonly kind: string;
  /** The datasets the node is bound to; empty while it shows sample data. */
  readonly datasetIds: readonly string[];
}

/**
 * The values a `category` control can offer: those of the bound datasets
 * (several datasets are merged), or of the sample data while the node is
 * unbound, which is also what the canvas renders then.
 */
export function categoryChoices(
  options: CategoryOptionsDto,
  request: CategoryChoiceRequest,
): readonly string[] {
  if (request.datasetIds.length === 0) {
    return optionsByKey(options.sampleByKind, request.kind);
  }
  return unique(request.datasetIds.flatMap((id) => optionsByKey(options.byDataset, id))).sort(
    (first, second) => first.localeCompare(second),
  );
}

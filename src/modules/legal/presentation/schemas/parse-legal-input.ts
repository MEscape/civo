import { createActionInputParser } from '@lib/actions';

import { LEGAL_ERROR_CODES } from '../../application/contracts/legal-constraints';

export const parseLegalInput = createActionInputParser(LEGAL_ERROR_CODES.invalidInput);

import type { LegalDocumentKind } from '../../application/contracts/legal-constraints';

export interface ComposedLegalSection {
  readonly id: string;
  readonly heading: string;
  readonly paragraphs: readonly string[];
}

export interface ComposedLegalDocument {
  readonly kind: LegalDocumentKind;
  readonly title: string;
  readonly summary: string;
  readonly scopeLabel: string;
  readonly sections: readonly ComposedLegalSection[];
}

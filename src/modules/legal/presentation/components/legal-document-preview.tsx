import { DataPanel } from '@components/shared/data-panel';

import type { Locale } from '@i18n';

import { getAppFormatters, getTranslations } from '@i18n/server';

import { LEGAL_DOCUMENT_KINDS } from '../../application/contracts/legal-constraints';
import { renderAllLegalDocuments } from '../documents/compose-localized-documents';
import { DOCUMENT_KIND_MESSAGE_KEYS } from '../messages/message-keys';

import type { LegalDocumentContext } from '../../application/contracts/legal-views';

interface LegalDocumentPreviewProps {
  readonly locale: Locale;
  readonly documentContext: LegalDocumentContext;
}

export async function LegalDocumentPreview({ locale, documentContext }: LegalDocumentPreviewProps) {
  const [t, format] = await Promise.all([
    getTranslations({ locale, namespace: 'legal' }),
    getAppFormatters(),
  ]);
  const documents = renderAllLegalDocuments(documentContext, t, format);

  return (
    <DataPanel title={t('documents.title')} description={t('documents.description')}>
      <div className="divide-y divide-border">
        {LEGAL_DOCUMENT_KINDS.map((kind) => {
          const doc = documents[kind];
          return (
            <details key={kind} className="group min-w-0">
              <summary className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3.5 text-sm font-medium text-copy transition-colors hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus sm:px-6">
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  <span className="font-heading font-semibold">
                    {t(DOCUMENT_KIND_MESSAGE_KEYS[kind])}
                  </span>
                  <span className="text-copy-muted"> — {doc.title}</span>
                </span>
              </summary>
              <div className="space-y-4 border-t border-border bg-canvas/50 px-4 py-4 text-sm text-copy sm:px-6">
                <div className="space-y-1">
                  <p className="text-xs font-medium text-copy-muted">
                    {t('documents.scopeLabel')}: {doc.scopeLabel}
                  </p>
                  <p className="text-copy [overflow-wrap:anywhere]">{doc.summary}</p>
                </div>
                <div className="space-y-4">
                  {doc.sections.map((section) => (
                    <section key={section.id} className="space-y-1.5 border-t border-border pt-3">
                      <h4 className="font-heading text-sm font-semibold text-copy">
                        {section.heading}
                      </h4>
                      {section.paragraphs.map((paragraph, index) => (
                        <p
                          key={`${section.id}:${String(index)}`}
                          className="leading-relaxed text-copy-muted [overflow-wrap:anywhere]"
                        >
                          {paragraph}
                        </p>
                      ))}
                    </section>
                  ))}
                </div>
              </div>
            </details>
          );
        })}
      </div>
    </DataPanel>
  );
}

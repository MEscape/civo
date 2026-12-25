import { Container } from '@components/layout/layout-primitives';

import { getTranslations } from '@i18n/server';

/**
 * Says that a block without a Limit of its own could not show everything.
 * Where an editor set the Limit, a shorter list is what they asked for and
 * nothing is said.
 */
export async function TruncationNotice() {
  const t = await getTranslations('componentPlatform');

  return (
    <Container className="mt-4">
      <p role="status" className="text-sm text-copy-muted">
        {t('states.truncated')}
      </p>
    </Container>
  );
}

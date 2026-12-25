import { Container, Section } from '@components/layout/layout-primitives';
import { buttonVariants } from '@components/ui/button';
import { ContentLink } from '@components/ui/content-link';

import { getTranslations } from '@i18n/server';

import { cn } from '@lib/utils';

import type {
  ComponentProps,
  RenderContext,
} from '../../../application/contracts/component-platform-constraints';

/** On the canvas the button shows before it has a target; a published page has no dead link. */
const CANVAS_HREF = '#';

export interface CallToActionComponentProps {
  readonly props: ComponentProps<'callToAction'>;
  readonly context: RenderContext;
}

/**
 * The page's one inverse band: a heading, a sentence, one button. The
 * band's focus ring and print fallback come from `Section tone="inverse"`.
 */
export async function CallToAction({ props, context }: CallToActionComponentProps) {
  const t = await getTranslations('componentPlatform');
  const heading = props.heading ?? t('callToAction.defaultHeading');
  const buttonLabel = props.buttonLabel ?? t('callToAction.defaultButtonLabel');
  const href = props.href ?? (context.mode === 'draft' ? CANVAS_HREF : undefined);

  return (
    <Section tone="inverse" className="@container">
      <Container>
        <div className="grid gap-8 @3xl:grid-cols-[minmax(0,1fr)_auto] @3xl:items-end @3xl:gap-12">
          <div className="min-w-0">
            <h2 className="font-heading text-3xl text-balance sm:text-4xl">{heading}</h2>
            {props.body !== undefined && (
              <p className="mt-4 max-w-[var(--civo-measure)] text-lg">{props.body}</p>
            )}
          </div>
          {href !== undefined && (
            <ContentLink
              href={href}
              className={cn(
                buttonVariants({ size: 'lg' }),
                // The theme's own on-primary colour as the fill: legible on any brand primary,
                // even when accent equals primary. A long label wraps; 44px for the main action.
                'h-auto min-h-11 justify-self-start bg-primary-foreground py-2 text-start text-base whitespace-normal text-inverse-action-copy hover:bg-primary-foreground hover:underline print:bg-transparent print:text-copy',
              )}
            >
              {buttonLabel}
            </ContentLink>
          )}
        </div>
      </Container>
    </Section>
  );
}

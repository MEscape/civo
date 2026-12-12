export const NEW_WEBSITE_STEPS = ['basics', 'template', 'review'] as const;
export type NewWebsiteStep = (typeof NEW_WEBSITE_STEPS)[number];

/** The step the address asks for; anything else starts at the beginning. */
export function parseNewWebsiteStep(raw: unknown): NewWebsiteStep {
  return NEW_WEBSITE_STEPS.find((step) => step === raw) ?? 'basics';
}

/**
 * Browser-safe public API: Client Components, Server Actions, and types only, nothing that
 * reaches server-only code. Client Components import from here instead
 * of the main `index.ts`, which reaches server-only infrastructure via
 * `composition.ts`.
 */

export type { WebsiteDto } from './presentation/dto/website-dto';
export {
  NEW_WEBSITE_STEPS,
  parseNewWebsiteStep,
} from './presentation/schemas/new-website-step-schema';
export type { NewWebsiteStep } from './presentation/schemas/new-website-step-schema';
export { websiteRoutes } from './presentation/routes';

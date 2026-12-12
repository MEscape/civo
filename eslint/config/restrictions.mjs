import { SOURCE_FILES } from './globs.mjs';
import {
  CLOCK_READS,
  ERROR_DETAILS,
  FORM_DATA,
  LOCALE_FORMATTING,
  BASE,
  EVERYWHERE,
  RANDOMNESS,
  TELEMETRY_DYNAMIC_IMPORTS,
} from './selectors.mjs';

/**
 * Locale-aware wrappers: application code never imports next-intl or the
 * locale-unaware Next.js navigation primitives directly. `src/i18n/**` IS
 * the wrapper layer and is exempt.
 */
const LOCALE_WRAPPERS = {
  paths: [
    {
      name: 'next-intl',
      message:
        "Import translation hooks from '@i18n/client' (components) or '@i18n/server' (server code), not 'next-intl'.",
    },
    {
      name: 'next-intl/server',
      message: "Import server translation helpers from '@i18n/server', not 'next-intl/server'.",
    },
    {
      name: 'next/link',
      message: "Use the locale-aware `Link` from '@i18n'; 'next/link' drops the locale prefix.",
    },
    {
      name: 'next/navigation',
      importNames: ['redirect', 'usePathname', 'useRouter'],
      message:
        "Use the locale-aware `redirect`, `usePathname` and `useRouter` from '@i18n'. (`notFound`, `useSearchParams`, … are fine from 'next/navigation'.)",
    },
  ],
  patterns: [
    {
      group: ['next-intl/*', '!next-intl/server'],
      message:
        "Locale plumbing ('next-intl/navigation', 'next-intl/routing') belongs in src/i18n only.",
    },
  ],
};

/** One spelling per module alias keeps imports greppable (and the boundary rules simple). */
const MODULE_ALIAS = {
  patterns: [
    {
      group: ['@/modules', '@/modules/**'],
      message: "Import modules through the '@modules/<name>' alias, not '@/modules/…'.",
    },
  ],
};

const MODULE_PACKAGES = {
  paths: [
    {
      name: 'neverthrow',
      message:
        "Use '@lib/result' (the project's wrapper: AppResult, AppResultAsync, fromThrowable*) instead of importing neverthrow.",
    },
  ],
};

/** Components format through the request locale (docs/rules/i18n.md), never by handing a locale to @lib/utils. */
const LOCALE_FORMATTERS = [
  'formatDate',
  'formatDateTime',
  'formatRelativeTime',
  'formatNumber',
  'formatPercent',
  'formatMoney',
  'formatBytes',
];
const FORMATTERS = {
  paths: ['@lib/utils', '@lib/utils/date', '@lib/utils/number'].map((name) => ({
    name,
    importNames: LOCALE_FORMATTERS,
    message:
      "Format through getAppFormatters ('@i18n/server') or useAppFormatters ('@i18n/client'): they bind the request locale and time zone.",
  })),
};

/**
 * Zod validates what crosses the presentation boundary (docs/rules/validation.md). Below it, data of unknown
 * shape (stored JSON, driver rows, a library's error body) is checked with the guards in `@lib/utils`, and the
 * domain keeps its own invariants.
 */
const NO_ZOD = {
  paths: [
    {
      name: 'zod',
      message:
        "Zod belongs to the presentation layer. Check untrusted data below it with the guards from '@lib/utils' (arrayOf, objectOf, …).",
    },
  ],
  patterns: [{ group: ['zod/*'], message: 'Zod belongs to the presentation layer.' }],
};

/** Third-party error/analytics SDKs are gated exclusively behind @lib/logger and @lib/privacy (docs/rules/observability.md). */
const TELEMETRY_SDKS = {
  paths: [
    {
      name: 'posthog-js',
      message:
        'Analytics SDKs stay behind @lib/privacy consent and route-sensitivity gates; do not import directly.',
    },
    {
      name: 'posthog-node',
      message:
        'Analytics SDKs stay behind @lib/privacy consent and route-sensitivity gates; do not import directly.',
    },
    {
      name: 'plausible-tracker',
      message:
        'Analytics SDKs stay behind @lib/privacy consent and route-sensitivity gates; do not import directly.',
    },
    {
      name: '@cloudflare/web-analytics',
      message:
        'Analytics SDKs stay behind @lib/privacy consent and route-sensitivity gates; do not import directly.',
    },
    {
      name: 'mixpanel',
      message:
        'Analytics SDKs stay behind @lib/privacy consent and route-sensitivity gates; do not import directly.',
    },
    {
      name: 'mixpanel-browser',
      message:
        'Analytics SDKs stay behind @lib/privacy consent and route-sensitivity gates; do not import directly.',
    },
  ],
  patterns: [
    {
      group: [
        '@sentry/*',
        'posthog-js/*',
        'posthog-node/*',
        '@vercel/analytics',
        '@vercel/analytics/*',
        '@vercel/speed-insights',
        '@vercel/speed-insights/*',
      ],
      message:
        'Telemetry SDKs must be gated via @lib/config flags and @lib/privacy scrubbing/consent; import through @lib/logger or @lib/privacy.',
    },
  ],
};

const merge = (...configs) => ({
  paths: configs.flatMap((c) => c.paths ?? []),
  patterns: configs.flatMap((c) => c.patterns ?? []),
});

/**
 * Package/global/syntax restrictions that no architecture rule owns.
 * Layer and module boundaries are NOT here: `architecture/layer-imports` is
 * the single mechanism for those (see docs/rules/boundaries.md).
 */
export const restrictions = [
  {
    files: SOURCE_FILES,
    // src/proxy.ts is the framework's request entry point: it must build the next-intl middleware itself.
    ignores: ['src/i18n/**', 'src/proxy.ts'],
    rules: {
      'no-restricted-imports': ['error', merge(LOCALE_WRAPPERS, MODULE_ALIAS, TELEMETRY_SDKS)],
    },
  },
  // src/i18n and src/proxy.ts are exempt from locale-wrapper rules, never from telemetry gating.
  {
    files: ['src/i18n/**/*.{ts,tsx}', 'src/proxy.ts'],
    rules: {
      'no-restricted-imports': ['error', TELEMETRY_SDKS],
    },
  },
  {
    files: ['src/modules/**/*.{ts,tsx}'],
    ignores: ['src/i18n/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        merge(LOCALE_WRAPPERS, MODULE_ALIAS, MODULE_PACKAGES, TELEMETRY_SDKS),
      ],
    },
  },

  // --- process.env only in the two config entry points ----------------------------
  {
    files: SOURCE_FILES,
    ignores: ['src/lib/config/public-env.ts', 'src/lib/config/server.ts'],
    rules: { 'no-restricted-syntax': ['error', ...EVERYWHERE, ...TELEMETRY_DYNAMIC_IMPORTS] },
  },
  // The helpers themselves are where they are defined.
  {
    files: ['src/lib/utils/**/*.{ts,tsx}', 'src/lib/pagination/page-request.ts'],
    rules: { 'no-restricted-syntax': ['error', ...BASE, ...TELEMETRY_DYNAMIC_IMPORTS] },
  },
  // --- domain: no clock reads, no randomness, no process ---------------------
  // Parsing a date (`new Date(iso)`) is deterministic and allowed; READING the clock is not.
  {
    files: ['src/modules/*/domain/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-globals': [
        'error',
        {
          name: 'process',
          message:
            'Domain code must not read process.env; import from @lib/config instead (AI_RULES.md §11).',
        },
      ],
      'no-restricted-syntax': [
        'error',
        ...EVERYWHERE,
        ...CLOCK_READS,
        ...RANDOMNESS,
        ...TELEMETRY_DYNAMIC_IMPORTS,
      ],
    },
  },
  // --- application: same determinism rules, no HTTP objects, no raw FormData ---
  {
    files: ['src/modules/*/application/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-globals': [
        'error',
        {
          name: 'Response',
          message:
            'HTTP responses are a presentation concern; return an AppResult (AI_RULES.md §6).',
        },
        {
          name: 'Request',
          message:
            'HTTP requests are a presentation concern; take validated input (AI_RULES.md §6).',
        },
        {
          name: 'process',
          message:
            'Application code must not read process.env; import from @lib/config instead (AI_RULES.md §11).',
        },
      ],
      'no-restricted-syntax': [
        'error',
        ...EVERYWHERE,
        FORM_DATA,
        ...CLOCK_READS,
        ...RANDOMNESS,
        ...TELEMETRY_DYNAMIC_IMPORTS,
      ],
    },
  },
  // --- presentation & pages: approved UI primitives --------------------------
  {
    files: ['src/modules/*/presentation/**/*.tsx', 'src/app/**/*.tsx'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...EVERYWHERE,
        ...LOCALE_FORMATTING,
        ...TELEMETRY_DYNAMIC_IMPORTS,
      ],
    },
  },
  // Hooks and helpers of a module's presentation layer format through the request locale too.
  {
    files: ['src/modules/*/presentation/**/*.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...EVERYWHERE,
        ...LOCALE_FORMATTING,
        ...TELEMETRY_DYNAMIC_IMPORTS,
      ],
    },
  },
  // --- error boundaries never show the failure itself ------------------------
  {
    files: [
      'src/app/**/error.tsx',
      'src/app/**/global-error.tsx',
      'src/components/shared/route-error-panel.tsx',
    ],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...EVERYWHERE,
        ...LOCALE_FORMATTING,
        ERROR_DETAILS,
        ...TELEMETRY_DYNAMIC_IMPORTS,
      ],
    },
  },
  // --- UI formats through the request locale ---------------------------------
  {
    files: ['src/modules/*/presentation/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        merge(LOCALE_WRAPPERS, MODULE_ALIAS, MODULE_PACKAGES, FORMATTERS, TELEMETRY_SDKS),
      ],
    },
  },
  {
    files: ['src/modules/*/{domain,application,infrastructure}/**/*.{ts,tsx}'],
    ignores: ['src/i18n/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        merge(LOCALE_WRAPPERS, MODULE_ALIAS, MODULE_PACKAGES, NO_ZOD, TELEMETRY_SDKS),
      ],
    },
  },
  {
    files: ['src/app/**/*.{ts,tsx}', 'src/components/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        merge(LOCALE_WRAPPERS, MODULE_ALIAS, FORMATTERS, TELEMETRY_SDKS),
      ],
    },
  },
  {
    files: ['src/lib/privacy/**/*.{ts,tsx}', 'src/lib/logger/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', merge(LOCALE_WRAPPERS, MODULE_ALIAS)],
      'no-restricted-syntax': ['error', ...EVERYWHERE],
    },
  },
];

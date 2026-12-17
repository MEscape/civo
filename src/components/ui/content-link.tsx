import type { AnchorHTMLAttributes } from 'react';

const SAFE_PROTOCOLS = new Set(['http:', 'https:', 'mailto:', 'tel:']);
const SAFE_RELATIVE_PREFIXES = ['/', './', '../', '#', '?'] as const;
const UNSAFE_PROTOCOL_RELATIVE_PREFIXES = ['//', '/\\', '\\'] as const;
const SCHEME_PREFIX_RE = /^([a-zA-Z][a-zA-Z0-9+.-]*:)/;
const ASCII_SPACE_CODE = 0x20;
const ASCII_DEL_CODE = 0x7f;

function hasControlChar(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code < ASCII_SPACE_CODE || code === ASCII_DEL_CODE) {
      return true;
    }
  }
  return false;
}

/**
 * Validates content-authored URLs against an explicit protocol allowlist (`http:`, `https:`,
 * `mailto:`, `tel:`) and safe relative references. Rejects `javascript:`, `vbscript:`, `data:`,
 * control-character obfuscation, and protocol-relative (`//`, `/\`, `\\`) targets.
 */
export function sanitizeContentHref(href: string): string | undefined {
  const trimmed = href.trim();
  if (trimmed === '' || hasControlChar(trimmed)) {
    return undefined;
  }
  if (UNSAFE_PROTOCOL_RELATIVE_PREFIXES.some((prefix) => trimmed.startsWith(prefix))) {
    return undefined;
  }
  if (SAFE_RELATIVE_PREFIXES.some((prefix) => trimmed.startsWith(prefix))) {
    return trimmed;
  }

  // Inspect only the portion before the first path/query/fragment delimiter for a scheme.
  const beforeDelimiter = trimmed.split(/[/?#]/, 1)[0] ?? trimmed;
  if (!beforeDelimiter.includes(':')) {
    return trimmed;
  }

  const match = SCHEME_PREFIX_RE.exec(beforeDelimiter.replace(/\s+/g, '').toLowerCase());
  return match !== null && SAFE_PROTOCOLS.has(match[1] ?? '') ? trimmed : undefined;
}

export interface ContentLinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  readonly href: string;
}

/**
 * A link whose target comes from content rather than from the app: a municipality's URL, a
 * `mailto:` or `tel:` address, or a path of the published site an editor typed. Deliberately not
 * locale-prefixed or client-routed; protocol-checked so untrusted schemes degrade to an inert
 * placeholder `<a>`.
 */
export function ContentLink({ href, children, ...props }: ContentLinkProps) {
  const safeHref = sanitizeContentHref(href);
  return (
    <a href={safeHref} {...props}>
      {children}
    </a>
  );
}

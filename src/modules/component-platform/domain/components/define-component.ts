import { definedKeys, isBlank, isPlainObject, pick, unique } from '@lib/utils';

import type { ContentKind } from '../content/content-definitions';
import type {
  ComponentCategory,
  ComponentDefinition,
  ContractDependency,
  PropFieldDefinition,
} from '../models/component-definition';
import type { ComponentLegalRequirementId } from '../models/component-legal';
import type { PropField } from '../models/prop-field';

const INITIAL_VERSION = 1;
const INITIAL_CONTRACT_VERSION = 1;

/** The props of one component, keyed by prop name. Key order is the order the panel shows. */
export type PropSet = Readonly<Record<string, PropField<unknown>>>;

/** The parsed props a component's render function receives. */
export type PropsOf<P extends PropSet> = {
  readonly [K in keyof P]: P[K] extends PropField<infer T> ? T : never;
};

export interface ComponentSpec<TType extends string, P extends PropSet> {
  readonly type: TType;
  readonly version?: number;
  readonly category: ComponentCategory;
  readonly props: P;
  readonly municipallyEditable?: boolean;
  /** At most one on a page: a page holds the one place a visitor books, a link can lead to. */
  readonly isSingleton?: boolean;
  readonly canHaveChildren?: boolean;
  readonly acceptsChildTypes?: readonly string[];
  /**
   * The canonical kind the component renders. Declaring it once also pins
   * the contract dependency a release checks, so the two cannot disagree.
   */
  readonly dataBinding?: {
    readonly kind: ContentKind;
    readonly minVersion?: number;
  };
  /** Static legal capability identifiers introduced whenever this component appears on a page. */
  readonly legalRequirements?: readonly ComponentLegalRequirementId[];
  /** Prop-aware legal capability resolver (e.g. external HTTP URLs on links or media). */
  readonly resolveLegalRequirements?: (props: PropsOf<P>) => readonly ComponentLegalRequirementId[];
}

/**
 * Default props are stored and merged as JSON, which has no `undefined`: an
 * optional prop that starts unset is simply absent from the defaults.
 * (`parseProps` keeps it, so a render function still sees `undefined`.)
 */
function withoutUndefined(props: Record<string, unknown>): Record<string, unknown> {
  return pick(props, definedKeys(props));
}

function toFieldDefinition(key: string, field: PropField<unknown>): PropFieldDefinition {
  return {
    key,
    control: field.control,
    group: field.group,
    options: field.options,
    bounds: field.bounds,
    hasPlaceholder: field.hasPlaceholder,
    itemFields: field.itemFields,
    datasetKind: field.datasetKind,
    defaultValue: field.fallback,
  };
}

/**
 * Parses stored props leniently: each prop is checked on its own and an
 * invalid or missing one takes its fallback, so valid siblings keep the
 * editor's values.
 */
function restoreProps(props: PropSet, raw: unknown): Record<string, unknown> {
  const source = isPlainObject(raw) ? raw : {};
  const restored: Record<string, unknown> = {};
  for (const [key, field] of Object.entries(props)) {
    const outcome = field.schema.parse(source[key]);
    restored[key] = outcome.ok ? outcome.value : field.fallback;
  }
  return restored;
}

/** Includes every dataset kind in release compatibility, including multi-source components. */
function contractDependencies(
  spec: Pick<ComponentSpec<string, PropSet>, 'dataBinding' | 'props'>,
): readonly ContractDependency[] {
  const contracts = new Map<ContentKind, number>();
  if (spec.dataBinding !== undefined) {
    contracts.set(spec.dataBinding.kind, spec.dataBinding.minVersion ?? INITIAL_CONTRACT_VERSION);
  }
  for (const field of Object.values(spec.props)) {
    if (field.datasetKind !== null && !contracts.has(field.datasetKind)) {
      contracts.set(field.datasetKind, INITIAL_CONTRACT_VERSION);
    }
  }
  return Array.from(contracts, ([contract, minVersion]) => ({ contract, minVersion }));
}

function hasBoundDatasetValue(value: unknown): boolean {
  if (typeof value === 'string') {
    return !isBlank(value);
  }
  return Array.isArray(value) && value.some((item) => typeof item === 'string' && !isBlank(item));
}

function createLegalResolver<P extends PropSet>(
  staticRequirements: readonly ComponentLegalRequirementId[],
  datasetPropKeys: readonly string[],
  customResolver: ComponentSpec<string, P>['resolveLegalRequirements'],
): (props: PropsOf<P>) => readonly ComponentLegalRequirementId[] {
  return (props) => {
    const collected: ComponentLegalRequirementId[] = [...staticRequirements];
    if (datasetPropKeys.some((key) => hasBoundDatasetValue(props[key]))) {
      collected.push('open_data_attribution');
    }
    if (customResolver !== undefined) {
      collected.push(...customResolver(props));
    }
    return unique(collected);
  };
}

/**
 * Builds a component definition from its prop fields. Each prop is written
 * once: its type, its validation, its default and its editor control all
 * come from the same declaration.
 */
export function defineComponent<const TType extends string, P extends PropSet>(
  spec: ComponentSpec<TType, P>,
): ComponentDefinition<PropsOf<P>> & { readonly type: TType } {
  const entries = Object.entries(spec.props);
  const canHaveChildren = spec.canHaveChildren ?? false;
  const binding = spec.dataBinding;
  const contracts = contractDependencies(spec);
  const datasetPropKeys =
    contracts.length > 0
      ? entries
          .filter(([, field]) => field.control === 'dataset' || field.control === 'datasets')
          .map(([key]) => key)
      : [];
  const staticLegalRequirements: readonly ComponentLegalRequirementId[] =
    spec.legalRequirements === undefined ? [] : unique(spec.legalRequirements);

  return {
    type: spec.type,
    version: spec.version ?? INITIAL_VERSION,
    category: spec.category,
    canHaveChildren,
    acceptsChildTypes: canHaveChildren ? (spec.acceptsChildTypes ?? null) : [],
    fields: entries.map(([key, field]) => toFieldDefinition(key, field)),
    municipalFields: entries.filter(([, field]) => field.municipal).map(([key]) => key),
    municipallyEditable: spec.municipallyEditable ?? false,
    isSingleton: spec.isSingleton ?? false,
    dataBinding: binding === undefined ? null : { canonicalKind: binding.kind },
    dependsOnContracts: contracts,
    legalRequirements: staticLegalRequirements,
    defaultProps: withoutUndefined(restoreProps(spec.props, {})),
    // `restoreProps` yields exactly the keys of `P`; TypeScript cannot follow a mapped type through a loop.
    parseProps: (raw) => restoreProps(spec.props, raw) as PropsOf<P>,
    resolveLegalRequirements: createLegalResolver(
      staticLegalRequirements,
      datasetPropKeys,
      spec.resolveLegalRequirements,
    ),
  };
}

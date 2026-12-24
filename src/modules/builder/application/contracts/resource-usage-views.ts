interface ComponentUseView {
  readonly nodeId: string;
  readonly type: string;
}

/** One saved page that uses a dataset, map or file, with the components on it that do. */
export interface PageUseView {
  readonly pageId: string;
  readonly title: string;
  /** Each opened in the editor by its node id. */
  readonly components: readonly ComponentUseView[];
}

/** The pages using each resource, by resource id; one that no page uses is absent. */
export type PageUsesByResource = Readonly<Record<string, readonly PageUseView[]>>;

/** A component on a saved page with nothing chosen yet: where a new resource could go next. */
interface AwaitingComponentView extends ComponentUseView {
  readonly pageId: string;
  readonly title: string;
}

/** A component still showing sample data: its dataset field has nothing chosen. */
interface ComponentAwaitingDataView extends AwaitingComponentView {
  /** The content kind its dataset field asks for. */
  readonly kind: string;
}

interface UsageView {
  /**
   * True when the answer does not cover every page: the website has more than one read covers, or
   * a saved page cannot be read. Nothing may then be called unused.
   */
  readonly isTruncated: boolean;
}

export interface DatasetUsageView extends UsageView {
  readonly byDataset: PageUsesByResource;
  /** In page order. */
  readonly awaiting: readonly ComponentAwaitingDataView[];
}

export interface MapUsageView extends UsageView {
  readonly byMap: PageUsesByResource;
  /** In page order. */
  readonly awaiting: readonly AwaitingComponentView[];
}

export interface MediaUsageView extends UsageView {
  readonly byAsset: PageUsesByResource;
}

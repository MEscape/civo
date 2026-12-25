import { isExternalHttpUrl } from '../../models/component-legal';
import { text, url } from '../../models/field-schema';
import { prop } from '../../models/prop-field';
import { defineComponent } from '../define-component';
import { PROP_LIMITS } from '../prop-limits';

const MAX_LINKS = 30;

export const quickLinksDefinition = defineComponent({
  type: 'quickLinks',
  version: 2,
  category: 'civic',
  municipallyEditable: true,
  resolveLegalRequirements: (props) =>
    props.links.some((link) => isExternalHttpUrl(link.href)) ? ['external_links_notice'] : [],
  props: {
    placement: prop.select(['content', 'header', 'footer'], 'content', {
      group: 'appearance',
      municipal: true,
    }),
    heading: prop.text(PROP_LIMITS.heading, {
      group: 'content',
      municipal: true,
    }),
    links: prop.items(
      {
        label: text({ min: 1, max: PROP_LIMITS.label, trim: true }),
        href: url({ max: PROP_LIMITS.url, allowRelative: true }),
      },
      MAX_LINKS,
      { group: 'content', municipal: true },
    ),
  },
});

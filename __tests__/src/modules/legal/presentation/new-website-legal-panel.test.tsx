import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import {
  NewWebsiteLegalPanel,
  type NewWebsiteLegalSelection,
} from '@modules/legal/presentation/components/new-website-legal-panel';

vi.mock('@i18n/client', () => ({
  useTranslations: () => (key: string) => key,
}));

vi.mock('@components/shared/select-field', () => ({
  SelectField: ({
    id,
    label,
    value,
    options,
    onValueChange,
  }: {
    id: string;
    label: string;
    value: string;
    options: ReadonlyArray<{ value: string; label: string }>;
    onValueChange: (next: string) => void;
  }) => (
    <label htmlFor={id}>
      {label}
      <select
        id={id}
        value={value}
        onChange={(event) => {
          onValueChange(event.target.value);
        }}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </label>
  ),
}));

describe('NewWebsiteLegalPanel', () => {
  it('renders jurisdiction controls and dispatches country, bundesland, and entityKind updates', () => {
    const onChange = vi.fn();
    const initial: NewWebsiteLegalSelection = {
      country: 'DE',
      bundesland: 'DE-BY',
      entityKind: 'public_body',
    };

    render(<NewWebsiteLegalPanel value={initial} onChange={onChange} />);

    fireEvent.change(screen.getByLabelText('form.fields.country'), { target: { value: 'DE' } });
    expect(onChange).toHaveBeenCalledWith({
      ...initial,
      country: 'DE',
    });

    fireEvent.change(screen.getByLabelText('form.fields.bundesland'), {
      target: { value: 'DE-NW' },
    });
    expect(onChange).toHaveBeenCalledWith({
      ...initial,
      bundesland: 'DE-NW',
    });

    fireEvent.change(screen.getByLabelText('form.fields.entityKind'), {
      target: { value: 'private_organization' },
    });
    expect(onChange).toHaveBeenCalledWith({
      ...initial,
      entityKind: 'private_organization',
    });
  });

  it('renders a read-only jurisdiction summary region in summary mode', () => {
    const initial: NewWebsiteLegalSelection = {
      country: 'DE',
      bundesland: 'DE-BY',
      entityKind: 'public_body',
    };

    render(<NewWebsiteLegalPanel value={initial} mode="summary" />);

    expect(screen.queryByLabelText('form.fields.country')).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'form.sections.jurisdiction' })).toBeInTheDocument();
    expect(screen.getByText('options.countries.DE')).toBeInTheDocument();
    expect(screen.getByText('options.bundeslaender.DE-BY (DE-BY)')).toBeInTheDocument();
    expect(screen.getByText('options.entityKinds.public_body')).toBeInTheDocument();
  });
});

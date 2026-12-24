'use client';

import { Trash2 } from '@components/icons/icons';
import { ResponsiveTable } from '@components/shared/responsive-table';
import { Button } from '@components/ui/button';

import { useTranslations } from '@i18n/client';

import { errorsUnder } from '../../forms/field-errors';
import { useZonedFormat } from '../../hooks/use-zoned-format';
import { periodText } from '../../translation/phrases';

import type { CoverageInputDto } from '../../dto/team-dto';

export interface CoverageTableProps {
  readonly value: readonly CoverageInputDto[];
  readonly nameOf: (locationId: string) => string;
  /** The messages by path inside the list (`0.from`), already translated. */
  readonly errors: Readonly<Record<string, string>>;
  readonly disabled: boolean;
  readonly onEdit: (index: number) => void;
  readonly onRemove: (index: number) => void;
}

/** The days an employee works elsewhere, one row a spell, with what a refused save said about it. */
export function CoverageTable({
  value,
  nameOf,
  errors,
  disabled,
  onEdit,
  onRemove,
}: CoverageTableProps) {
  const t = useTranslations('booking');
  const zoned = useZonedFormat();
  const periodOf = ({ from, to }: CoverageInputDto) => periodText(t, zoned, { from, to });

  return (
    <div className="overflow-hidden rounded-token border border-border bg-surface">
      <ResponsiveTable
        label={t('team.coverage.title')}
        rows={value}
        rowKey={(spell) => `${spell.locationId}-${spell.from}-${spell.to}`}
        density="standard"
        state={{
          kind: 'ready',
          empty: (
            <p className="p-6 text-center text-sm text-copy-muted">{t('team.coverage.none')}</p>
          ),
        }}
        columns={[
          {
            id: 'location',
            label: t('team.coverage.columns.location'),
            isTitle: true,
            width: '@3xl:w-1/3',
            cell: (spell) => (
              <span className="font-medium text-copy">{nameOf(spell.locationId)}</span>
            ),
          },
          {
            id: 'period',
            label: t('team.coverage.columns.period'),
            cell: (spell) => {
              const [message] = Object.values(errorsUnder(errors, value.indexOf(spell)));
              return (
                <>
                  {periodOf(spell)}
                  {message !== undefined && (
                    <span role="alert" className="block text-xs text-danger">
                      {message}
                    </span>
                  )}
                </>
              );
            },
          },
          {
            id: 'actions',
            label: t('exceptions.columns.actions'),
            isAction: true,
            cell: (spell) => {
              const index = value.indexOf(spell);
              return (
                <div className="flex justify-end gap-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={disabled}
                    aria-label={t('team.coverage.editNamed', {
                      location: nameOf(spell.locationId),
                    })}
                    onClick={() => {
                      onEdit(index);
                    }}
                  >
                    {t('team.coverage.edit')}
                  </Button>
                  <Button
                    type="button"
                    variant="destructive-ghost"
                    size="icon-sm"
                    disabled={disabled}
                    aria-label={t('team.coverage.removeNamed', {
                      location: nameOf(spell.locationId),
                    })}
                    onClick={() => {
                      onRemove(index);
                    }}
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>
              );
            },
          },
        ]}
      />
    </div>
  );
}

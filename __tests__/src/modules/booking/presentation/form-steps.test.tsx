import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useFormSteps } from '@modules/booking/presentation/hooks/use-form-steps';

const mocks = vi.hoisted(() => ({ push: vi.fn(), trigger: vi.fn() }));
vi.mock('@i18n', () => ({ useRouter: () => ({ push: mocks.push }) }));

type Step = 'basics' | 'hours';

function steps(step: Step | 'review', isWizard = true) {
  return renderHook(() =>
    useFormSteps<Step, { name: string; week: string }>({
      steps: ['basics', 'hours', 'review'],
      step,
      isWizard,
      fieldsOf: { basics: ['name'], hours: ['week'] },
      stepOf: (path) => (path.startsWith('week') ? 'hours' : 'basics'),
      hrefOf: (key) => `/form?step=${key}`,
      trigger: mocks.trigger,
    }),
  ).result;
}

beforeEach(() => {
  mocks.push.mockReset();
  mocks.trigger.mockReset();
});

describe('moving through the steps of a form', () => {
  it('goes on only once the fields of the step are right', async () => {
    mocks.trigger.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const wizard = steps('basics');

    await act(() => wizard.current.goNext());
    expect(mocks.push).not.toHaveBeenCalled();
    await act(() => wizard.current.goNext());

    expect(mocks.trigger).toHaveBeenLastCalledWith(['name'], { shouldFocus: true });
    expect(mocks.push).toHaveBeenCalledWith('/form?step=hours');
  });

  it('takes a wizard to the first step that holds a refused field, and back to the review from there', () => {
    steps('review').current.showFirstStepWith(['week.0', 'name']);

    expect(mocks.push).toHaveBeenCalledExactlyOnceWith('/form?step=basics&back=review');
  });

  it('stays when the refused field is on screen, or none was named', () => {
    const wizard = steps('hours');
    wizard.current.showFirstStepWith(['week.0']);
    wizard.current.showFirstStepWith([]);

    expect(mocks.push).not.toHaveBeenCalled();
  });

  it('never leaves a part that is edited on its own for the wizard', () => {
    steps('basics', false).current.showFirstStepWith(['week.0']);

    expect(mocks.push).not.toHaveBeenCalled();
  });
});

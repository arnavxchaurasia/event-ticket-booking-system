import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DateTimePicker } from './DateTimePicker.tsx';

describe('DateTimePicker (WO-UI)', () => {
  it('opens calendar popover, picks a date and time, and closes on Escape', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(
      <div>
        <label htmlFor="dt-test">Starts At (local)</label>
        <DateTimePicker
          id="dt-test"
          value="2030-05-10T19:00"
          onChange={onChange}
        />
      </div>,
    );

    const openBtn = screen.getByRole('button', { name: /open calendar picker/i });
    expect(openBtn).toHaveAttribute('aria-expanded', 'false');

    await user.click(openBtn);
    expect(openBtn).toHaveAttribute('aria-expanded', 'true');
    const dialog = screen.getByRole('dialog', { name: /choose date and time/i });
    expect(dialog).toBeInTheDocument();

    // Pick day 15 in May 2030
    await user.click(screen.getByRole('button', { name: '15' }));
    expect(onChange).toHaveBeenCalledWith('2030-05-15T19:00');

    // Close on Escape
    await user.keyboard('{Escape}');
    expect(
      screen.queryByRole('dialog', { name: /choose date and time/i }),
    ).not.toBeInTheDocument();
  });

  it('supports direct text entry via associated label', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(
      <div>
        <label htmlFor="dt-type">Starts At (local)</label>
        <DateTimePicker id="dt-type" value="" onChange={onChange} />
      </div>,
    );

    const input = screen.getByLabelText(/starts at/i);
    await user.type(input, '2030-05-01T20:00');
    expect(onChange).toHaveBeenCalled();
  });
});

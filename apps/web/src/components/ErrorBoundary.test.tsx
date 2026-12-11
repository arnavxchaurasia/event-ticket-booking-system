import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ErrorBoundary } from './ErrorBoundary.tsx';

function Bomb({ shouldThrow }: { shouldThrow: boolean }) {
  if (shouldThrow) {
    throw new Error('Unexpected render explosion');
  }
  return <p>All systems normal</p>;
}

describe('ErrorBoundary (WO-090)', () => {
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
  });

  it('renders normally-rendering children untouched', () => {
    render(
      <ErrorBoundary>
        <Bomb shouldThrow={false} />
      </ErrorBoundary>,
    );
    expect(screen.getByText('All systems normal')).toBeInTheDocument();
  });

  it('catches a render error, logs it, and shows branded fallback', () => {
    render(
      <ErrorBoundary>
        <Bomb shouldThrow={true} />
      </ErrorBoundary>,
    );

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText(/this show hit a snag/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument();
    expect(consoleErrorSpy).toHaveBeenCalled();
  });

  it('recovers when the reset button is clicked', async () => {
    const user = userEvent.setup();
    let shouldThrow = true;

    function ToggleBomb() {
      if (shouldThrow) throw new Error('Boom');
      return <p>Back on stage</p>;
    }

    render(
      <ErrorBoundary>
        <ToggleBomb />
      </ErrorBoundary>,
    );

    expect(screen.getByText(/this show hit a snag/i)).toBeInTheDocument();
    shouldThrow = false;
    await user.click(screen.getByRole('button', { name: /try again/i }));
    expect(screen.getByText('Back on stage')).toBeInTheDocument();
  });
});

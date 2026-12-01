import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Rolling, Stat } from '../Display';
import { ToastProvider, useToast } from '../Toast';
import { useFeedback, useFeedbackPrefs } from './context';
import { FeedbackProvider } from './FeedbackProvider';
import { readPrefs } from './prefs';
import { playHaptic } from './haptic';
import { playSound } from './sound';
import { DEFAULT_PREFS } from './types';

function stubMotion(reduce: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({
      matches: reduce,
      addEventListener: () => {},
      removeEventListener: () => {},
    })),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('Rolling', () => {
  it('is plain text without matchMedia (jsdom, tests)', () => {
    render(<Stat label="Income" value="₹11,400" />);
    expect(screen.getByText('₹11,400')).toBeInTheDocument();
  });

  it('is plain text under reduced motion', () => {
    stubMotion(true);
    const { container } = render(<Rolling value="₹3,200" />);
    expect(container.textContent).toBe('₹3,200');
  });

  it('rolls digit columns and keeps the value for screen readers', () => {
    stubMotion(false);
    const { container, rerender } = render(<Rolling value="₹1,450" />);
    expect(screen.getByText('₹1,450')).toHaveClass('sr-only');
    const columns = () =>
      Array.from(container.querySelectorAll<HTMLElement>('[aria-hidden] .block[style]'));
    expect(columns().map((c) => c.style.transform)).toEqual([
      'translateY(-1em)',
      'translateY(-4em)',
      'translateY(-5em)',
      'translateY(-0em)',
    ]);
    const ones = columns().at(-1);
    rerender(<Rolling value="₹1,457" />);
    // Same element, new position: the CSS transition rolls it.
    expect(columns().at(-1)).toBe(ones);
    expect(ones!.style.transform).toBe('translateY(-7em)');
  });
});

describe('prefs', () => {
  it('defaults when nothing, garbage or a blocked store', () => {
    expect(readPrefs('u1')).toEqual(DEFAULT_PREFS);
    localStorage.setItem('atp.prefs.u1', '{not json');
    expect(readPrefs('u1')).toEqual(DEFAULT_PREFS);
    localStorage.setItem('atp.prefs.u1', JSON.stringify({ sounds: false, haptics: 'yes' }));
    expect(readPrefs('u1')).toEqual({ ...DEFAULT_PREFS, sounds: false });
    const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(readPrefs('u1')).toEqual(DEFAULT_PREFS);
    get.mockRestore();
  });

  it('keeps each person their own prefs on one phone', async () => {
    function Probe() {
      const { prefs, setPrefs } = useFeedbackPrefs();
      return (
        <button type="button" onClick={() => setPrefs({ sounds: !prefs.sounds })}>
          sounds {String(prefs.sounds)}
        </button>
      );
    }
    const { rerender } = render(
      <FeedbackProvider userKey="a">
        <Probe />
      </FeedbackProvider>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'sounds true' }));
    expect(screen.getByRole('button', { name: 'sounds false' })).toBeInTheDocument();
    rerender(
      <FeedbackProvider userKey="b">
        <Probe />
      </FeedbackProvider>,
    );
    expect(screen.getByRole('button', { name: 'sounds true' })).toBeInTheDocument();
    expect(readPrefs('a').sounds).toBe(false);
  });
});

describe('feedback', () => {
  beforeEach(() => vi.stubGlobal('navigator', { ...navigator, vibrate: vi.fn(() => true) }));

  it('vibrates when haptics are on, stays quiet when off', async () => {
    function Probe() {
      const feedback = useFeedback();
      return (
        <button type="button" onClick={() => feedback('save')}>
          save
        </button>
      );
    }
    render(
      <FeedbackProvider userKey="c">
        <Probe />
      </FeedbackProvider>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'save' }));
    expect(navigator.vibrate).toHaveBeenCalledWith(12);

    localStorage.setItem('atp.prefs.d', JSON.stringify({ haptics: false }));
    render(
      <FeedbackProvider userKey="d">
        <Probe />
      </FeedbackProvider>,
    );
    vi.mocked(navigator.vibrate).mockClear();
    await userEvent.click(screen.getAllByRole('button', { name: 'save' })[1]!);
    expect(navigator.vibrate).not.toHaveBeenCalled();
  });

  it('never throws without audio or vibration support', () => {
    vi.stubGlobal('navigator', { userAgent: 'test' });
    expect(() => playSound('success')).not.toThrow();
    expect(() => playHaptic('error')).not.toThrow();
  });
});

describe('toast actions', () => {
  it('shows up to two actions; an action hides the toast first', async () => {
    const undo = vi.fn();
    function Probe() {
      const toast = useToast();
      return (
        <button
          type="button"
          onClick={() =>
            toast('Moved Amit', {
              actions: [
                { label: 'Undo', onClick: () => (undo(), toast('Move undone')) },
                { label: 'WhatsApp', onClick: () => {} },
                { label: 'Third', onClick: () => {} },
              ],
            })
          }
        >
          go
        </button>
      );
    }
    render(
      <ToastProvider>
        <Probe />
      </ToastProvider>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'go' }));
    expect(screen.getByRole('button', { name: 'WhatsApp' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Third' })).not.toBeInTheDocument();
    await act(() => userEvent.click(screen.getByRole('button', { name: 'Undo' })));
    expect(undo).toHaveBeenCalled();
    expect(screen.getByText('Move undone')).toBeInTheDocument();
  });
});

describe('Ladder', () => {
  it('draws one square per step with the summary for screen readers', async () => {
    const { Ladder } = await import('../Ladder');
    const { container } = render(<Ladder total={8} done={3} label="3 of 8 sessions done" />);
    expect(screen.getByRole('img', { name: '3 of 8 sessions done' })).toBeInTheDocument();
    const squares = container.querySelectorAll('[role="img"] > span');
    expect(squares).toHaveLength(8);
    // Done squares show a check; the rest show their number.
    expect(squares[2]!.textContent).toBe('');
    expect(squares[3]!.textContent).toBe('4');
  });
});

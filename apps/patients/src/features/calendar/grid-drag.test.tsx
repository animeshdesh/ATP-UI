import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderApp, signInAs } from '@/test/render';

// F14 (D-059): drag a confirmed appointment on the desktop grid; Undo puts it back.
// Mock clock: Wed 28 Oct 2026, 10:20. c2 = Amit Joshi 18:00–18:45 with Dr. Anjali.

const PX_PER_MIN = 0.825;
const WIDTH = 600;

function layout(block: HTMLElement) {
  const area = block.parentElement!.parentElement!;
  const cols = Array.from(area.children).filter((el) => el.className.includes('border-l'));
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 0,
    y: 0,
    left: 0,
    top: 0,
    width: WIDTH,
    height: 600,
    right: WIDTH,
    bottom: 600,
    toJSON: () => ({}),
  } as DOMRect);
  const col = Number(block.dataset.col);
  return (col + 0.5) * (WIDTH / cols.length);
}

function drag(el: HTMLElement, x: number, fromY: number, toY: number) {
  const base = { pointerId: 7, pointerType: 'mouse', button: 0, clientX: x };
  fireEvent.pointerDown(el, { ...base, clientY: fromY });
  fireEvent.pointerMove(el, { ...base, clientY: fromY + 3 });
  fireEvent.pointerMove(el, { ...base, clientY: toY });
  fireEvent.pointerUp(el, { ...base, clientY: toY });
}

afterEach(() => vi.restoreAllMocks());

describe('drag to reschedule', () => {
  it('moves an appointment an hour earlier, offers WhatsApp, and undoes the move', async () => {
    await signInAs('owner');
    const { container } = renderApp('/');
    await screen.findAllByText('Amit Joshi');
    const block = await waitFor(() => {
      const el = container.querySelector<HTMLElement>('[data-appt="c2"]');
      expect(el).not.toBeNull();
      return el!;
    });
    const x = layout(block);
    drag(block, x, 500, 500 - 60 * PX_PER_MIN);

    expect(await screen.findByText(/^Moved Amit Joshi · .*17:00 with /)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'WhatsApp' })).toBeInTheDocument();
    await waitFor(() =>
      expect(container.querySelector('[data-appt="c2"]')).toHaveTextContent('17:00–17:45'),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(await screen.findByText('Move undone')).toBeInTheDocument();
    await waitFor(() =>
      expect(container.querySelector('[data-appt="c2"]')).toHaveTextContent('18:00–18:45'),
    );
  });

  it('refuses a drop in the past and leaves the appointment where it was', async () => {
    await signInAs('owner');
    const { container } = renderApp('/');
    await screen.findAllByText('Amit Joshi');
    // 18:00 − 8.5 h = 09:30, before now (10:20).
    const block = await waitFor(() => container.querySelector<HTMLElement>('[data-appt="c2"]')!);
    const x = layout(block);
    drag(block, x, 500, 500 - 510 * PX_PER_MIN);
    expect(await screen.findByText('That time has passed. Pick a later slot.')).toBeInTheDocument();
    expect(block).toHaveTextContent('18:00–18:45');
  });
});

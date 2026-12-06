import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DURATION } from './motion/tokens';
import { ConfirmDialog } from './ConfirmDialog';
import { useModalDialog, type DialogExit } from './useModalDialog';

interface FakeAnimation {
  frames: Keyframe[];
  opts: KeyframeAnimationOptions;
  finished: Promise<FakeAnimation>;
  cancel: ReturnType<typeof vi.fn>;
  finish(): void;
}

let anims: FakeAnimation[] = [];
const original = Element.prototype.animate;

/** WAAPI stand-in: an exit only completes when the test calls `finish()`. */
function stubAnimate() {
  anims = [];
  Element.prototype.animate = vi.fn(function animate(frames: Keyframe[], opts: KeyframeAnimationOptions) {
    let resolve!: (a: FakeAnimation) => void;
    const a: FakeAnimation = {
      frames,
      opts,
      finished: new Promise((r) => { resolve = r; }),
      cancel: vi.fn(),
      finish: () => resolve(a),
    };
    anims.push(a);
    return a as unknown as Animation;
  }) as unknown as typeof Element.prototype.animate;
}
const exits = () => anims.filter((a) => a.opts.fill === 'forwards');
const finishExit = async () => { await act(async () => { exits().forEach((a) => a.finish()); }); };

beforeEach(stubAnimate);
afterEach(() => {
  Element.prototype.animate = original;
  vi.unstubAllGlobals();
});

/** A minimal dialog like LoanNoteDialog: Anuluj and the backdrop ask before discarding a dirty draft. */
function Harness({ onClose, dirty = false }: { onClose(): void; dirty?: boolean }) {
  const [confirming, setConfirming] = useState(false);
  const requestClose = (close: DialogExit) => (dirty ? setConfirming(true) : close(onClose));
  const { dialogProps, focusFirst, exit } = useModalDialog(requestClose);
  return (
    <dialog {...dialogProps} aria-label="Okno">
      <div>
        <p>Treść</p>
        <button ref={focusFirst} type="button" onClick={() => requestClose(exit)}>Anuluj</button>
        {confirming && <span>Pytanie</span>}
      </div>
    </dialog>
  );
}

/** Opens the dialog from a button, so focus has somewhere to return to. */
function Opener() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>Otwórz</button>
      {open && <Harness onClose={() => setOpen(false)} />}
    </>
  );
}

function Host({ onClose, dirty }: { onClose(): void; dirty?: boolean }) {
  const [open, setOpen] = useState(true);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>Otwórz</button>
      {open && <Harness dirty={dirty} onClose={() => { onClose(); setOpen(false); }} />}
    </>
  );
}

describe('useModalDialog: animation', () => {
  it('plays the entry on the dialog and its backdrop (blur + scale → none)', () => {
    render(<Harness onClose={vi.fn()} />);
    expect(anims).toHaveLength(2);
    const [box, backdrop] = anims;
    expect(box.frames[0]).toEqual({ opacity: 0, transform: 'scale(0.96)', filter: 'blur(4px)' });
    expect(box.frames[1]).toEqual({ opacity: 1, transform: 'none', filter: 'blur(0)' });
    expect(box.opts.duration).toBe(DURATION.dialog);
    expect(backdrop.opts.pseudoElement).toBe('::backdrop');
  });

  it('Anuluj: onClose only after the exit animation, exactly once', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<Host onClose={onClose} />);
    await user.click(screen.getByRole('button', { name: 'Anuluj' }));
    expect(onClose).not.toHaveBeenCalled();
    expect(exits()).toHaveLength(2);
    expect(exits()[0].frames[1]).toEqual({ opacity: 0, transform: 'scale(0.98)', filter: 'blur(2px)' });
    expect(exits()[0].opts.duration).toBe(DURATION['dialog-exit']);
    expect(exits()[1].opts.pseudoElement).toBe('::backdrop');
    expect(screen.getByRole('dialog', { hidden: true })).toHaveAttribute('inert');
    // A second click during the exit does not start another one.
    fireEvent.click(screen.getByRole('button', { name: 'Anuluj', hidden: true }));
    expect(exits()).toHaveLength(2);
    await finishExit();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
    // Focus goes back to the opener (here: the element that had it on open, i.e. <body>) without throwing.
  });

  it('Escape closes at once, with no exit animation', () => {
    const onClose = vi.fn();
    render(<Host onClose={onClose} />);
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(exits()).toHaveLength(0);
  });

  it('Escape during the exit finishes the close now, still exactly once', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<Host onClose={onClose} />);
    await user.click(screen.getByRole('button', { name: 'Anuluj' }));
    const dialog = screen.getByRole('dialog', { hidden: true });
    act(() => { fireEvent(dialog, new Event('cancel', { cancelable: true })); });
    expect(onClose).toHaveBeenCalledTimes(1);
    await finishExit();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('unmounted during the exit: the pending close is dropped', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    const { unmount } = render(<Harness onClose={onClose} />);
    await user.click(screen.getByRole('button', { name: 'Anuluj' }));
    unmount();
    await finishExit();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('a dirty backdrop click asks first and plays no exit', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<Host onClose={onClose} dirty />);
    await user.click(screen.getByRole('dialog'));
    expect(screen.getByText('Pytanie')).toBeInTheDocument();
    expect(exits()).toHaveLength(0);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('a clean backdrop click closes with the exit animation', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<Host onClose={onClose} />);
    await user.click(screen.getByRole('dialog'));
    expect(onClose).not.toHaveBeenCalled();
    await finishExit();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('reduced motion: Anuluj closes at once', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {} }));
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<Host onClose={onClose} />);
    await user.click(screen.getByRole('button', { name: 'Anuluj' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(exits()).toHaveLength(0);
  });

  it('without WAAPI (jsdom) Anuluj closes at once', async () => {
    Element.prototype.animate = undefined as unknown as typeof Element.prototype.animate;
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<Host onClose={onClose} />);
    await user.click(screen.getByRole('button', { name: 'Anuluj' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('ConfirmDialog acts at once on both buttons and the backdrop (no exit for the prompt)', async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    const user = userEvent.setup();
    render(<ConfirmDialog open title="T" message="M" confirmLabel="Tak" onConfirm={onConfirm} onCancel={onCancel} />);
    await user.click(screen.getByRole('button', { name: 'Tak' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Anuluj' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('dialog'));
    expect(onCancel).toHaveBeenCalledTimes(2);
    expect(exits()).toHaveLength(0);
  });

  it('after an animated close focus returns to the opener', async () => {
    const user = userEvent.setup();
    render(<Opener />);
    await user.click(screen.getByRole('button', { name: 'Otwórz' }));
    expect(screen.getByRole('button', { name: 'Anuluj' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Anuluj' }));
    await finishExit();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: 'Otwórz' })).toHaveFocus();
  });

  it('safety net: a dialog that `after` did not unmount stays hidden for a couple of frames, then comes back', async () => {
    render(<Harness onClose={vi.fn()} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Anuluj' }));
    const out = exits();
    await finishExit();
    const dialog = screen.getByRole('dialog', { hidden: true });
    // React may commit the unmount a frame later: no flash back to visible yet.
    await act(async () => { await new Promise((r) => requestAnimationFrame(r)); });
    expect(dialog).toHaveAttribute('inert');
    expect(out.every((a) => a.cancel.mock.calls.length === 0)).toBe(true);
    await act(async () => { await new Promise((r) => setTimeout(r, 80)); });
    expect(dialog).not.toHaveAttribute('inert');
    expect(out.every((a) => a.cancel.mock.calls.length === 1)).toBe(true);
  });
});

describe('useModalDialog: an engine that rejects the animation', () => {
  it('no ::backdrop support: the box still animates and Anuluj closes after it', async () => {
    const fake = Element.prototype.animate;
    Element.prototype.animate = vi.fn(function animate(this: Element, frames: Keyframe[], opts: KeyframeAnimationOptions) {
      if (opts.pseudoElement) throw new SyntaxError('pseudoElement');
      return fake.call(this, frames, opts);
    }) as unknown as typeof Element.prototype.animate;
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<Host onClose={onClose} />);
    expect(screen.getByRole('dialog')).toHaveAttribute('open');
    await user.click(screen.getByRole('button', { name: 'Anuluj' }));
    expect(exits()).toHaveLength(1);
    await finishExit();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

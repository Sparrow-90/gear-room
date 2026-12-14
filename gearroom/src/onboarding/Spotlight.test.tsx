import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../data/welcome', () => ({ fetchWelcomed: vi.fn(), markWelcomed: vi.fn(async () => {}) }));

import { MOBILE_QUERY } from '../styles/breakpoints';
import { useGearStore } from '../store/useGearStore';
import { Spotlight } from './Spotlight';
import { useOnboardingStore } from './useOnboardingStore';

const rect = (x: number, y: number, w: number, h: number) =>
  ({ x, y, left: x, top: y, width: w, height: h, right: x + w, bottom: y + h, toJSON: () => ({}) }) as DOMRect;

function addTarget(selector: 'build' | 'list', onClick = vi.fn()) {
  const el = document.createElement('button');
  if (selector === 'build') el.setAttribute('data-tour', 'build');
  else {
    el.className = 'topbar__tab';
    el.setAttribute('data-view', 'list');
  }
  el.textContent = 'cel';
  el.getBoundingClientRect = () => rect(100, 50, 80, 30);
  el.addEventListener('click', onClick);
  document.body.appendChild(el);
  return el;
}

const stubMobile = (mobile: boolean) =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: mobile && query === MOBILE_QUERY,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));

beforeEach(() => {
  useOnboardingStore.getState().reset();
  useGearStore.setState((s) => ({ currentUserId: 'me', data: { ...s.data, users: [{ id: 'me', name: 'Ala', role: 'admin' }] } }));
});
afterEach(() => {
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
  useGearStore.setState(useGearStore.getInitialState());
});

describe('Spotlight', () => {
  it('renders nothing when no spotlight is set', () => {
    render(<Spotlight />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('renders ring (4 px padding) around the target rect and the tooltip', () => {
    addTarget('build');
    useOnboardingStore.setState({ spotlight: 'build' });
    const { container } = render(<Spotlight />);
    const ring = container.querySelector<HTMLElement>('.spotlight__ring')!;
    expect(ring.style.left).toBe('96px');
    expect(ring.style.top).toBe('46px');
    expect(ring.style.width).toBe('88px');
    expect(ring.style.height).toBe('38px');
    expect(screen.getByText('Zacznij tutaj')).toBeTruthy();
    expect(screen.getByText('Zacznij od ułożenia półek jak w Twoim magazynie.')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Rozumiem' }));
  });

  it('list text', () => {
    addTarget('list');
    useOnboardingStore.setState({ spotlight: 'list' });
    render(<Spotlight />);
    expect(screen.getByText('Tu znajdziesz cały sprzęt. Kliknij wiersz, żeby go pobrać.')).toBeTruthy();
  });

  it('no target in DOM → renders nothing and clears spotlight', () => {
    useOnboardingStore.setState({ spotlight: 'build' });
    const { container } = render(<Spotlight />);
    expect(container.firstChild).toBeNull();
    expect(useOnboardingStore.getState().spotlight).toBeNull();
  });

  it('Rozumiem closes', async () => {
    addTarget('build');
    useOnboardingStore.setState({ spotlight: 'build' });
    render(<Spotlight />);
    await userEvent.click(screen.getByRole('button', { name: 'Rozumiem' }));
    expect(useOnboardingStore.getState().spotlight).toBeNull();
  });

  it('Rozumiem and Escape move focus to the target; a target click does not steal it', async () => {
    const el = addTarget('build');
    useOnboardingStore.setState({ spotlight: 'build' });
    const { unmount } = render(<Spotlight />);
    await userEvent.click(screen.getByRole('button', { name: 'Rozumiem' }));
    expect(document.activeElement).toBe(el);
    unmount();
    el.blur();
    useOnboardingStore.setState({ spotlight: 'build' });
    render(<Spotlight />);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(document.activeElement).toBe(el);
  });

  it('unchanged geometry does not re-render', () => {
    const el = addTarget('build');
    useOnboardingStore.setState({ spotlight: 'build' });
    const { container } = render(<Spotlight />);
    const ring = container.querySelector('.spotlight__ring')!;
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
    expect(container.querySelector('.spotlight__ring')).toBe(ring);
    expect(el.isConnected).toBe(true);
  });

  it('Escape in an input or an already handled Escape does not close it', () => {
    addTarget('list');
    const input = document.createElement('input');
    document.body.appendChild(input);
    useOnboardingStore.setState({ spotlight: 'list' });
    render(<Spotlight />);
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(useOnboardingStore.getState().spotlight).toBe('list');
    const ev = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    ev.preventDefault();
    document.body.dispatchEvent(ev);
    expect(useOnboardingStore.getState().spotlight).toBe('list');
  });

  it('Escape closes', () => {
    addTarget('build');
    useOnboardingStore.setState({ spotlight: 'build' });
    render(<Spotlight />);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(useOnboardingStore.getState().spotlight).toBeNull();
  });

  it('click on target closes and still reaches the target', () => {
    const onClick = vi.fn();
    const el = addTarget('build', onClick);
    useOnboardingStore.setState({ spotlight: 'build' });
    render(<Spotlight />);
    fireEvent.click(el);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(useOnboardingStore.getState().spotlight).toBeNull();
  });

  it('window resize re-measures position', () => {
    const el = addTarget('build');
    useOnboardingStore.setState({ spotlight: 'build' });
    const { container } = render(<Spotlight />);
    el.getBoundingClientRect = () => rect(10, 20, 40, 30);
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
    const ring = container.querySelector<HTMLElement>('.spotlight__ring')!;
    expect(ring.style.left).toBe('6px');
    expect(ring.style.top).toBe('16px');
  });

  it('target removed → closes', async () => {
    const el = addTarget('build');
    useOnboardingStore.setState({ spotlight: 'build' });
    render(<Spotlight />);
    await act(async () => {
      el.remove();
      await Promise.resolve();
    });
    expect(useOnboardingStore.getState().spotlight).toBeNull();
  });
});

describe('finishTutorial', () => {
  it('sets spotlight from context and never switches view', () => {
    useGearStore.setState({ view: 'activity' });
    useOnboardingStore.setState({ dialog: 'cards' });
    useOnboardingStore.getState().finishTutorial();
    expect(useOnboardingStore.getState().dialog).toBeNull();
    expect(useOnboardingStore.getState().spotlight).toBe('list');
    expect(useGearStore.getState().view).toBe('activity');
  });
  it('admin on desktop in explore → build', () => {
    stubMobile(false);
    useGearStore.setState({ view: 'explore' });
    useOnboardingStore.getState().finishTutorial();
    expect(useOnboardingStore.getState().spotlight).toBe('build');
  });
  it('phone → list; reset clears spotlight', () => {
    stubMobile(true);
    useGearStore.setState({ view: 'explore' });
    useOnboardingStore.getState().finishTutorial();
    expect(useOnboardingStore.getState().spotlight).toBe('list');
    useOnboardingStore.getState().reset();
    expect(useOnboardingStore.getState().spotlight).toBeNull();
  });
});

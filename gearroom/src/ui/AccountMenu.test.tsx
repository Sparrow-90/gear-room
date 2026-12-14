import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { AccountMenu } from './AccountMenu';

const setup = () => {
  const props = {
    id: 'm',
    triggerRef: createRef<HTMLButtonElement>(),
    onClose: vi.fn(),
    onEditProfile: vi.fn(),
    onHelp: vi.fn(),
    onSignOut: vi.fn(),
    onDeleteAccount: vi.fn(),
    signOutDisabled: false,
    name: 'Ala',
    roleLabel: 'Admin',
    workspaceName: 'Studio A',
    avatar: <span data-testid="av" />,
  };
  render(<AccountMenu {...props} />);
  return props;
};
const names = () => screen.getAllByRole('menuitem').map((i) => i.textContent);

describe('AccountMenu', () => {
  it('renders the header with name and "Admin · Studio A" and it is not a menuitem', () => {
    setup();
    const menu = screen.getByRole('menu');
    expect(menu).toHaveTextContent('Ala');
    const role = screen.getByText('Admin · Studio A');
    expect(role.closest('[role="menuitem"]')).toBeNull();
    expect(screen.getByTestId('av')).toBeInTheDocument();
    expect(names()).not.toContain('Ala');
  });

  it('menuitems in order: Edytuj profil, Pomoc, Wyloguj, Regulamin, Polityka prywatności, Usuń konto', () => {
    setup();
    expect(names()).toEqual(['Edytuj profil', 'Pomoc', 'Wyloguj', 'Regulamin', 'Polityka prywatności', 'Usuń konto']);
    expect(screen.getByRole('menuitem', { name: 'Edytuj profil' })).toHaveFocus();
  });

  it('ArrowDown from the last item wraps to Edytuj profil; End focuses Usuń konto', async () => {
    const user = userEvent.setup();
    setup();
    await user.keyboard('{End}');
    expect(screen.getByRole('menuitem', { name: 'Usuń konto' })).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('menuitem', { name: 'Edytuj profil' })).toHaveFocus();
    await user.keyboard('{ArrowUp}');
    expect(screen.getByRole('menuitem', { name: 'Usuń konto' })).toHaveFocus();
  });

  it('Pomoc calls onHelp', async () => {
    const user = userEvent.setup();
    const p = setup();
    await user.click(screen.getByRole('menuitem', { name: 'Pomoc' }));
    expect(p.onHelp).toHaveBeenCalledOnce();
  });

  it('Regulamin and Polityka keep target=_blank', () => {
    setup();
    expect(screen.getByRole('menuitem', { name: 'Regulamin' })).toHaveAttribute('target', '_blank');
    expect(screen.getByRole('menuitem', { name: 'Polityka prywatności' })).toHaveAttribute('target', '_blank');
  });
});

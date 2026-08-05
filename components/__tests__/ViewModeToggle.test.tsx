import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ViewModeToggle from '../ViewModeToggle';

describe('ViewModeToggle', () => {
  it('offers all three modes', () => {
    render(<ViewModeToggle value="split" onChange={() => {}} />);
    for (const label of ['Map', 'List', 'Split']) {
      expect(screen.getByRole('radio', { name: label })).toBeInTheDocument();
    }
  });

  it('marks the current mode as selected', () => {
    render(<ViewModeToggle value="list" onChange={() => {}} />);
    expect(screen.getByRole('radio', { name: 'List' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Map' })).not.toBeChecked();
  });

  it('reports a change', async () => {
    const onChange = vi.fn();
    render(<ViewModeToggle value="split" onChange={onChange} />);
    await userEvent.click(screen.getByRole('radio', { name: 'Map' }));
    expect(onChange).toHaveBeenCalledWith('map');
  });
});

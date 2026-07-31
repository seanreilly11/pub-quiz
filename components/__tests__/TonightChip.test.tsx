import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import TonightChip from '../TonightChip';

describe('TonightChip', () => {
  it('renders with a clear label', () => {
    render(<TonightChip active={false} onChange={() => {}} />);
    expect(screen.getByRole('button', { name: /on tonight/i })).toBeInTheDocument();
  });

  it('reports its state to assistive tech', () => {
    render(<TonightChip active={true} onChange={() => {}} />);
    expect(screen.getByRole('button', { name: /on tonight/i })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  it('styles the active state', () => {
    render(<TonightChip active={true} onChange={() => {}} />);
    expect(screen.getByRole('button', { name: /on tonight/i }).className).toMatch(/bg-brass/);
  });

  it('turns on when clicked while inactive', async () => {
    const onChange = vi.fn();
    render(<TonightChip active={false} onChange={onChange} />);
    await userEvent.click(screen.getByRole('button', { name: /on tonight/i }));
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('turns off when clicked while active', async () => {
    const onChange = vi.fn();
    render(<TonightChip active={true} onChange={onChange} />);
    await userEvent.click(screen.getByRole('button', { name: /on tonight/i }));
    expect(onChange).toHaveBeenCalledWith(false);
  });
});

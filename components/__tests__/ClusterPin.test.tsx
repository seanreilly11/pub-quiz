import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ClusterPin from '../ClusterPin';

describe('ClusterPin', () => {
  it('shows how many quizzes it stands for', () => {
    render(<ClusterPin count={7} onClick={() => {}} />);
    expect(screen.getByText('7')).toBeInTheDocument();
  });

  it('names itself for screen readers', () => {
    // §5: map pins are real buttons with an aria-label. A bare number read
    // aloud is meaningless.
    render(<ClusterPin count={7} onClick={() => {}} />);
    expect(screen.getByRole('button', { name: /7 quizzes/i })).toBeInTheDocument();
  });

  it('reports a click so the map can zoom in', async () => {
    const onClick = vi.fn();
    render(<ClusterPin count={4} onClick={onClick} />);
    await userEvent.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('grows with the size of the group', () => {
    const { container: small } = render(<ClusterPin count={2} onClick={() => {}} />);
    const { container: big } = render(<ClusterPin count={40} onClick={() => {}} />);
    expect(small.firstElementChild?.className).not.toBe(big.firstElementChild?.className);
  });

  it('is not trust-coloured', () => {
    // A cluster holds a mix of confirmed and website-sourced venues, so
    // colouring it either way would claim something we do not know.
    const { container } = render(<ClusterPin count={9} onClick={() => {}} />);
    const cls = container.firstElementChild?.className ?? '';
    expect(cls).not.toContain('confirmed');
    expect(cls).not.toContain('website');
  });
});

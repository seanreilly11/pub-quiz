import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import FactValue from '../FactValue';

describe('FactValue', () => {
  it('renders a known value', () => {
    render(<FactValue label="Entry" value="£2 per person" />);
    expect(screen.getByText('£2 per person')).toBeInTheDocument();
  });

  it('renders an explicit negative as a real answer', () => {
    render(<FactValue label="Entry" value="Free entry" />);
    expect(screen.getByText('Free entry')).toBeInTheDocument();
    expect(screen.queryByText(/not confirmed/i)).not.toBeInTheDocument();
  });

  it('renders null as "not confirmed", never as free or absent', () => {
    render(<FactValue label="Entry" value={null} />);
    expect(screen.getByText(/entry not confirmed/i)).toBeInTheDocument();
  });

  it('marks the unknown state up differently from a known one', () => {
    const { container } = render(<FactValue label="Entry" value={null} />);
    expect(container.querySelector('[data-unknown="true"]')).not.toBeNull();
  });

  it('does not mark a known value as unknown', () => {
    const { container } = render(<FactValue label="Entry" value="Free entry" />);
    expect(container.querySelector('[data-unknown="true"]')).toBeNull();
  });
});

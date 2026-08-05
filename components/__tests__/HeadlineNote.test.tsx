import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import HeadlineNote from '../HeadlineNote';

describe('HeadlineNote', () => {
  it('renders the note', () => {
    render(<HeadlineNote note="Arrive by 7:45" />);
    expect(screen.getByText('Arrive by 7:45')).toBeInTheDocument();
  });

  it('renders nothing at all when there is no note', () => {
    // §7a: the line collapses rather than reserving empty space — a pub with
    // nothing notable to say gets no note, not a blank one.
    const { container } = render(<HeadlineNote note={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('constrains a long note to a single truncated line', () => {
    render(<HeadlineNote note={'x'.repeat(200)} />);
    expect(screen.getByText('x'.repeat(200)).className).toContain('truncate');
  });
});

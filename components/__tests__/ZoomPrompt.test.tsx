import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import ZoomPrompt from '../ZoomPrompt';

describe('ZoomPrompt', () => {
  it('tells the user to zoom in to see quizzes', () => {
    render(<ZoomPrompt />);
    expect(screen.getByText(/zoom in to see quizzes/i)).toBeInTheDocument();
  });
});

import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import QuizChooser from '../QuizChooser';
import { getVenueQuizzes } from '@/lib/data';

const quizzes = getVenueQuizzes('london', 'the-brass-monkey-deptford');

describe('QuizChooser', () => {
  it('names the pub and says how many quizzes it runs', () => {
    render(<QuizChooser quizzes={quizzes} />);
    expect(screen.getByText(/The Brass Monkey runs two quizzes/i)).toBeInTheDocument();
  });

  it('links to each quiz by its full three-segment path', () => {
    render(<QuizChooser quizzes={quizzes} />);
    expect(screen.getByRole('link', { name: /Monday/ })).toHaveAttribute(
      'href',
      '/quiz/london/the-brass-monkey-deptford/monday-music-quiz'
    );
    expect(screen.getByRole('link', { name: /Thursday/ })).toHaveAttribute(
      'href',
      '/quiz/london/the-brass-monkey-deptford/thursday-quiz'
    );
  });

  it('counts in words up to four and in digits beyond', () => {
    const many = [...quizzes, ...quizzes, ...quizzes].map((q, i) => ({ ...q, id: `x${i}` }));
    render(<QuizChooser quizzes={many} />);
    expect(screen.getByText(/runs 6 quizzes/i)).toBeInTheDocument();
  });
});

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect } from 'vitest';
import ReportIssueForm from '../ReportIssueForm';

describe('ReportIssueForm', () => {
  it('starts collapsed behind a link', () => {
    render(<ReportIssueForm venueName="The Foxed Badger" />);
    expect(screen.getByRole('button', { name: /spot something wrong/i })).toBeInTheDocument();
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
  });

  it('opens the form with the four reasons', async () => {
    render(<ReportIssueForm venueName="The Foxed Badger" />);
    await userEvent.click(screen.getByRole('button', { name: /spot something wrong/i }));
    for (const label of [/not running/i, /details are wrong/i, /venue closed/i, /other/i]) {
      expect(screen.getByRole('radio', { name: label })).toBeInTheDocument();
    }
  });

  it('takes an optional comment', async () => {
    render(<ReportIssueForm venueName="The Foxed Badger" />);
    await userEvent.click(screen.getByRole('button', { name: /spot something wrong/i }));
    expect(screen.getByRole('textbox', { name: /anything else/i })).toBeInTheDocument();
  });

  it('shows the thank-you state after submitting', async () => {
    render(<ReportIssueForm venueName="The Foxed Badger" />);
    await userEvent.click(screen.getByRole('button', { name: /spot something wrong/i }));
    await userEvent.click(screen.getByRole('radio', { name: /not running/i }));
    await userEvent.click(screen.getByRole('button', { name: /send/i }));
    expect(screen.getByText(/thanks/i)).toBeInTheDocument();
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
  });

  it('will not submit without a reason', async () => {
    render(<ReportIssueForm venueName="The Foxed Badger" />);
    await userEvent.click(screen.getByRole('button', { name: /spot something wrong/i }));
    await userEvent.click(screen.getByRole('button', { name: /send/i }));
    expect(screen.queryByText(/thanks/i)).not.toBeInTheDocument();
  });
});

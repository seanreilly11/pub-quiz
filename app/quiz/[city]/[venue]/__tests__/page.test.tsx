import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderToString } from 'react-dom/server';

const redirect = vi.fn((path: string) => { throw new Error(`REDIRECT:${path}`); });
const permanentRedirect = vi.fn((path: string) => { throw new Error(`PERMANENT:${path}`); });
const notFound = vi.fn(() => { throw new Error('NOT_FOUND'); });

vi.mock('next/navigation', () => ({ redirect, permanentRedirect, notFound }));

const { default: VenuePage } = await import('../page');

beforeEach(() => {
  redirect.mockClear();
  permanentRedirect.mockClear();
  notFound.mockClear();
});

describe('/quiz/[city]/[venue]', () => {
  it('redirects to the only quiz when there is one', async () => {
    await expect(
      VenuePage({ params: Promise.resolve({ city: 'london', venue: 'the-foxed-badger-shoreditch' }) })
    ).rejects.toThrow('REDIRECT:/quiz/london/the-foxed-badger-shoreditch/tuesday-quiz');
  });

  it('uses a temporary redirect, never a permanent one', async () => {
    // §4: a one-quiz venue can gain a second, at which point this URL must
    // start rendering the chooser. A cached 301/308 would make that unfixable
    // in browsers that already saw it.
    await expect(
      VenuePage({ params: Promise.resolve({ city: 'london', venue: 'the-foxed-badger-shoreditch' }) })
    ).rejects.toThrow();
    expect(redirect).toHaveBeenCalledOnce();
  });

  it('renders the chooser when there is more than one', async () => {
    const el = await VenuePage({
      params: Promise.resolve({ city: 'london', venue: 'the-brass-monkey-deptford' }),
    });
    const html = renderToString(el);
    expect(html).toContain('href="/quiz/london/the-brass-monkey-deptford/monday-music-quiz"');
    expect(html).toContain('href="/quiz/london/the-brass-monkey-deptford/thursday-quiz"');
    expect(redirect).not.toHaveBeenCalled();
  });

  it('redirects to an ended quiz rather than 404ing', async () => {
    await expect(
      VenuePage({ params: Promise.resolve({ city: 'london', venue: 'the-old-forge-peckham' }) })
    ).rejects.toThrow('REDIRECT:/quiz/london/the-old-forge-peckham/tuesday-quiz');
  });

  it('404s an unknown venue', async () => {
    await expect(
      VenuePage({ params: Promise.resolve({ city: 'london', venue: 'no-such-pub-nowhere' }) })
    ).rejects.toThrow('NOT_FOUND');
  });

  it('permanently redirects a retired venue slug', async () => {
    await expect(
      VenuePage({ params: Promise.resolve({ city: 'london', venue: 'the-foxed-badger' }) })
    ).rejects.toThrow('PERMANENT:/quiz/london/the-foxed-badger-shoreditch');
    expect(notFound).not.toHaveBeenCalled();
  });

  it('does not use a permanent redirect for the single-quiz case', async () => {
    await expect(
      VenuePage({ params: Promise.resolve({ city: 'london', venue: 'the-foxed-badger-shoreditch' }) })
    ).rejects.toThrow();
    expect(permanentRedirect).not.toHaveBeenCalled();
    expect(redirect).toHaveBeenCalledOnce();
  });
});

import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import JsonLd from '../JsonLd';

describe('JsonLd', () => {
  it('emits an ld+json script', () => {
    const html = renderToString(<JsonLd data={{ '@type': 'Event' }} />);
    expect(html).toContain('type="application/ld+json"');
    expect(html).toContain('"@type":"Event"');
  });

  it('cannot be broken out of with a closing script tag', () => {
    const html = renderToString(<JsonLd data={{ name: '</script><img onerror=x>' }} />);
    expect(html).not.toContain('</script><img');
    expect(html).toContain('\\u003c/script');
  });
});

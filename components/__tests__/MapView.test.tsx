import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render } from '@testing-library/react';
import React from 'react';
import MapView from '../MapView';
import type { VenueWithDistance } from '@/lib/data';

// The real Map component needs a WebGL canvas mapbox-gl can't get in jsdom
// (see HomeClient.test.tsx's own note on this). MapView's resize logic
// doesn't depend on anything mapbox-gl specific, so a stand-in that exposes
// a `resize` method via the same ref shape is enough to test it in isolation.
const resizeMock = vi.fn();

vi.mock('react-map-gl/mapbox', () => {
  const Map = React.forwardRef(function MockMap(
    props: { children?: React.ReactNode },
    ref: React.Ref<{ resize: () => void }>
  ) {
    React.useImperativeHandle(ref, () => ({ resize: resizeMock }));
    return React.createElement('div', { 'data-testid': 'mock-map' }, props.children);
  });
  const Marker = ({ children }: { children?: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children);
  return { __esModule: true, default: Map, Map, Marker };
});

// jsdom has no ResizeObserver. This stand-in captures the callback MapView
// registers so a test can fire it directly, standing in for a real container
// resize.
let roCallback: ResizeObserverCallback | null = null;
class MockResizeObserver {
  constructor(cb: ResizeObserverCallback) {
    roCallback = cb;
  }
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  roCallback = null;
  resizeMock.mockClear();
  vi.stubGlobal('ResizeObserver', MockResizeObserver);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const venues: VenueWithDistance[] = [];

describe('MapView — resize on container change', () => {
  it('resizes the underlying map when its container is observed to change size', () => {
    render(<MapView venues={venues} selectedId={null} onSelect={() => {}} />);
    expect(roCallback).not.toBeNull();

    roCallback!([] as unknown as ResizeObserverEntry[], {} as ResizeObserver);

    expect(resizeMock).toHaveBeenCalled();
  });

  it('does not call resize before any container change is observed', () => {
    render(<MapView venues={venues} selectedId={null} onSelect={() => {}} />);
    expect(resizeMock).not.toHaveBeenCalled();
  });
});

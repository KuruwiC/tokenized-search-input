import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FloatingRootContext, type PopoverLayer } from '../../hooks/floating-root';

interface SizeOptions {
  apply: (state: {
    availableWidth: number;
    availableHeight: number;
    elements: { floating: HTMLElement };
  }) => void;
}

interface Call {
  floating: HTMLElement;
  /** The strategy the element had when it was measured. */
  positionWhenMeasured: string;
  /** Runs the size middleware and settles the computation with these coordinates. */
  settle: (x: number, y: number, available?: number) => void;
}

const calls: Call[] = [];

vi.mock('@floating-ui/dom', () => ({
  offset: () => ({ name: 'offset' }),
  flip: () => ({ name: 'flip' }),
  shift: () => ({ name: 'shift' }),
  size: (options: SizeOptions) => ({ name: 'size', options }),
  // Places once at the start, as the real one does, and never again on its own
  autoUpdate: (_reference: unknown, _floating: unknown, update: () => void) => {
    update();
    return () => {};
  },
  computePosition: (
    _reference: unknown,
    floating: HTMLElement,
    { middleware }: { middleware: { name: string; options?: SizeOptions }[] }
  ) =>
    new Promise((resolve) => {
      calls.push({
        floating,
        positionWhenMeasured: floating.style.position,
        settle: (x, y, available = 100) => {
          const sizing = middleware.find((m) => m.name === 'size')?.options;
          sizing?.apply({
            availableWidth: available,
            availableHeight: available,
            elements: { floating },
          });
          resolve({ x, y, placement: 'bottom-start', middlewareData: {} });
        },
      });
    }),
}));

const { useFloatingPlacement } = await import('../../hooks/use-floating-placement');

function rootOf(layer: PopoverLayer) {
  return ({ children }: { children: ReactNode }) => (
    <FloatingRootContext.Provider value={{ containerRef: { current: null }, layer }}>
      {children}
    </FloatingRootContext.Provider>
  );
}

function mountPlacement(layer: PopoverLayer = 'top-layer') {
  const anchor = document.createElement('button');
  document.body.append(anchor);
  return renderHook(() => useFloatingPlacement(() => anchor), { wrapper: rootOf(layer) });
}

function attached(): HTMLElement {
  const floating = document.createElement('div');
  document.body.append(floating);
  return floating;
}

beforeEach(() => {
  calls.length = 0;
});

afterEach(() => {
  document.body.replaceChildren();
});

describe('useFloatingPlacement', () => {
  it('measures once when a part mounts', () => {
    const { result } = mountPlacement();

    act(() => result.current.ref(attached()));

    expect(calls).toHaveLength(1);
  });

  it.each([
    ['top-layer', 'fixed'],
    ['inline', 'absolute'],
  ] as const)('measures a %s part with its %s strategy already applied', (layer, strategy) => {
    const { result } = mountPlacement(layer);

    act(() => result.current.ref(attached()));

    expect(calls[0]?.positionWhenMeasured).toBe(strategy);
  });

  it('keeps the latest placement when an earlier one settles after it', async () => {
    const { result, rerender } = mountPlacement();
    const floating = attached();
    act(() => result.current.ref(floating));
    rerender();
    const [first, second] = calls;
    if (!first || !second) throw new Error('expected two placements');

    await act(async () => second.settle(20, 40, 200));
    await act(async () => first.settle(1, 1, 10));

    expect(floating.style.left).toBe('20px');
    expect(floating.style.top).toBe('40px');
    expect(floating.style.getPropertyValue('--tsi-popover-available-height')).toBe('200px');
  });

  it('writes nothing once the part has unmounted', async () => {
    const { result, unmount } = mountPlacement();
    const floating = attached();
    act(() => result.current.ref(floating));
    const [first] = calls;
    if (!first) throw new Error('expected a placement');

    unmount();
    await act(async () => first.settle(20, 40));

    expect(floating.style.left).not.toBe('20px');
    expect(floating.style.getPropertyValue('--tsi-popover-available-height')).toBe('');
  });

  it('leaves an element that is no longer in the document alone', () => {
    const showPopover = vi.fn(function (this: HTMLElement) {
      if (!this.isConnected) throw new DOMException('not connected', 'InvalidStateError');
    });
    Object.defineProperty(HTMLElement.prototype, 'showPopover', {
      value: showPopover,
      configurable: true,
    });
    try {
      const { result } = mountPlacement();

      expect(() => act(() => result.current.ref(document.createElement('div')))).not.toThrow();
      expect(showPopover).not.toHaveBeenCalled();
      expect(calls).toHaveLength(0);
    } finally {
      Reflect.deleteProperty(HTMLElement.prototype, 'showPopover');
    }
  });
});

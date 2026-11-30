import { createContext, type RefObject, useContext } from 'react';

/**
 * Where the floating parts of the input (suggestion lists, pickers, token dropdowns) are drawn.
 * - `top-layer`: above the whole page, clipped by nothing but the viewport.
 * - `inline`: in the layout of the input's container, so the host's overflow clips them.
 */
export type PopoverLayer = 'top-layer' | 'inline';

export const DEFAULT_POPOVER_LAYER: PopoverLayer = 'top-layer';

/** What every floating part of one input shares: the container it lives in and its layer. */
export interface FloatingRoot {
  containerRef: RefObject<HTMLElement | null>;
  layer: PopoverLayer;
}

export const FloatingRootContext = createContext<FloatingRoot | null>(null);

export function useFloatingRoot(): FloatingRoot {
  const root = useContext(FloatingRootContext);
  if (!root) throw new Error('A floating part must be rendered inside TokenizedSearchInput');
  return root;
}

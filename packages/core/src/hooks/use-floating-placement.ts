import {
  autoUpdate,
  computePosition,
  flip,
  offset,
  type ReferenceElement,
  shift,
  size,
} from '@floating-ui/dom';
import { useRef, useState } from 'react';
import { useIsomorphicLayoutEffect } from './use-isomorphic-layout-effect';

/**
 * Where the floating parts of the input (suggestion lists, pickers, token dropdowns) are drawn.
 * - `top-layer`: above the whole page, clipped by nothing but the viewport.
 * - `inline`: in the layout of the input's container, so the host's overflow clips them.
 */
export type PopoverLayer = 'top-layer' | 'inline';

export const DEFAULT_POPOVER_LAYER: PopoverLayer = 'top-layer';

/**
 * Set on the container by the input's `popoverLayer` prop, and on every floating part by
 * this hook, which reads it from the container the part is rendered in.
 */
const POPOVER_LAYER_ATTRIBUTE = 'data-popover-layer';

/** The room kept between a floating part and the edges it may not cross. */
const EDGE_PADDING = 8;

/** The gap between a floating part and its anchor when `--tsi-popover-offset` is unset. */
const DEFAULT_OFFSET = 4;

const supportsPopover =
  typeof HTMLElement !== 'undefined' && 'showPopover' in HTMLElement.prototype;

function layerOf(floating: HTMLElement): PopoverLayer {
  const value = floating.parentElement
    ?.closest(`[${POPOVER_LAYER_ATTRIBUTE}]`)
    ?.getAttribute(POPOVER_LAYER_ATTRIBUTE);
  return value === 'inline' ? 'inline' : DEFAULT_POPOVER_LAYER;
}

/**
 * Puts the element in its layer. In the top layer it stays where it is in the DOM, inside
 * the container, so it keeps inheriting the container's theme and variables, matching the
 * container's selectors, and counting as inside the container for focus and pointer checks.
 * @returns what takes it out again
 */
function enterLayer(floating: HTMLElement, layer: PopoverLayer): () => void {
  floating.setAttribute(POPOVER_LAYER_ATTRIBUTE, layer);
  if (layer === 'inline' || !supportsPopover) return () => {};
  floating.setAttribute('popover', 'manual');
  floating.showPopover();
  return () => {
    if (floating.matches(':popover-open')) floating.hidePopover();
    floating.removeAttribute('popover');
  };
}

function offsetOf(floating: HTMLElement): number {
  const value = Number.parseFloat(
    getComputedStyle(floating).getPropertyValue('--tsi-popover-offset')
  );
  return Number.isFinite(value) ? value : DEFAULT_OFFSET;
}

function place(reference: ReferenceElement, floating: HTMLElement, layer: PopoverLayer): void {
  const strategy = layer === 'top-layer' ? 'fixed' : 'absolute';
  void computePosition(reference, floating, {
    strategy,
    placement: 'bottom-start',
    middleware: [
      offset(offsetOf(floating)),
      flip({ padding: EDGE_PADDING, fallbackStrategy: 'bestFit' }),
      shift({ padding: EDGE_PADDING }),
      size({
        padding: EDGE_PADDING,
        apply({ availableWidth, availableHeight, elements }) {
          const { style } = elements.floating;
          style.setProperty('--tsi-popover-available-width', `${Math.max(0, availableWidth)}px`);
          style.setProperty('--tsi-popover-available-height', `${Math.max(0, availableHeight)}px`);
        },
      }),
    ],
  }).then(({ x, y, placement }) => {
    Object.assign(floating.style, { position: strategy, left: `${x}px`, top: `${y}px` });
    floating.dataset.placement = placement.split('-')[0];
  });
}

export interface FloatingPlacement {
  /** The ref of the floating element. */
  ref: (element: HTMLElement | null) => void;
  element: HTMLElement | null;
}

/**
 * The one placement of every floating part of the input. While the floating element is
 * mounted it is put in the layer its container asks for and kept next to `getReference()`:
 * below it, or above it when there is no room below, shifted to stay within its boundary
 * (the viewport in the top layer, the clipping ancestors inline), and told the room it has
 * through `--tsi-popover-available-width` and `--tsi-popover-available-height`. Its side is
 * written to `data-placement`. It follows its reference while the reference or any of its
 * ancestors scrolls, the page resizes, the reference or the floating element changes size
 * or moves, and after every render of the caller.
 *
 * @param getReference - What the element is placed against, read when the element mounts.
 *   A virtual reference reads its rect each time it is placed.
 */
export function useFloatingPlacement(
  getReference: () => ReferenceElement | null
): FloatingPlacement {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const getReferenceRef = useRef(getReference);
  getReferenceRef.current = getReference;
  const updateRef = useRef<() => void>(() => {});

  useIsomorphicLayoutEffect(() => {
    const reference = getReferenceRef.current();
    if (!element || !reference) return;
    const layer = layerOf(element);
    const leave = enterLayer(element, layer);
    const update = () => place(reference, element, layer);
    updateRef.current = update;
    const stop = autoUpdate(reference, element, update);
    // autoUpdate follows the scrolling ancestors of the reference, not the reference itself,
    // whose own content can scroll an anchor inside it: the editor of a single-line input
    const context = reference instanceof Element ? reference : reference.contextElement;
    context?.addEventListener('scroll', update, { passive: true });
    return () => {
      context?.removeEventListener('scroll', update);
      stop();
      leave();
      updateRef.current = () => {};
    };
  }, [element]);

  // What the caller renders can move the reference or resize the element without either
  // being observed: a caret that moves as text is typed, a list that gains options.
  useIsomorphicLayoutEffect(() => {
    updateRef.current();
  });

  return { ref: setElement, element };
}

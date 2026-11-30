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
import { type PopoverLayer, useFloatingRoot } from './floating-root';
import { useIsomorphicLayoutEffect } from './use-isomorphic-layout-effect';

/** Marks each floating part with its layer, for styles that differ between the two. */
const POPOVER_LAYER_ATTRIBUTE = 'data-popover-layer';

/** The room kept between a floating part and the edges it may not cross. */
const EDGE_PADDING = 8;

/** The gap between a floating part and its anchor when `--tsi-popover-offset` is unset. */
const DEFAULT_OFFSET = 4;

const supportsPopover =
  typeof HTMLElement !== 'undefined' && 'showPopover' in HTMLElement.prototype;

/** The focused element if it is inside `element`, else null. */
function focusWithin(element: HTMLElement): HTMLElement | null {
  const focused = element.ownerDocument.activeElement;
  return focused instanceof HTMLElement && element.contains(focused) ? focused : null;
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
 * mounted it is put in the layer of its input and kept next to `getReference()`:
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
  // The control in use inside the part when it leaves a layer for another one
  const handoverRef = useRef<HTMLElement | null>(null);
  const { layer } = useFloatingRoot();

  useIsomorphicLayoutEffect(() => {
    const reference = getReferenceRef.current();
    if (!element || !reference) return;
    const focused = handoverRef.current ?? focusWithin(element);
    handoverRef.current = null;
    const leave = enterLayer(element, layer);
    // Showing a popover focuses an autofocus control in it; keep the one the user is in
    if (focused?.isConnected && element.contains(focused) && focusWithin(element) !== focused) {
      focused.focus({ preventScroll: true });
    }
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
      handoverRef.current = focusWithin(element);
      leave();
      updateRef.current = () => {};
    };
  }, [element, layer]);

  // What the caller renders can move the reference or resize the element without either
  // being observed: a caret that moves as text is typed, a list that gains options.
  useIsomorphicLayoutEffect(() => {
    updateRef.current();
  });

  return { ref: setElement, element };
}

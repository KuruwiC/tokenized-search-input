import {
  autoUpdate,
  computePosition,
  flip,
  offset,
  type ReferenceElement,
  shift,
  size,
} from '@floating-ui/dom';
import { useCallback, useRef, useState } from 'react';
import { type PopoverLayer, useFloatingRoot } from './floating-root';
import { useIsomorphicLayoutEffect } from './use-isomorphic-layout-effect';

/** Marks each floating part with its layer, for styles that differ between the two. */
const POPOVER_LAYER_ATTRIBUTE = 'data-popover-layer';

/** The room kept between a floating part and the edges it may not cross. */
const EDGE_PADDING = 8;

/** The gap between a floating part and its anchor when `--tsi-popover-offset` is unset. */
const DEFAULT_OFFSET = 4;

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
  // Without the Popover API a top-layer part stays fixed to the viewport where it is
  if (layer === 'inline' || !('showPopover' in floating)) return () => {};
  floating.setAttribute('popover', 'manual');
  floating.showPopover();
  return () => {
    if (floating.matches(':popover-open')) floating.hidePopover();
    floating.removeAttribute('popover');
  };
}

/** A whole pixel length, as the stylesheet's registration of the offset resolves it. */
const PIXELS = /^(-?\d*\.?\d+(?:e[+-]?\d+)?)px$/;

/**
 * The stylesheet registers `--tsi-popover-offset` as a `<length>`, so it computes to pixels
 * whatever unit it was set in. Where that registration is unsupported only a pixel value counts.
 */
function offsetOf(floating: HTMLElement): number {
  const value = getComputedStyle(floating).getPropertyValue('--tsi-popover-offset').trim();
  const pixels = PIXELS.exec(value)?.[1];
  return pixels === undefined ? DEFAULT_OFFSET : Number(pixels);
}

/**
 * Keeps a connected floating element placed against `reference` in `layer` until the
 * returned stop is called. Each placement writes only while it is the latest one and the
 * session has not stopped, so a measurement that settles late never overwrites a newer one.
 */
function startPlacement(
  reference: ReferenceElement,
  floating: HTMLElement,
  layer: PopoverLayer
): { update: () => void; stop: () => void } {
  const strategy = layer === 'top-layer' ? 'fixed' : 'absolute';
  // Measured in the layout it is placed in: an inline part must already be out of the flow
  Object.assign(floating.style, { position: strategy, left: '0px', top: '0px' });
  let stopped = false;
  let latest = 0;

  const update = () => {
    const generation = ++latest;
    const current = () => !stopped && generation === latest;
    void computePosition(reference, floating, {
      strategy,
      placement: 'bottom-start',
      middleware: [
        offset(offsetOf(floating)),
        // Only the side flips; shift handles horizontal overflow, so the part never jumps
        // across its anchor
        flip({
          padding: EDGE_PADDING,
          fallbackStrategy: 'bestFit',
          crossAxis: false,
          flipAlignment: false,
        }),
        shift({ padding: EDGE_PADDING }),
        size({
          padding: EDGE_PADDING,
          apply({ availableWidth, availableHeight, elements }) {
            if (!current()) return;
            const { style } = elements.floating;
            style.setProperty('--tsi-popover-available-width', `${Math.max(0, availableWidth)}px`);
            style.setProperty(
              '--tsi-popover-available-height',
              `${Math.max(0, availableHeight)}px`
            );
          },
        }),
      ],
    }).then(({ x, y, placement }) => {
      if (!current()) return;
      Object.assign(floating.style, { left: `${x}px`, top: `${y}px` });
      floating.dataset.placement = placement.split('-')[0];
    });
  };

  const stopUpdates = autoUpdate(reference, floating, update);
  // autoUpdate follows the scrolling ancestors of the reference, not the reference itself,
  // whose own content can scroll an anchor inside it: the editor of a single-line input
  const context = reference instanceof Element ? reference : reference.contextElement;
  context?.addEventListener('scroll', update, { passive: true });
  return {
    update,
    stop: () => {
      stopped = true;
      context?.removeEventListener('scroll', update);
      stopUpdates();
    },
  };
}

export interface FloatingPlacement {
  /** The ref of the floating element. */
  ref: (element: HTMLElement | null) => void;
  element: HTMLElement | null;
  /** Places the part again, for a change the placement does not observe. */
  update: () => void;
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
  // Set while the commit that started a placement, which has just placed the part, runs
  const startedRef = useRef(false);
  // The control in use inside the part when it leaves a layer for another one
  const handoverRef = useRef<HTMLElement | null>(null);
  const { layer } = useFloatingRoot();

  useIsomorphicLayoutEffect(() => {
    const reference = getReferenceRef.current();
    // React can hand over an element that its latest commit has already removed
    if (!element?.isConnected || !reference) return;
    const focused = handoverRef.current ?? focusWithin(element);
    handoverRef.current = null;
    const leave = enterLayer(element, layer);
    // Showing a popover focuses an autofocus control in it; keep the one the user is in
    if (focused?.isConnected && element.contains(focused) && focusWithin(element) !== focused) {
      focused.focus({ preventScroll: true });
    }
    const placement = startPlacement(reference, element, layer);
    updateRef.current = placement.update;
    startedRef.current = true;
    return () => {
      placement.stop();
      handoverRef.current = focusWithin(element);
      leave();
      updateRef.current = () => {};
    };
  }, [element, layer]);

  // What the caller renders can move the reference or resize the element without either
  // being observed: a caret that moves as text is typed, a list that gains options.
  useIsomorphicLayoutEffect(() => {
    if (startedRef.current) {
      startedRef.current = false;
      return;
    }
    updateRef.current();
  });

  const update = useCallback(() => updateRef.current(), []);
  return { ref: setElement, element, update };
}

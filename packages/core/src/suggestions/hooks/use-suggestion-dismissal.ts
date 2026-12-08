import type { Editor } from '@tiptap/core';
import { type RefObject, useCallback } from 'react';
import {
  dispatchDismissSuggestion,
  isSuggestionOpen,
  type SuggestionState,
  suggestionKey,
} from '../../plugins/suggestion';
import { interactionBoundary } from '../interaction-boundary';
import { type DismissReason, useDismissManager } from './use-dismiss-manager';
import type { ValueInputControls } from './use-value-input';

/**
 * Whether Escape closes `layer` as the browser's default action: a modal dialog does, and a
 * popover unless it is a manual one. `layer` is not checked for being open: a layer that holds
 * focus is open.
 */
function closesOnEscape(layer: Element): boolean {
  if (layer instanceof HTMLDialogElement) return layer.matches(':modal');
  return layer.getAttribute('popover') !== 'manual';
}

export function useSuggestionDismissal(
  editor: Editor,
  suggestionState: SuggestionState | undefined,
  containerRef: RefObject<HTMLElement | null>,
  suggestion: HTMLElement | null,
  { getValueInput, focusValueInput }: Pick<ValueInputControls, 'getValueInput' | 'focusValueInput'>
): void {
  const type = suggestionState?.type ?? null;

  const escapeClosesNestedLayer = useCallback(
    (el: Element | null): boolean => {
      const layer = el?.closest('dialog, [popover]');
      const root = suggestion;
      if (!layer || !root || layer === root || !root.contains(layer)) return false;
      return closesOnEscape(layer);
    },
    [suggestion]
  );

  const isInside = useCallback(
    (el: Element | null): boolean => {
      if (!el) return false;
      if (suggestion?.contains(el)) return true;
      if (interactionBoundary(suggestionKey.getState(editor.state)?.type ?? null) === 'container') {
        return containerRef.current?.contains(el) === true;
      }
      return getValueInput()?.contains(el) === true;
    },
    [editor, containerRef, suggestion, getValueInput]
  );

  // The suggestion is read again when the handler runs: it may have changed since the
  // handler was attached, and a focus change only closes one that belongs to a token.
  const dismiss = useCallback(
    (reason: DismissReason): boolean => {
      const current = suggestionKey.getState(editor.state)?.type ?? null;
      if (current === null) return false;
      if (reason === 'focus-outside' && interactionBoundary(current) === 'container') return false;

      // An Escape pressed on a control inside the suggestion would leave focus on nothing
      // once the suggestion is gone: focus goes back to the token's value input first, so that
      // coming back to the token is not a new entry that opens the suggestion again
      if (reason === 'escape' && suggestion?.contains(document.activeElement)) {
        focusValueInput();
      }
      dispatchDismissSuggestion(editor.view);
      return true;
    },
    [editor, suggestion, focusValueInput]
  );

  useDismissManager(
    isSuggestionOpen(suggestionState),
    type,
    isInside,
    escapeClosesNestedLayer,
    dismiss
  );
}

import {
  dispatchDismissSuggestion,
  navigateSuggestion,
  suggestionEntries,
} from '../../../plugins/suggestion';
import { isTokenFocused } from '../guards';
import type { KeyboardCallbacks, KeyboardContext } from '../types';

export function handleArrowDown(ctx: KeyboardContext): boolean {
  const { editor, suggestion } = ctx;

  if (!suggestion) {
    return false;
  }

  const tr = editor.state.tr;
  navigateSuggestion(tr, suggestion, 'down');
  editor.view.dispatch(tr);
  return true;
}

export function handleArrowUp(ctx: KeyboardContext): boolean {
  const { editor, suggestion } = ctx;

  if (!suggestion) {
    return false;
  }

  const tr = editor.state.tr;
  navigateSuggestion(tr, suggestion, 'up');
  editor.view.dispatch(tr);
  return true;
}

/**
 * Handle Enter key for suggestion selection.
 * - If an entry is active (activeIndex >= 0), select it
 * - If none is active (activeIndex === -1), close suggestions without selecting
 * Returns true if handled, false otherwise.
 */
export function handleEnterOnSuggestion(
  ctx: KeyboardContext,
  callbacks: KeyboardCallbacks
): boolean {
  const { editor, suggestion } = ctx;

  if (!suggestion) {
    return false;
  }

  const entry = suggestionEntries(suggestion)[suggestion.activeIndex];
  if (entry?.kind === 'field') {
    callbacks.onFieldSelect(entry.field);
    return true;
  }
  if (entry?.kind === 'custom') {
    callbacks.onCustomSelect(entry.suggestion);
    return true;
  }

  // No entry is active: the first Enter closes the list, the next one submits.
  dispatchDismissSuggestion(editor.view);
  return true;
}

/**
 * Handle Escape key to close suggestions.
 * When a token is focused, ESC handling is delegated to Token.handleKeyDown
 * which implements 2-stage behavior (1st closes suggestions, 2nd exits token).
 */
export function handleEscape(ctx: KeyboardContext): boolean {
  const { editor, suggestion } = ctx;

  // Delegate to Token when focused (Token implements 2-stage ESC behavior)
  if (isTokenFocused(editor)) {
    return false;
  }

  if (!suggestion) {
    return false;
  }

  dispatchDismissSuggestion(editor.view);
  return true;
}

import type { Editor } from '@tiptap/core';
import { useCallback } from 'react';
import { suggestionKey } from '../../plugins/suggestion';
import { findValueInput } from '../../utils/dom-focus';
import { findTokenById } from '../../utils/find-token';

/**
 * The value input of the token the suggestion is anchored to, which is where a value,
 * date or datetime suggestion is operated from. Null when the suggestion belongs to the
 * typed text rather than a token. Read from the current state: positions and elements
 * change under a suggestion that stays open.
 */
function findSuggestionValueInput(editor: Editor): HTMLInputElement | null {
  const anchor = suggestionKey.getState(editor.state)?.anchor ?? null;
  if (anchor === null || !('tokenId' in anchor)) return null;
  return findTokenValueInput(editor, anchor.tokenId);
}

/** The value input of the token `tokenId`, while its view is in the document. */
export function findTokenValueInput(editor: Editor, tokenId: string): HTMLInputElement | null {
  const found = findTokenById(editor.state.doc, tokenId);
  if (!found) return null;
  const dom = editor.view.nodeDOM(found.pos);
  return dom instanceof HTMLElement ? findValueInput(dom) : null;
}

/**
 * The value input of the token a suggestion belongs to, and ways to give it focus again, for
 * instance after a picker control took it: `focusValueInput` at once, `restoreFocus` on the
 * next frame.
 */
export interface ValueInputControls {
  getValueInput: () => HTMLInputElement | null;
  focusValueInput: () => void;
  restoreFocus: () => void;
}

export function useValueInput(editor: Editor): ValueInputControls {
  const getValueInput = useCallback(() => findSuggestionValueInput(editor), [editor]);

  const focusValueInput = useCallback(() => {
    const input = getValueInput();
    if (!input) return;
    input.focus();
    const end = input.value.length;
    input.setSelectionRange(end, end);
    // Show the caret at the end, and the input itself on a narrow viewport
    input.scrollLeft = input.scrollWidth;
    input.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [getValueInput]);

  const restoreFocus = useCallback(() => {
    requestAnimationFrame(focusValueInput);
  }, [focusValueInput]);

  return { getValueInput, focusValueInput, restoreFocus };
}

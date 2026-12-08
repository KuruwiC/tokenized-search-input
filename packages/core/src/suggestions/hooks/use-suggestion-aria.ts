import type { Editor } from '@tiptap/core';
import { useRef } from 'react';
import { useIsomorphicLayoutEffect } from '../../hooks/use-isomorphic-layout-effect';
import { isPickerType, isTokenSuggestionType, type SuggestionType } from '../../plugins/suggestion';
import { findTokenValueInput } from './use-value-input';

interface SuggestionAriaOptions {
  /** Whether the overlay shows a popup in this commit; nothing else opens the combobox. */
  isOpen: boolean;
  type: SuggestionType | null;
  /** The token the suggestion belongs to, whose value input then holds the relationships. */
  tokenId: string | null;
  activeIndex: number;
  listboxId: string;
  optionIdPrefix: string;
}

interface ComboboxRelations {
  isOpen: boolean;
  popup: 'listbox' | 'dialog';
  controls: string;
  activeDescendant: string | undefined;
}

function write(element: HTMLElement, relations: ComboboxRelations): void {
  element.setAttribute('aria-haspopup', relations.popup);
  element.setAttribute('aria-expanded', relations.isOpen ? 'true' : 'false');
  const set = (name: string, value: string | undefined) => {
    if (value === undefined) element.removeAttribute(name);
    else element.setAttribute(name, value);
  };
  set('aria-controls', relations.isOpen ? relations.controls : undefined);
  set('aria-activedescendant', relations.isOpen ? relations.activeDescendant : undefined);
}

/**
 * The only writer of `aria-haspopup`, `aria-expanded`, `aria-controls` and
 * `aria-activedescendant` for the suggestion lists, on the element that holds focus: the
 * editor while the text is typed, the value input of the token while a value or a picker
 * is shown. That input is a combobox for as long as its popup is shown, and the editor then
 * reads as closed. The overlay calls this with the same answer it renders from, so the
 * relationships are written after the popup they name is in the document.
 */
export function useSuggestionAria(
  editor: Editor,
  { isOpen, type, tokenId, activeIndex, listboxId, optionIdPrefix }: SuggestionAriaOptions
): void {
  const ownedInput = useRef<HTMLInputElement | null>(null);

  const release = () => {
    const input = ownedInput.current;
    if (!input) return;
    for (const name of [
      'role',
      'aria-haspopup',
      'aria-expanded',
      'aria-controls',
      'aria-activedescendant',
    ]) {
      input.removeAttribute(name);
    }
    ownedInput.current = null;
  };

  useIsomorphicLayoutEffect(() => {
    // A destroyed editor has no view; useEditor re-renders with a fresh one.
    if (editor.isDestroyed) return;

    const popup = isPickerType(type) ? 'dialog' : 'listbox';
    const relations: ComboboxRelations = {
      isOpen,
      popup,
      controls: listboxId,
      activeDescendant:
        popup === 'listbox' && activeIndex >= 0 ? `${optionIdPrefix}-${activeIndex}` : undefined,
    };

    const belongsToToken = isOpen && tokenId !== null && isTokenSuggestionType(type);
    const input = belongsToToken ? findTokenValueInput(editor, tokenId) : null;
    if (ownedInput.current !== input) release();

    if (input) {
      ownedInput.current = input;
      input.setAttribute('role', 'combobox');
      write(input, relations);
      write(editor.view.dom, { ...relations, isOpen: false });
    } else {
      write(editor.view.dom, relations);
    }
  }, [editor, isOpen, type, tokenId, activeIndex, listboxId, optionIdPrefix]);

  useIsomorphicLayoutEffect(() => release, []);
}

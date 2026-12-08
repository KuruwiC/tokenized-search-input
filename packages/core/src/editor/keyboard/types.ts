import type { Editor } from '@tiptap/core';
import type { SuggestionState } from '../../plugins/suggestion';
import type { CustomSuggestion, FieldDefinition } from '../../types';

export interface KeyboardContext {
  editor: Editor;
  /** The suggestion the input shows, or null when it shows none. */
  suggestion: SuggestionState | null;
}

export interface KeyboardCallbacks {
  onFieldSelect: (field: FieldDefinition) => void;
  onCustomSelect: (suggestion: CustomSuggestion) => void;
}

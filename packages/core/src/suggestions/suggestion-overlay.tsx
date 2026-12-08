import type { VirtualElement } from '@floating-ui/dom';
import type { Editor } from '@tiptap/core';
import { useCallback, useEffect, useRef } from 'react';
import { getEditorContext } from '../extensions/editor-context';
import { useFloatingRoot } from '../hooks/floating-root';
import { useEditorContextUpdate } from '../hooks/use-editor-context-update';
import { useEditorSelector } from '../hooks/use-editor-selector';
import { useFloatingPlacement } from '../hooks/use-floating-placement';
import { usePluginState } from '../hooks/use-plugin-state';
import type { DateTimeValue } from '../pickers/date-time-value';
import {
  dispatchCloseSuggestion,
  isPickerType,
  isSuggestionOpen,
  resolveAnchorPos,
  suggestionKey,
  updateSuggestionActiveIndex,
} from '../plugins/suggestion';
import type { CustomSuggestion, FieldDefinition } from '../types';
import { cn } from '../utils/cn';
import { useDatePickerState } from './hooks/use-date-picker-state';
import { useSuggestionDismissal } from './hooks/use-suggestion-dismissal';
import { useValueInput } from './hooks/use-value-input';
import { renderSuggestionContent } from './suggestion-content';

export interface SuggestionOverlayProps {
  editor: Editor;
  onFieldSelect: (field: FieldDefinition) => void;
  onValueSelect: (value: string) => void;
  onCustomSelect?: (suggestion: CustomSuggestion) => void;
  onDateChange?: (value: DateTimeValue | null, fieldKey: string) => void;
  onDateClose?: () => void;
  onCustomLoadMore?: () => void;
  /** Stable ids shared by the combobox and its active options. */
  listboxId: string;
  optionIdPrefix: string;
}

/**
 * The box the suggestion is placed against: the container's top and bottom, so the
 * suggestion clears the whole input however tall it is, at the left of the anchor.
 */
function anchorReference(
  editor: Editor,
  container: HTMLElement,
  getAnchorPos: () => number | null
): VirtualElement {
  return {
    contextElement: editor.view.dom,
    getBoundingClientRect: () => {
      const box = container.getBoundingClientRect();
      const pos = getAnchorPos();
      let left = box.left;
      if (pos !== null) {
        try {
          left = editor.view.coordsAtPos(pos).left;
        } catch {
          // A position the document no longer has keeps the suggestion at the container's start
        }
      }
      return DOMRect.fromRect({ x: left, y: box.top, width: 0, height: box.height });
    },
  };
}

/**
 * Places the open suggestion under its anchor and renders it. What a picker shows, how the
 * suggestion closes and where it goes are the business of the hooks it calls.
 */
export const SuggestionOverlay: React.FC<SuggestionOverlayProps> = ({
  editor,
  onFieldSelect,
  onValueSelect,
  onCustomSelect,
  onDateChange,
  onDateClose,
  onCustomLoadMore,
  listboxId,
  optionIdPrefix,
}) => {
  const suggestionState = usePluginState(editor, suggestionKey);
  useEditorContextUpdate(editor);
  const { fields, classNames, renderDatePicker, renderDateTimePicker, paginationLabels } =
    getEditorContext(editor);
  const type = suggestionState?.type ?? null;
  const isPicker = isPickerType(type);

  const anchorPos = useEditorSelector(editor, (state) =>
    resolveAnchorPos(state.doc, suggestionKey.getState(state)?.anchor ?? null)
  );
  const { containerRef } = useFloatingRoot();
  const anchorPosRef = useRef(anchorPos);
  anchorPosRef.current = anchorPos;
  const placement = useFloatingPlacement(() => {
    const container = containerRef.current;
    return container ? anchorReference(editor, container, () => anchorPosRef.current) : null;
  });
  // The suggestion hangs from the box of the container, which can grow without the editor
  // that the placement observes changing: padding or a border set while it is open
  const { element: floating, update } = placement;
  useEffect(() => {
    const container = containerRef.current;
    if (!floating || !container || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(container, { box: 'border-box' });
    return () => observer.disconnect();
  }, [floating, containerRef, update]);
  const valueInput = useValueInput(editor);
  const { restoreFocus } = valueInput;
  useSuggestionDismissal(editor, suggestionState, containerRef, placement.element, valueInput);
  const datePicker = useDatePickerState(editor, suggestionState, onDateChange);

  useEffect(() => {
    if (!editor.isEditable && !editor.isDestroyed && isSuggestionOpen(suggestionState)) {
      dispatchCloseSuggestion(editor.view);
    }
  }, [editor, editor.isEditable, suggestionState]);

  const handleActiveChange = useCallback(
    (index: number) => {
      const tr = editor.state.tr;
      updateSuggestionActiveIndex(tr, index);
      editor.view.dispatch(tr);
    },
    [editor]
  );

  const handleDateClose = useCallback(() => {
    onDateClose?.();
    restoreFocus();
  }, [onDateClose, restoreFocus]);

  if (!editor.isEditable || !isSuggestionOpen(suggestionState)) {
    return null;
  }

  const { items, customItems, custom, activeIndex, query, fieldKey, dateValue, customDisplayMode } =
    suggestionState;
  if ((type === 'custom' || type === 'fieldWithCustom') && !onCustomSelect) return null;
  if (isPicker && !fields.some((field) => field.key === fieldKey)) return null;

  const content = renderSuggestionContent({
    type,
    items,
    customItems,
    activeIndex,
    query,
    fieldKey,
    dateValue,
    customDisplayMode,
    fields,
    classNames,
    onFieldSelect,
    onValueSelect,
    onCustomSelect,
    onActiveChange: handleActiveChange,
    customHasMore: custom.hasMore,
    customIsLoadingMore: custom.isLoadingMore,
    onCustomLoadMore,
    paginationLabels,
    listboxId,
    optionIdPrefix,
    syncedValue: datePicker.syncedValue,
    renderDatePicker,
    renderDateTimePicker,
    onDateChange: datePicker.onDateChange,
    onDateClose: handleDateClose,
    restoreFocus,
    isUTC: datePicker.isUTC,
    onUTCChange: datePicker.onUTCChange,
    includeTime: datePicker.includeTime,
    onIncludeTimeChange: datePicker.onIncludeTimeChange,
  });
  if (!content) return null;

  return (
    <div
      ref={placement.ref}
      data-suggestion-root
      className={cn(
        'tsi-popover',
        isPicker ? 'tsi-dropdown--date' : 'tsi-dropdown',
        classNames?.dropdown
      )}
      // A list names its own listbox; a picker is a dialog the combobox points at
      role={isPicker ? 'dialog' : undefined}
      id={isPicker ? listboxId : undefined}
    >
      {content}
    </div>
  );
};

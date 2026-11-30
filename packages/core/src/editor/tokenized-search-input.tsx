import { EditorContent } from '@tiptap/react';
import { forwardRef, useCallback, useId, useMemo, useRef } from 'react';
import {
  DEFAULT_POPOVER_LAYER,
  type FloatingRoot,
  FloatingRootContext,
} from '../hooks/floating-root';
import { useDevWarnings } from '../hooks/use-dev-warnings';
import { SuggestionOverlay } from '../suggestions/suggestion-overlay';
import type { QuerySnapshot } from '../types';
import { cn } from '../utils/cn';
import { ClearButton } from './clear-button';
import { useCustomSuggestions } from './hooks/use-custom-suggestions';
import { useEditorConfig } from './hooks/use-editor-config';
import { useEditorConfigSync } from './hooks/use-editor-config-sync';
import { useEditorSetup } from './hooks/use-editor-setup';
import { useFieldSuggestions } from './hooks/use-field-suggestions';
import { useFocusWiring } from './hooks/use-focus-wiring';
import { useSingleLineScroll } from './hooks/use-single-line-scroll';
import { useSuggestionHandlers } from './hooks/use-suggestion-handlers';
import { useSuggestionScheduling } from './hooks/use-suggestion-scheduling';
import {
  useRunHeldHandleCalls,
  useTokenizedSearchInputRef,
} from './hooks/use-tokenized-search-input-ref';
import { SuggestionAria } from './suggestion-aria';
import type {
  TokenizedSearchInputProps,
  TokenizedSearchInputRef,
} from './tokenized-search-input.types';

export const TokenizedSearchInput = forwardRef<TokenizedSearchInputRef, TokenizedSearchInputProps>(
  function TokenizedSearchInputImpl(props, ref) {
    const {
      fields,
      defaultValue,
      onChange,
      onSubmit,
      onTokensChange,
      onBlur,
      onFocus,
      onClear,
      placeholder = 'Search...',
      disabled = false,
      clearable = false,
      className,
      classNames,
      singleLine = false,
      expandOnFocus = false,
      popoverLayer = DEFAULT_POPOVER_LAYER,
      suggestions,
      initialDelimiter,
      immediatelyRender = true,
      startAdornment,
      endAdornment,
    } = props;
    // Both show one line: singleLine always, expandOnFocus while collapsed
    const oneLine = singleLine || expandOnFocus;

    const config = useEditorConfig(props);
    const containerRef = useRef<HTMLDivElement>(null);
    const floatingRoot = useMemo<FloatingRoot>(
      () => ({ containerRef, layer: popoverLayer }),
      [popoverLayer]
    );
    const instanceId = useId().replace(/:/g, '');
    const suggestionListId = `tsi-suggestions-${instanceId}`;
    const suggestionOptionIdPrefix = `tsi-suggestion-option-${instanceId}`;

    useDevWarnings({ fields, initialDelimiter, defaultValue });

    const { editor, isEmpty } = useEditorSetup({
      config,
      initialDelimiter,
      defaultValue,
      disabled,
      immediatelyRender,
      onChange,
      onTokensChange,
    });

    const { handleFieldSelect, updateSuggestions } = useFieldSuggestions(editor, {
      matcher: suggestions?.field?.matcher,
    });
    const {
      handleCustomSelect,
      updateCustomSuggestions,
      loadMore: onCustomLoadMore,
    } = useCustomSuggestions(editor, suggestions?.custom);
    const { handleValueSelect, handleDateChange, handleDateClose } = useSuggestionHandlers({
      editor,
      updateSuggestions,
    });

    const handleSubmit = useCallback((snapshot: QuerySnapshot) => onSubmit?.(snapshot), [onSubmit]);
    const handleClear = useCallback(() => onClear?.(), [onClear]);
    const heldCalls = useTokenizedSearchInputRef(ref, editor);
    useEditorConfigSync(editor, config, {
      onFieldSelect: handleFieldSelect,
      onValueSelect: handleValueSelect,
      onCustomSelect: handleCustomSelect,
      onSubmit: handleSubmit,
      onClear: handleClear,
    });

    useFocusWiring({
      editor,
      containerRef,
      onFocus,
      onBlur,
      updateSuggestions,
      updateCustomSuggestions,
    });
    useSuggestionScheduling({
      editor,
      updateSuggestions,
      updateCustomSuggestions,
    });
    useSingleLineScroll({ editor, containerRef, enabled: oneLine });
    useRunHeldHandleCalls(editor, heldCalls);

    const containerElement = (
      <div
        ref={containerRef}
        data-popover-layer={popoverLayer}
        aria-disabled={disabled || undefined}
        className={cn(
          'tsi-container',
          expandOnFocus && 'tsi-container--expand-on-focus',
          clearable && oneLine && 'tsi-container--clearable',
          oneLine && 'tsi-container--flex',
          startAdornment && 'tsi-container--has-start-adornment',
          endAdornment && 'tsi-container--has-end-adornment',
          classNames?.container
        )}
      >
        {startAdornment && (
          <div className={cn('tsi-adornment', 'tsi-adornment--start', classNames?.startAdornment)}>
            {startAdornment}
          </div>
        )}

        <EditorContent
          editor={editor}
          className={cn(
            'tsi-input',
            // A collapsed expandOnFocus input is the one-line presentation; opening it adds
            // the multi-line rules of tsi-input--expand-on-focus on top
            oneLine && 'tsi-input--single-line',
            expandOnFocus && 'tsi-input--expand-on-focus',
            oneLine ? 'tsi-input--flex-child' : 'tsi-input--full-width',
            clearable && !oneLine ? 'tsi-input--clear-pad' : '',
            disabled ? 'tsi-input--disabled' : '',
            classNames?.input
          )}
        />

        {(clearable || endAdornment) && (
          <div className="tsi-end-controls">
            {clearable && (
              <ClearButton
                onClick={() => editor?.commands.clear()}
                visible={!isEmpty}
                disabled={disabled}
                className={classNames?.clearButton}
                inline={oneLine}
              />
            )}

            {clearable && endAdornment && !isEmpty && (
              <div className="tsi-adornment-separator" aria-hidden="true" />
            )}

            {endAdornment && (
              <div className={cn('tsi-adornment', 'tsi-adornment--end', classNames?.endAdornment)}>
                {endAdornment}
              </div>
            )}
          </div>
        )}

        {isEmpty && (
          <div className={cn('tsi-placeholder', classNames?.placeholder)} aria-hidden="true">
            {placeholder}
          </div>
        )}

        {editor && (
          <SuggestionAria
            editor={editor}
            listboxId={suggestionListId}
            optionIdPrefix={suggestionOptionIdPrefix}
          />
        )}

        {editor && (
          <SuggestionOverlay
            editor={editor}
            onFieldSelect={handleFieldSelect}
            onValueSelect={handleValueSelect}
            onCustomSelect={handleCustomSelect}
            onDateChange={handleDateChange}
            onDateClose={handleDateClose}
            onCustomLoadMore={onCustomLoadMore}
            listboxId={suggestionListId}
            optionIdPrefix={suggestionOptionIdPrefix}
          />
        )}
      </div>
    );

    // The root element is the same in every mode and carries className and
    // classNames.root. With expandOnFocus the container leaves the flow on focus, so
    // the root also reserves its collapsed height to keep the layout from shifting.
    return (
      <div
        className={cn(
          'tsi-root',
          expandOnFocus && 'tsi-root--expand-on-focus',
          classNames?.root,
          className
        )}
      >
        <FloatingRootContext.Provider value={floatingRoot}>
          {containerElement}
        </FloatingRootContext.Provider>
      </div>
    );
  }
);

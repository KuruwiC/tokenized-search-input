import type { Editor } from '@tiptap/core';
import type { ReactNode } from 'react';
import type { PopoverLayer } from '../hooks/use-floating-placement';
import type {
  ClassNames,
  FieldDefinition,
  FreeTextMode,
  LabelsConfig,
  Operator,
  PickersConfig,
  QuerySnapshot,
  SerializationConfig,
  SuggestionsConfig,
  UnknownFieldTemplate,
  ValidationConfig,
} from '../types';

export interface TokenizedSearchInputProps {
  /** Field definitions for tokenization */
  fields: FieldDefinition[];
  /**
   * Initial query value, read once at mount. Later changes are ignored (a
   * development warning is logged); use `ref.setValue()` to change the value.
   * `defaultValue` and `ref.setValue()` are the only ways to provide a query.
   */
  defaultValue?: string;
  /**
   * Called when the query content changes.
   * Provides a snapshot with parsed tokens and serialized text.
   */
  onChange?: (snapshot: QuerySnapshot) => void;
  /**
   * Called when the user submits the query (e.g., pressing Enter).
   * Provides a snapshot with parsed tokens and serialized text.
   */
  onSubmit?: (snapshot: QuerySnapshot) => void;
  /**
   * Called when non-focused tokens change.
   * Fires when tokens are created, updated, or deleted, excluding the currently focused token.
   * Provides a full snapshot for easy state synchronization.
   */
  onTokensChange?: (snapshot: QuerySnapshot) => void;
  /**
   * Called when the editor loses focus.
   * Provides a snapshot with parsed tokens and serialized text.
   */
  onBlur?: (snapshot: QuerySnapshot) => void;
  /**
   * Called when the editor gains focus.
   * Provides a snapshot with parsed tokens and serialized text.
   */
  onFocus?: (snapshot: QuerySnapshot) => void;
  /**
   * Called when the clear button is clicked.
   */
  onClear?: () => void;
  /** Placeholder text when input is empty */
  placeholder?: string;
  /** Disable the input */
  disabled?: boolean;
  /** How free text (non-tokenized) input is handled */
  freeTextMode?: FreeTextMode;
  /**
   * Show clear button to remove all content.
   * @default false
   */
  clearable?: boolean;
  /**
   * Custom class name for the root container element.
   * Merged with classNames.root if both are provided.
   */
  className?: string;
  /** Custom class names for styling component parts */
  classNames?: ClassNames;
  /**
   * Display mode for the input layout.
   * - false (default): Tokens wrap to multiple lines
   * - true: Single line with horizontal scroll, no wrapping
   * @default false
   */
  singleLine?: boolean;
  /**
   * When true, the input collapses to single-line horizontal scroll when unfocused,
   * and expands to multi-line (max 4 lines) overlay when focused.
   * The expanded state overlays content below without pushing layout.
   * When both singleLine and expandOnFocus are true, expandOnFocus takes priority.
   * @default false
   */
  expandOnFocus?: boolean;
  /**
   * Where the suggestion lists, the date pickers and the dropdowns of a token are drawn.
   * - `'top-layer'` (default): above the whole page, so no ancestor of the input clips them,
   *   including one with `overflow: hidden` or a `transform`. They flip above the input when
   *   there is no room below and stay inside the viewport.
   * - `'inline'`: in the layout of the input's container, stacked by `--tsi-z-dropdown`, so
   *   an ancestor that clips its overflow clips them as well. They flip and shift to stay
   *   inside the ancestors that clip them.
   *
   * Either way they stay inside the container in the DOM, so they inherit its theme and
   * CSS variables and match selectors scoped to it.
   * @default 'top-layer'
   */
  popoverLayer?: PopoverLayer;

  // Configuration props (grouped)

  /** Suggestions configuration */
  suggestions?: SuggestionsConfig;
  /** Validation configuration */
  validation?: ValidationConfig;
  /**
   * Allows field keys that are not defined in `fields` to be tokenized.
   * Passing this prop is what turns the feature on; the template shapes the
   * field resolved for every unknown key. `operators` defaults to all default
   * operators and its first entry is the operator used for `field:value`.
   * When omitted, unknown keys stay plain text.
   */
  unknownFields?: UnknownFieldTemplate;
  /** Serialization configuration (clipboard) */
  serialization?: SerializationConfig;
  /**
   * Initial delimiter character used to separate field, operator, and value in tokens.
   * Format: `field{delimiter}operator{delimiter}value` (e.g., with ':': `status:is:active`)
   *
   * **Frozen after mount** - this value cannot be changed after initialization.
   *
   * @default ':'
   */
  initialDelimiter?: string;
  /** Labels configuration (i18n) */
  labels?: LabelsConfig;
  /** Custom pickers configuration */
  pickers?: PickersConfig;
  /**
   * Whether to render the editor immediately on mount.
   * Set to `false` for SSR environments (e.g., Next.js App Router) to prevent hydration mismatches.
   * @default true
   */
  immediatelyRender?: boolean;

  /**
   * Element to render at the start of the input.
   * Commonly used for a search icon.
   * For interactive elements, wrap in a button with proper aria-label.
   * Mark purely decorative content with `aria-hidden="true"` on that content.
   */
  startAdornment?: React.ReactNode;

  /**
   * Element to render at the end of the input (before clear button if enabled).
   * Can be used for action buttons like submit or voice search.
   * For interactive elements, wrap in a button with proper aria-label.
   * Mark purely decorative content with `aria-hidden="true"` on that content.
   */
  endAdornment?: React.ReactNode;
}

/** Changes `updateToken` applies to a filter token. Omitted members are left unchanged. */
export interface TokenPatch {
  operator?: Operator;
  /** The token's internal value (for enum fields, the value rather than its label). */
  value?: string;
}

/**
 * Display data `setTokenDisplay` applies to a filter token. Omitted members are
 * left unchanged; `null` clears a member.
 */
export interface TokenDisplay {
  displayValue?: string | null;
  startContent?: ReactNode;
  endContent?: ReactNode;
}

export interface TokenizedSearchInputRef {
  /**
   * Set the input value programmatically.
   *
   * Together with `defaultValue` this is the only way to provide a query. The
   * component does not follow later changes to `defaultValue`.
   */
  setValue: (value: string) => void;
  /** Get the current serialized query string */
  getValue: () => string;
  /**
   * Get a snapshot of the current query state.
   * Includes parsed tokens with stable IDs and serialized text.
   */
  getSnapshot: () => QuerySnapshot;
  /** Focus the input */
  focus: () => void;
  /** Clear all content. Like `setValue`, this discards the display data of every token. */
  clear: () => void;
  /** Trigger submit programmatically */
  submit: () => void;
  /**
   * Change the operator and/or value of the filter token with the given id
   * (ids come from `getSnapshot`). The change is an ordinary edit: it fires
   * `onChange` and can be undone. Unknown ids are ignored.
   */
  updateToken: (id: string, patch: TokenPatch) => void;
  /** Remove the token with the given id. Unknown ids are ignored. */
  deleteToken: (id: string) => void;
  /**
   * Set the display value and surrounding content of the filter token with the
   * given id without changing the query or firing `onChange`. Display data is not
   * part of the document or the undo history: it stays with the token id while the
   * editor lives and applies while the token keeps the key and value it had when the
   * display was set, so a token whose edit or removal is undone shows it again.
   * `setValue` and `clear` discard it. Unknown ids are ignored.
   */
  setTokenDisplay: (id: string, display: TokenDisplay) => void;
  /**
   * Escape hatch to the underlying TipTap editor, or `null` before it exists.
   *
   * Intended for reading and debugging. The editor's internals are outside
   * semver, and writing through it directly (raw node attribute changes or
   * `setContent`) is unsupported: it bypasses the undo history policy of token
   * edits and the per-token state keyed by token id. Use `setValue`, `clear`,
   * `updateToken`, `deleteToken` and `setTokenDisplay` to change content.
   */
  getEditor: () => Editor | null;
}

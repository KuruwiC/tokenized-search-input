import type { ReactNode } from 'react';
import type { DateTimeValue } from '../pickers/date-time-value';
import type { Operator, OperatorLabels } from './operators';

/**
 * An array type that requires at least one element.
 * Use this to enforce non-empty arrays at compile time.
 *
 * @example
 * const valid: AtLeastOne<string> = ['a', 'b']; // OK
 * const invalid: AtLeastOne<string> = []; // Type error
 *
 * // For dynamic arrays from API:
 * if (apiData.length === 0) throw new Error('Array must not be empty');
 * const nonEmpty = apiData as AtLeastOne<string>;
 */
export type AtLeastOne<T> = readonly [T, ...T[]];

export interface EnumValueWithLabel {
  value: string;
  label: string;
  /** Icon to display before the label. */
  icon?: ReactNode;
}

export type EnumValue = string | EnumValueWithLabel;

export type FieldType = 'string' | 'date' | 'datetime' | 'enum';

/**
 * Token label display mode.
 * - 'auto': Show icon (if any) + text label (default)
 * - 'icon-only': Show icon only. IMPORTANT: If no icon is set, falls back to showing
 *   text label to prevent blank tokens.
 * - 'hidden': Hide entire label block
 */
export type TokenLabelDisplay = 'auto' | 'icon-only' | 'hidden';

interface BaseFieldDefinition {
  key: string;
  label: string;
  category?: string;
  /**
   * Operators available for this field.
   * At least one operator is required.
   * Use DefaultOperator for built-in operators with autocompletion.
   * Custom operators (string) are also supported.
   */
  operators: AtLeastOne<Operator>;
  allowSpaces?: boolean;
  validate?: (value: string) => boolean | string;
  icon?: ReactNode;
  hint?: ReactNode;
  operatorLabels?: OperatorLabels;
  /**
   * Token label display mode.
   * - 'auto': Show icon (if any) + text label (default)
   * - 'icon-only': Show icon only (requires icon, falls back to label if no icon)
   * - 'hidden': Hide entire label block
   */
  tokenLabelDisplay?: TokenLabelDisplay;
  /**
   * Hide the operator display when there is only a single operator.
   * This option is ignored when multiple operators are available
   * (operator must remain visible for user interaction).
   * @default false
   */
  hideSingleOperator?: boolean;
  /**
   * Make tokens immutable (only deletable via X button or 2-stage Backspace).
   *
   * A token of this field has no editable value once it holds one. Typing "fieldKey:"
   * starts an editable token, as for any field, so the user can enter the value; it
   * becomes immutable when the user leaves it with a value, and is removed when they
   * leave it empty. A token created with its value (from a query, a paste, `value` or
   * `defaultValue`) is immutable from the start.
   *
   * @default false
   */
  immutable?: boolean;
  /**
   * Per-rule overrides for this field.
   * @example
   * validation: {
   *   'unique-key': false,  // Disable uniqueness for this field
   * }
   */
  validation?: Record<string, false>;
}

/**
 * Generic matcher function that returns a match score for a single target.
 *
 * Score values:
 * - 0: No match
 * - Greater than 0 and less than 1: Partial match (higher = better)
 * - 1: Exact match
 *
 * When multiple items have the same score, array order takes precedence.
 *
 * @example
 * // Custom matcher
 * const myMatcher: Matcher = (input, target) => {
 *   if (input === target) return 1;
 *   if (target.toLowerCase().includes(input.toLowerCase())) return 0.5;
 *   return 0;
 * };
 *
 * // Using built-in matchers
 * import { matchers } from '@kuruwic/tokenized-search-input/utils';
 * const field = { suggestionMatcher: matchers.fuzzy };
 */
export type Matcher = (input: string, target: string) => number;

/**
 * Context provided to enum value resolver functions.
 */
export interface EnumResolverContext {
  /** User input to match against */
  query: string;
  /** The enum option being tested */
  option: {
    value: string;
    label: string;
  };
}

/**
 * Resolver function for converting user input to internal enum value.
 * Returns the resolved value if matched, or null to continue searching.
 * It is not consulted for input equal to an option's value: that input always
 * resolves to that option. Otherwise it is called for each option in order.
 *
 * @example
 * // Custom resolver: match by first character only
 * const myResolver: EnumValueResolver = (ctx) => {
 *   if (ctx.query[0]?.toLowerCase() === ctx.option.value[0]?.toLowerCase()) {
 *     return ctx.option.value;
 *   }
 *   return null;
 * };
 *
 * // Using built-in resolvers
 * import { enumResolvers } from '@kuruwic/tokenized-search-input/utils';
 * const field = { valueResolver: enumResolvers.exact };
 */
export type EnumValueResolver = (ctx: EnumResolverContext) => string | null;

/**
 * Context provided to label resolver functions.
 */
export interface LabelResolverContext {
  /** User input to match against */
  query: string;
  /** The field being tested */
  field: {
    key: string;
    label: string;
  };
}

/**
 * Resolver function for converting user input to field key.
 * Returns the resolved key if matched, or null to continue searching.
 * It is called for each field in order, except that a field whose key equals the
 * input is called first.
 *
 * @example
 * // Custom resolver: match by key prefix
 * const myResolver: LabelResolver = (ctx) => {
 *   if (ctx.field.key.startsWith(ctx.query.toLowerCase())) {
 *     return ctx.field.key;
 *   }
 *   return null;
 * };
 *
 * // Using built-in resolvers
 * import { labelResolvers, resolveLabel } from '@kuruwic/tokenized-search-input/utils';
 * resolveLabel(fields, 'Status', { resolver: labelResolvers.exact });
 */
export type LabelResolver = (ctx: LabelResolverContext) => string | null;

export interface EnumFieldDefinition extends BaseFieldDefinition {
  type: 'enum';
  /**
   * Enum values for the field.
   *
   * Optional when using custom suggestions with `displayMode: 'replace'`,
   * since the custom suggestion provides all display information via
   * `displayValue`, `startContent`, and `endContent`.
   *
   * Required for static enum fields that rely on built-in value suggestions.
   */
  enumValues?: AtLeastOne<EnumValue>;
  /**
   * Matcher function for filtering suggestions while user types.
   * Use built-in matchers from `matchers` or provide a custom function.
   * @default matchers.fuzzy
   */
  suggestionMatcher?: Matcher;
  /**
   * Resolver function for converting user input to internal enum value.
   * Use built-in resolvers from `enumResolvers` or provide a custom function.
   * @default enumResolvers.caseInsensitive
   */
  valueResolver?: EnumValueResolver;
}

export interface DateFormatConfig {
  /**
   * Reads user input into a `DateTimeValue`.
   * Use this to support custom input formats (e.g., "Jan 15", "2024/1/15", Unix timestamps).
   * A date field keeps only the `date` of what is returned.
   *
   * @param input - Raw user input string
   * @returns The parsed value, or null if the input is invalid
   *
   * @example
   * // Support Unix timestamp input
   * parse: (input) => {
   *   const ts = Number(input);
   *   if (Number.isNaN(ts)) return null;
   *   return fromInstant(new Date(ts), 'Z');
   * }
   */
  parse?: (input: string) => DateTimeValue | null;

  /**
   * Converts a parsed value to the display string for UI.
   *
   * @param value - The value read from the token
   * @returns Human-readable display string
   *
   * @example
   * // Display as "January 15, 2024"
   * format: (value) => format(parseISO(value.date), 'MMMM d, yyyy')
   */
  format?: (value: DateTimeValue) => string;
}

export interface DateTimeFormatConfig extends DateFormatConfig {
  // Inherits parse/format from DateFormatConfig
}

export interface DateFieldDefinition extends BaseFieldDefinition {
  type: 'date';
  formatConfig?: DateFormatConfig;
  /** Earliest selectable day. Days are compared, so a time in the value does not matter. */
  minDate?: Date | string;
  /** Latest selectable day. Days are compared, so a time in the value does not matter. */
  maxDate?: Date | string;
  disabledDates?: (date: Date) => boolean;
  /**
   * Replaces the default picker. `null` gives the field no picker: its value is typed, and
   * the value input is not exposed as a combobox with a popup. A function always opens the
   * picker popover, even when it returns nothing.
   */
  renderPicker?: ((props: DatePickerRenderProps) => ReactNode) | null;
  /**
   * What the picker's close button shows (default: a check icon). Text in the label names
   * the button for assistive technology; a label without text is named "Close".
   */
  closeButtonLabel?: ReactNode;
}

export interface DateTimeFieldDefinition extends BaseFieldDefinition {
  type: 'datetime';
  formatConfig?: DateTimeFormatConfig;
  /** Earliest selectable day. Days are compared, so a time in the value does not matter. */
  minDate?: Date | string;
  /** Latest selectable day. Days are compared, so a time in the value does not matter. */
  maxDate?: Date | string;
  disabledDates?: (date: Date) => boolean;
  /**
   * Replaces the default picker. `null` gives the field no picker: its value is typed, and
   * the value input is not exposed as a combobox with a popup. A function always opens the
   * picker popover, even when it returns nothing.
   */
  renderPicker?: ((props: DateTimePickerRenderProps) => ReactNode) | null;
  /**
   * What the picker's close button shows (default: a check icon). Text in the label names
   * the button for assistive technology; a label without text is named "Close".
   */
  closeButtonLabel?: ReactNode;
  /**
   * Whether time component is required for this datetime field.
   * - false (default): Time is optional. Users can select date-only or date+time.
   * - true: Time is required. Date-only values are normalized to datetime format.
   * @default false
   */
  timeRequired?: boolean;
}

export interface SimpleFieldDefinition extends BaseFieldDefinition {
  type: 'string';
}

/**
 * Template applied to every field key that is not defined in `fields`.
 * Passing the template to `unknownFields` is what allows unknown keys to be
 * tokenized; the library resolves each unknown key to a `SimpleFieldDefinition`
 * built from this template.
 */
export type UnknownFieldTemplate = Partial<
  Pick<
    BaseFieldDefinition,
    'operators' | 'hideSingleOperator' | 'allowSpaces' | 'validate' | 'validation'
  >
>;

export type FieldDefinition =
  | EnumFieldDefinition
  | DateFieldDefinition
  | DateTimeFieldDefinition
  | SimpleFieldDefinition;

export interface BaseDatePickerRenderProps<
  T extends DateFieldDefinition | DateTimeFieldDefinition,
> {
  /**
   * Date/DateTime to display. Reflects keyboard input in realtime, falls back to last valid value.
   * Use this as the single source of truth for what to show in the picker.
   * `date` and `time` are the reading in the value's own `offset`, which is the offset
   * to give a changed value too.
   */
  value: DateTimeValue | null;

  /**
   * Called when user selects a date/time. Pass null to clear.
   */
  onChange: (value: DateTimeValue | null) => void;

  /**
   * Called when user wants to close the picker (e.g., clicking close button).
   *
   * The picker does not need to call this on Escape: Escape closes it unless something inside
   * handles the key. Something handles it when it is a control that calls `preventDefault()` on
   * its `keydown`, or a modal `<dialog>` or a non-manual popover, which Escape closes as the
   * browser's default action.
   */
  onClose: () => void;

  /**
   * Field configuration including minDate, maxDate, disabledDates, locale, etc.
   */
  fieldDef: T;

  /**
   * Restore focus to token input and scroll it into view after date selection.
   */
  restoreFocus?: () => void;

  /**
   * Initial calendar month hint (any day in the month). Picker can manage its own navigation state after mount.
   */
  defaultMonth?: Date;

  /**
   * Last confirmed/committed value (before current input changes).
   * Useful for pickers that need to distinguish between preview and committed states.
   */
  confirmedValue?: DateTimeValue | null;
}

/**
 * Props for custom date picker renderers.
 */
export interface DatePickerRenderProps extends BaseDatePickerRenderProps<DateFieldDefinition> {}

/**
 * Time zone controls for datetime pickers.
 */
export interface DateTimeTimeControls {
  /** Whether the value is in UTC */
  isUTC: boolean;
  /** Toggle UTC mode: the same moment is written in UTC, or in the local offset */
  onUTCChange: (isUTC: boolean) => void;
  /** Whether the value includes a time (only when timeRequired is false) */
  includeTime: boolean;
  /** Toggle include time: a time is added to the date at midnight, or removed from it */
  onIncludeTimeChange: (includeTime: boolean) => void;
}

/**
 * Props for custom datetime picker renderers.
 */
export interface DateTimePickerRenderProps
  extends BaseDatePickerRenderProps<DateTimeFieldDefinition> {
  /** Time zone controls for UTC mode toggle */
  timeControls: DateTimeTimeControls;
}

import { type ReactNode, type RefObject, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { useFloatingRoot } from '../../../hooks/floating-root';
import { useFloatingPlacement } from '../../../hooks/use-floating-placement';
import { useScrollActiveIntoView } from '../../../hooks/use-scroll-active-into-view';
import { cn } from '../../../utils/cn';
import type { CursorPosition } from '../contexts/token-focus-context';

const NO_ACTIVE_OPTION = -1;

interface ActiveBounds {
  min: number;
  max: number;
}

export interface BlockNavigation {
  left: () => void;
  right: (position?: CursorPosition) => void;
  leftEntry: () => void;
  rightEntry: () => void;
}

export interface TokenDropdownState {
  isOpen: boolean;
  /** The option the keys act on, or -1 for none. */
  activeIndex: number;
  listId: string;
  anchorRef: RefObject<HTMLElement | null>;
  listRef: (element: HTMLElement | null) => void;
  /** The container the open list is rendered in, else null. */
  container: HTMLElement | null;
  open: (activeIndex?: number) => void;
  close: () => void;
  setActiveIndex: (index: number) => void;
  optionId: (index: number) => string;
  /** The id of the active option while the list is open and has such an option, else undefined. */
  activeOptionId: (optionCount: number) => string | undefined;
  /** Whether `target` is the trigger, something inside it, or the list. */
  holdsFocus: (target: EventTarget | null) => boolean;
  /**
   * Handles the keys every open list shares: Arrow keys move the active option within
   * `bounds`, omitted when there is no list, and Escape closes only the list.
   * @returns whether the key was handled
   */
  handleListKey: (key: string, bounds?: ActiveBounds) => boolean;
}

export function useTokenDropdown(
  anchorRef: RefObject<HTMLElement | null>,
  onOpen?: () => void
): TokenDropdownState {
  const listId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(NO_ACTIVE_OPTION);
  const [container, setContainer] = useState<HTMLElement | null>(null);
  const list = useFloatingPlacement(() => anchorRef.current);
  const { containerRef } = useFloatingRoot();

  const open = (index = NO_ACTIVE_OPTION) => {
    // Rendered in the container rather than in the token, out of the editable content
    setContainer(containerRef.current);
    setActiveIndex(index);
    setIsOpen(true);
    onOpen?.();
  };

  const close = () => setIsOpen(false);

  const optionId = (index: number) => `${listId}-${index}`;

  const activeOptionId = (optionCount: number) =>
    isOpen && activeIndex >= 0 && activeIndex < optionCount ? optionId(activeIndex) : undefined;

  const holdsFocus = (target: EventTarget | null) =>
    target instanceof Node &&
    (anchorRef.current?.contains(target) === true || list.element?.contains(target) === true);

  const handleListKey = (key: string, bounds?: ActiveBounds) => {
    const move = (delta: number) => {
      if (!bounds) return false;
      setActiveIndex((index) => Math.min(Math.max(index + delta, bounds.min), bounds.max));
      return true;
    };
    switch (key) {
      case 'ArrowDown':
        return move(1);
      case 'ArrowUp':
        return move(-1);
      case 'Escape':
        close();
        anchorRef.current?.focus();
        return true;
      default:
        return false;
    }
  };

  return {
    isOpen,
    activeIndex,
    listId,
    anchorRef,
    listRef: list.ref,
    container,
    open,
    close,
    setActiveIndex,
    optionId,
    activeOptionId,
    holdsFocus,
    handleListKey,
  };
}

export function handleClosedKey(
  { key, shiftKey }: Pick<React.KeyboardEvent, 'key' | 'shiftKey'>,
  open: () => void,
  navigation: BlockNavigation
) {
  switch (key) {
    case 'Enter':
    case ' ':
    case 'ArrowDown':
      open();
      return true;
    case 'ArrowLeft':
      navigation.left();
      return true;
    case 'ArrowRight':
      navigation.right();
      return true;
    case 'Tab':
      if (shiftKey) navigation.left();
      else navigation.right();
      return true;
    case 'Backspace':
      navigation.leftEntry();
      return true;
    case 'Delete':
      navigation.rightEntry();
      return true;
    default:
      return false;
  }
}

interface TokenDropdownOption {
  key: string;
  selected: boolean;
  content: ReactNode;
}

export interface TokenDropdownProps {
  dropdown: TokenDropdownState;
  label: string;
  options: readonly TokenDropdownOption[];
  onSelect: (key: string) => void;
  className?: string;
  optionClassName?: string;
  empty?: ReactNode;
}

/** The list of a token's dropdown, rendered in the editor container and placed at the trigger. */
export function TokenDropdown({
  dropdown,
  label,
  options,
  onSelect,
  className,
  optionClassName,
  empty,
}: TokenDropdownProps): React.ReactElement | null {
  const { isOpen, container } = dropdown;
  if (!isOpen || !container) return null;

  return createPortal(
    <DropdownList
      id={dropdown.listId}
      optionId={dropdown.optionId}
      listRef={dropdown.listRef}
      label={label}
      options={options}
      activeIndex={dropdown.activeIndex}
      onActivate={dropdown.setActiveIndex}
      onSelect={onSelect}
      className={className}
      optionClassName={optionClassName}
      empty={empty}
    />,
    container
  );
}

interface DropdownListProps {
  id: string;
  optionId: (index: number) => string;
  listRef: (element: HTMLElement | null) => void;
  label: string;
  options: readonly TokenDropdownOption[];
  activeIndex: number;
  onActivate: (index: number) => void;
  onSelect: (key: string) => void;
  className?: string;
  optionClassName?: string;
  empty?: ReactNode;
}

// Mounted only while the list is shown, so the active option is scrolled into view on open
function DropdownList({
  id,
  optionId,
  listRef,
  label,
  options,
  activeIndex,
  onActivate,
  onSelect,
  className,
  optionClassName,
  empty,
}: DropdownListProps): React.ReactElement {
  const optionRefs = useScrollActiveIntoView<HTMLButtonElement>(activeIndex);

  return (
    <div
      ref={listRef}
      id={id}
      role="listbox"
      aria-label={label}
      className={cn('tsi-popover', className)}
    >
      {options.map((option, index) => (
        <button
          key={option.key}
          type="button"
          ref={(element) => {
            if (element) optionRefs.current.set(index, element);
            else optionRefs.current.delete(index);
          }}
          id={optionId(index)}
          role="option"
          tabIndex={-1}
          aria-selected={option.selected}
          data-active={index === activeIndex}
          // Keep focus in the trigger while an option is pressed
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => {
            e.stopPropagation();
            onSelect(option.key);
          }}
          onMouseEnter={() => onActivate(index)}
          className={optionClassName}
        >
          {option.content}
        </button>
      ))}
      {options.length === 0 && empty}
    </div>
  );
}

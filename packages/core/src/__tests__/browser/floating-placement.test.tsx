import { render } from '@testing-library/react';
import { createRef } from 'react';
import { describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import {
  type FieldDefinition,
  type PopoverLayer,
  TokenizedSearchInput,
  type TokenizedSearchInputProps,
  type TokenizedSearchInputRef,
} from '../../index';
import { programEntry } from '../../plugins/token-focus';
import { enterToken } from '../../tokens/enter-token';
import {
  editLastToken,
  finishAnimations,
  focusEditor,
  type MountedAround,
  mountEditorAround,
  pressUntil,
  waitForFrames,
} from './harness';

const fields: FieldDefinition[] = [
  { key: 'status', label: 'Status', type: 'string', operators: ['is', 'is_not'] },
  { key: 'owner', label: 'Owner', type: 'string', operators: ['is', 'is_not'] },
  { key: 'priority', label: 'Priority', type: 'string', operators: ['is'] },
  { key: 'project', label: 'Project', type: 'string', operators: ['is'] },
  { key: 'created', label: 'Created', type: 'datetime', operators: ['is'] },
];

/** A card that rounds its corners by clipping what overflows it, as short as the input. */
const SHORT_CLIPPING_CARD = { overflow: 'hidden', height: '60px', 'border-radius': '12px' };

/** Space at the end of the frame the test page lays the editor out in. */
const VIEWPORT_MARGIN = 8;

async function mount(
  value: string,
  style: Record<string, string>,
  props: Partial<TokenizedSearchInputProps> = {}
): Promise<MountedAround> {
  return mountEditorAround(value, { fields, ...props }, { width: '420px', variables: style });
}

function popover(selector: string): HTMLElement {
  const element = document.querySelector<HTMLElement>(selector);
  if (!element) throw new Error(`${selector} is not open`);
  return element;
}

async function openSuggestions(m: MountedAround): Promise<HTMLElement> {
  await focusEditor(m, 'end');
  const list = await waitForFrames(() => {
    const element = popover('.tsi-dropdown');
    expect(element.querySelectorAll('.tsi-suggestion-item')).toHaveLength(fields.length);
    return element;
  });
  await finishAnimations();
  return list;
}

async function openDatePicker(m: MountedAround): Promise<HTMLElement> {
  await editLastToken(m);
  const picker = await waitForFrames(() => popover('.tsi-dropdown--date'));
  await finishAnimations();
  return picker;
}

async function openOperatorDropdown(m: MountedAround): Promise<HTMLElement> {
  await editLastToken(m);
  await pressUntil('{ArrowLeft}', () =>
    Boolean(document.activeElement?.matches('.tsi-token-operator--interactive'))
  );
  await userEvent.keyboard('{Enter}');
  const list = await waitForFrames(() => popover('.tsi-token-operator__dropdown'));
  await finishAnimations();
  return list;
}

/** Whether a press at the centre of `element` lands on it, so it is painted there and on top. */
function hitTestable(element: Element): boolean {
  const rect = element.getBoundingClientRect();
  const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
  return hit !== null && element.contains(hit);
}

function lastOption(list: HTMLElement): HTMLElement {
  const options = list.querySelectorAll<HTMLElement>('.tsi-suggestion-item');
  const last = options[options.length - 1];
  if (!last) throw new Error('the list has no option');
  return last;
}

/** The lowest interactive part of a date picker: its bottom row of controls. */
function lowestControl(picker: HTMLElement): HTMLElement {
  const controls = [...picker.querySelectorAll<HTMLElement>('button, input')];
  const lowest = controls.reduce<HTMLElement | null>(
    (current, control) =>
      !current || control.getBoundingClientRect().bottom > current.getBoundingClientRect().bottom
        ? control
        : current,
    null
  );
  if (!lowest) throw new Error('the picker has no control');
  return lowest;
}

/** Pins the element around the input to the bottom of the viewport, leaving no room below it. */
const AT_VIEWPORT_BOTTOM = {
  position: 'fixed',
  left: '8px',
  bottom: `${VIEWPORT_MARGIN}px`,
};

describe('a floating part inside an ancestor that clips its overflow', () => {
  it('shows the whole suggestion list over the ancestor', async () => {
    const m = await mount('', SHORT_CLIPPING_CARD);
    const list = await openSuggestions(m);

    expect(list.matches(':popover-open')).toBe(true);
    expect(list.getBoundingClientRect().bottom).toBeGreaterThan(
      m.wrapper.getBoundingClientRect().bottom
    );
    expect(hitTestable(lastOption(list))).toBe(true);
  });

  it('shows the whole date picker over the ancestor', async () => {
    const m = await mount('created:is:2024-01-15', SHORT_CLIPPING_CARD);
    const picker = await openDatePicker(m);

    expect(hitTestable(lowestControl(picker))).toBe(true);
  });

  it('escapes an ancestor that is also a containing block for fixed elements', async () => {
    const m = await mount('', { ...SHORT_CLIPPING_CARD, transform: 'translateX(0)' });
    const list = await openSuggestions(m);

    expect(hitTestable(lastOption(list))).toBe(true);
  });

  it('keeps the theme set on the element around the input', async () => {
    const m = await mountEditorAround(
      '',
      { fields },
      { width: '420px', variables: SHORT_CLIPPING_CARD, attributes: { 'data-theme': 'dark' } }
    );
    const list = await openSuggestions(m);

    expect(getComputedStyle(list).backgroundColor).toBe(
      getComputedStyle(m.container).backgroundColor
    );
    expect(getComputedStyle(list).backgroundColor).not.toBe('rgb(255, 255, 255)');
  });

  it('fits the room inside the ancestor when the input is told to stay in its layout', async () => {
    const m = await mount('', { overflow: 'hidden', height: '160px' }, { popoverLayer: 'inline' });
    const list = await openSuggestions(m);
    const card = m.wrapper.getBoundingClientRect();
    const first = list.querySelector<HTMLElement>('.tsi-suggestion-item');
    if (!first) throw new Error('the list has no option');

    expect(list.matches(':popover-open')).toBe(false);
    expect(list.getBoundingClientRect().bottom).toBeLessThanOrEqual(card.bottom + 0.5);
    expect(hitTestable(first)).toBe(true);
    expect(hitTestable(lastOption(list))).toBe(false);

    list.scrollTop = list.scrollHeight;

    await waitForFrames(() => expect(hitTestable(lastOption(list))).toBe(true));
  });
});

describe('a floating part inside a scrolling ancestor', () => {
  it('follows the input while the ancestor scrolls and stays whole', async () => {
    const m = await mount('', {
      overflow: 'auto',
      'box-sizing': 'border-box',
      height: '120px',
      'padding-top': '40px',
      'padding-bottom': '400px',
    });
    const list = await openSuggestions(m);
    const gap = () => list.getBoundingClientRect().top - m.container.getBoundingClientRect().bottom;
    const before = gap();

    m.wrapper.scrollTop = 30;

    await waitForFrames(() => expect(gap()).toBeCloseTo(before, 0));
    expect(m.container.getBoundingClientRect().top).toBeLessThan(
      m.wrapper.getBoundingClientRect().top + 40 - 20
    );
    expect(hitTestable(lastOption(list))).toBe(true);
  });
});

describe('a floating part with no room below the input', () => {
  it('opens the suggestion list above the input', async () => {
    const m = await mount('', AT_VIEWPORT_BOTTOM);
    const list = await openSuggestions(m);

    expect(list.getBoundingClientRect().bottom).toBeLessThanOrEqual(
      m.container.getBoundingClientRect().top
    );
    expect(list.dataset.placement).toBe('top');
    expect(hitTestable(lastOption(list))).toBe(true);
  });

  it('places the operator dropdown of a token through the same placement', async () => {
    const m = await mount('status:is:open', { ...AT_VIEWPORT_BOTTOM, ...SHORT_CLIPPING_CARD });
    const list = await openOperatorDropdown(m);
    const trigger = document.activeElement;
    if (!(trigger instanceof HTMLElement)) throw new Error('no trigger holds focus');

    expect(list.getBoundingClientRect().bottom).toBeLessThanOrEqual(
      trigger.getBoundingClientRect().top
    );
    expect(list.dataset.placement).toBe('top');
    expect(list.dataset.popoverLayer).toBe('top-layer');
    const options = list.querySelectorAll('[role="option"]');
    const last = options[options.length - 1];
    if (!last) throw new Error('the dropdown has no option');
    expect(hitTestable(last)).toBe(true);
  });
});

describe('an expandOnFocus input', () => {
  it('opens the suggestion list under the expanded input', async () => {
    const m = await mount(
      'status:is:a owner:is:b priority:is:c project:is:d status:is:e owner:is:f',
      SHORT_CLIPPING_CARD,
      {
        expandOnFocus: true,
      }
    );
    const collapsed = m.container.getBoundingClientRect().height;
    const list = await openSuggestions(m);

    await waitForFrames(() =>
      expect(m.container.getBoundingClientRect().height).toBeGreaterThan(collapsed)
    );
    await waitForFrames(() =>
      expect(list.getBoundingClientRect().top).toBeGreaterThanOrEqual(
        m.container.getBoundingClientRect().bottom
      )
    );
    expect(
      list.getBoundingClientRect().top - m.container.getBoundingClientRect().bottom
    ).toBeLessThan(8);
    expect(hitTestable(lastOption(list))).toBe(true);
  });
});

describe('pointer and focus with the list over the page', () => {
  it('selects an option pressed in the list and moves focus into the new token', async () => {
    const m = await mount('', SHORT_CLIPPING_CARD);
    const list = await openSuggestions(m);

    await userEvent.click(lastOption(list));

    await waitForFrames(() => expect(JSON.stringify(m.editor.getJSON())).toContain('created'));
    const valueInput = m.container.querySelector('.tsi-token input[data-token-block="value"]');
    expect(valueInput).not.toBeNull();
    expect(document.activeElement).toBe(valueInput);
  });

  it('closes on a press outside the input', async () => {
    const m = await mount('', SHORT_CLIPPING_CARD);
    await openSuggestions(m);

    await userEvent.click(document.body, { position: { x: 700, y: 500 } });

    await waitForFrames(() => expect(document.querySelector('.tsi-dropdown')).toBeNull());
  });
});

/** A picker with two controls, the first marked with the native `autofocus` attribute. */
function TwoControlPicker() {
  return (
    <div className="two-control-picker">
      <input aria-label="first" ref={(element) => element?.setAttribute('autofocus', '')} />
      <input aria-label="second" />
    </div>
  );
}

describe('a change of popoverLayer while a part is open', () => {
  const dueField: FieldDefinition = { key: 'due', label: 'Due', type: 'date', operators: ['is'] };

  function mountWithPicker(layer: PopoverLayer) {
    const ref = createRef<TokenizedSearchInputRef>();
    const view = (popoverLayer: PopoverLayer) => (
      <TokenizedSearchInput
        ref={ref}
        fields={[dueField]}
        defaultValue="due:is:2024-01-15"
        popoverLayer={popoverLayer}
        pickers={{ renderDate: () => <TwoControlPicker /> }}
      />
    );
    const rendered = render(view(layer));
    return { ref, rerender: (next: PopoverLayer) => rendered.rerender(view(next)) };
  }

  it('moves the open part to the new layer and keeps focus on the control in use', async () => {
    const { ref, rerender } = mountWithPicker('inline');
    const editor = ref.current?.getEditor();
    if (!editor) throw new Error('editor did not render');
    let id: string | undefined;
    editor.state.doc.descendants((node) => {
      if (node.type.name === 'filterToken') id = String(node.attrs.id);
    });
    if (!id) throw new Error('no token');
    enterToken(editor, id, programEntry());
    const picker = await waitForFrames(() => popover('.tsi-dropdown--date'));
    const second = picker.querySelector<HTMLInputElement>('input[aria-label="second"]');
    if (!second) throw new Error('the picker did not render');
    second.focus();
    expect(picker.matches(':popover-open')).toBe(false);

    rerender('top-layer');
    await waitForFrames(() => expect(picker.matches(':popover-open')).toBe(true));
    expect(document.activeElement).toBe(second);

    rerender('inline');
    await waitForFrames(() => expect(picker.matches(':popover-open')).toBe(false));
    expect(document.activeElement).toBe(second);
    expect(picker.style.position).toBe('absolute');
  });
});

describe('the list of a token', () => {
  it('is rendered in the container of its input', async () => {
    const m = await mount('status:is:open', {});
    const list = await openOperatorDropdown(m);

    expect(list.parentElement).toBe(m.container);
    expect(list.matches(':popover-open')).toBe(true);
  });
});

describe('a floating part with little horizontal room', () => {
  /** A narrow panel the input stays inside, that clips what overflows it. */
  const NARROW_PANEL = { overflow: 'hidden', height: '460px' };

  it('keeps an inline suggestion list inside the panel that clips it', async () => {
    const m = await mountEditorAround(
      '',
      { fields, popoverLayer: 'inline' },
      { width: '180px', variables: NARROW_PANEL }
    );
    const list = await openSuggestions(m);
    const panel = m.wrapper.getBoundingClientRect();

    const box = list.getBoundingClientRect();
    expect(box.left).toBeGreaterThanOrEqual(panel.left + VIEWPORT_MARGIN - 0.5);
    expect(box.right).toBeLessThanOrEqual(panel.right - VIEWPORT_MARGIN + 0.5);
  });

  it('lets an inline date picker scroll to its last column and its bottom controls', async () => {
    const m = await mountEditorAround(
      'created:is:2024-01-15',
      { fields, popoverLayer: 'inline' },
      { width: '180px', variables: NARROW_PANEL }
    );
    const picker = await openDatePicker(m);
    const panel = m.wrapper.getBoundingClientRect();
    expect(picker.getBoundingClientRect().right).toBeLessThanOrEqual(panel.right + 0.5);

    picker.scrollTo({ left: picker.scrollWidth, top: picker.scrollHeight });

    await waitForFrames(() => expect(hitTestable(lowestControl(picker))).toBe(true));
    const days = picker.querySelectorAll<HTMLElement>('td, [role="gridcell"]');
    const lastColumn = days[6];
    if (!lastColumn) throw new Error('the calendar has no seventh column');
    expect(hitTestable(lastColumn)).toBe(true);
  });
});

describe('a suggestion list under an input whose box changes', () => {
  it('follows the bottom of the input when only the box of the input grows', async () => {
    const m = await mount('', {});
    const list = await openSuggestions(m);
    const gap = () => list.getBoundingClientRect().top - m.container.getBoundingClientRect().bottom;
    const before = gap();

    m.container.style.paddingBottom = '40px';

    await waitForFrames(() => expect(gap()).toBeCloseTo(before, 0));
  });
});

describe('the gap between a floating part and its anchor', () => {
  it('takes --tsi-popover-offset in any CSS length', async () => {
    const m = await mount('', { '--tsi-popover-offset': '0.5rem' });
    const list = await openSuggestions(m);

    await waitForFrames(() =>
      expect(
        list.getBoundingClientRect().top - m.container.getBoundingClientRect().bottom
      ).toBeCloseTo(8, 0)
    );
  });
});

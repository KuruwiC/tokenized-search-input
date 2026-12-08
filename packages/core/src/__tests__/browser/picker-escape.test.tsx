import { useEffect, useRef, useState } from 'react';
import { describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import type { DatePickerRenderProps, FieldDefinition } from '../../index';
import { editLastToken, focusedValueInput, mountEditor, waitForFrames } from './harness';

function PickerWithNestedDialog({ onClose }: DatePickerRenderProps) {
  const [nestedOpen, setNestedOpen] = useState(false);
  return (
    <div data-custom-picker>
      <button type="button" onClick={() => setNestedOpen(true)}>
        More
      </button>
      {nestedOpen && (
        <div role="dialog" aria-label="More options">
          <input
            aria-label="Note"
            onKeyDown={(e) => {
              if (e.key !== 'Escape') return;
              e.preventDefault();
              setNestedOpen(false);
            }}
          />
        </div>
      )}
      <button type="button" onClick={onClose}>
        Done
      </button>
    </div>
  );
}

/**
 * A custom picker whose nested layer is a native modal `<dialog>` or an auto popover: the
 * browser closes either on Escape as the key's default action, without preventDefault().
 */
function PickerWithNativeLayer({ kind }: { kind: 'dialog' | 'popover' }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    popoverRef.current?.setAttribute('popover', 'auto');
  }, []);
  const open = () => {
    if (kind === 'dialog') dialogRef.current?.showModal();
    else popoverRef.current?.showPopover();
  };
  return (
    <div data-custom-picker>
      <button type="button" onClick={open}>
        More
      </button>
      {kind === 'dialog' ? (
        <dialog ref={dialogRef} aria-label="More options">
          <input aria-label="Note" />
        </dialog>
      ) : (
        <div ref={popoverRef} role="dialog" aria-label="More options">
          <input aria-label="Note" />
        </div>
      )}
    </div>
  );
}

const fields: FieldDefinition[] = [
  { key: 'due', label: 'Due', type: 'date', operators: ['is'] },
  { key: 'created', label: 'Created', type: 'datetime', operators: ['is'] },
  {
    key: 'custom',
    label: 'Custom',
    type: 'date',
    operators: ['is'],
    renderPicker: (props) => <PickerWithNestedDialog {...props} />,
  },
  {
    key: 'withDialog',
    label: 'With dialog',
    type: 'date',
    operators: ['is'],
    renderPicker: () => <PickerWithNativeLayer kind="dialog" />,
  },
  {
    key: 'withPopover',
    label: 'With popover',
    type: 'date',
    operators: ['is'],
    renderPicker: () => <PickerWithNativeLayer kind="popover" />,
  },
];

const picker = () => document.querySelector<HTMLElement>('.tsi-dropdown--date');

/** Edits the last token, which opens its picker; returns the token's value input. */
async function openPicker(value: string): Promise<HTMLInputElement> {
  const m = await mountEditor(value, { fields });
  await editLastToken(m);
  const valueInput = focusedValueInput();
  await waitForFrames(() => expect(picker()).not.toBeNull());
  return valueInput;
}

const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

/** Checks `state` once it holds and again a few frames later, so a state that changes a frame later fails. */
async function expectSettled(state: () => void): Promise<void> {
  await waitForFrames(state);
  for (let i = 0; i < 5; i++) await frame();
  state();
}

async function focusInPicker(selector: string): Promise<HTMLElement> {
  const control = await waitForFrames(() => {
    const found = picker()?.querySelector<HTMLElement>(selector);
    if (!found) throw new Error(`${selector} is not in the picker`);
    return found;
  });
  control.focus();
  expect(document.activeElement).toBe(control);
  return control;
}

describe('Escape inside an open picker', () => {
  it('closes the picker from a calendar day and gives focus back to the value input', async () => {
    const valueInput = await openPicker('due:is:2024-01-15');
    await focusInPicker('.tsi-calendar-day-btn');

    await userEvent.keyboard('{Escape}');

    await expectSettled(() => {
      expect(picker()).toBeNull();
      expect(document.activeElement).toBe(valueInput);
    });
  });

  it('closes the picker from the time control and gives focus back to the value input', async () => {
    const valueInput = await openPicker('created:is:2024-01-15T10:00:00Z');
    await focusInPicker('input[type="time"]');

    await userEvent.keyboard('{Escape}');

    await expectSettled(() => {
      expect(picker()).toBeNull();
      expect(document.activeElement).toBe(valueInput);
    });
  });

  it('leaves the picker open when a dialog inside a custom picker takes the Escape', async () => {
    await openPicker('custom:is:2024-01-15');
    const more = await focusInPicker('button');
    await userEvent.click(more);
    const note = await focusInPicker('input[aria-label="Note"]');

    await userEvent.keyboard('{Escape}');

    await expectSettled(() => {
      expect(note.isConnected).toBe(false);
      expect(picker()?.querySelector('[data-custom-picker]') ?? null).not.toBeNull();
    });
  });

  it.each([
    ['a modal dialog', 'withDialog'],
    ['a popover', 'withPopover'],
  ])('leaves the picker open when %s inside a custom picker closes on Escape', async (_, key) => {
    await openPicker(`${key}:is:2024-01-15`);
    await userEvent.click(await focusInPicker('button'));
    const layer = await waitForFrames(() => {
      const found = picker()?.querySelector<HTMLElement>('[aria-label="More options"]');
      if (!found?.matches('[open], :popover-open')) throw new Error('nested layer is not open');
      return found;
    });
    const note = await focusInPicker('input[aria-label="Note"]');
    expect(layer.contains(note)).toBe(true);

    await userEvent.keyboard('{Escape}');

    await expectSettled(() => {
      expect(layer.matches('[open], :popover-open')).toBe(false);
      expect(picker()?.querySelector('[data-custom-picker]') ?? null).not.toBeNull();
    });
  });

  it('closes a custom picker on an Escape nothing inside it takes', async () => {
    const valueInput = await openPicker('custom:is:2024-01-15');
    await focusInPicker('button');

    await userEvent.keyboard('{Escape}');

    await expectSettled(() => {
      expect(picker()).toBeNull();
      expect(document.activeElement).toBe(valueInput);
    });
  });
});

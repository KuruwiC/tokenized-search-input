/**
 * The suggestion overlay, which also writes the combobox attributes, re-renders when the
 * suggestion state changes, and not for a transaction that leaves it as it was. It renders
 * once more when its element mounts, to start placing it. Renders are counted by wrapping the
 * component.
 */
import { act, cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { closeSuggestion, openFieldSuggestion } from '../../plugins/suggestion';
import { basicFields } from '../fixtures';
import { mountInput } from '../helpers/mount-input';

const renders = vi.hoisted(() => ({ overlay: 0 }));

vi.mock('../../suggestions/suggestion-overlay', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../suggestions/suggestion-overlay')>();
  const CountedOverlay = (props: Parameters<typeof actual.SuggestionOverlay>[0]) => {
    renders.overlay++;
    return actual.SuggestionOverlay(props);
  };
  return { ...actual, SuggestionOverlay: CountedOverlay };
});

afterEach(() => {
  cleanup();
});

function resetRenders(): void {
  renders.overlay = 0;
}

/** The overlay rendered at least once, for the change, and at most `max` times. */
function expectRendersWithin(max: number): void {
  expect(renders.overlay).toBeGreaterThanOrEqual(1);
  expect(renders.overlay).toBeLessThanOrEqual(max);
}

describe('Suggestion renders', () => {
  it('does not re-render for transactions that leave the suggestion state as it was', async () => {
    const { editor } = await mountInput('status:is:active');
    resetRenders();

    act(() => {
      for (let i = 0; i < 3; i++) editor.view.dispatch(editor.state.tr.setMeta('unrelated', i));
    });

    expect(renders).toEqual({ overlay: 0 });
  });

  it('re-renders within a bound when the suggestion opens and when it closes', async () => {
    const { editor } = await mountInput('status:is:active');
    resetRenders();

    act(() => {
      editor.view.dispatch(openFieldSuggestion(editor.state.tr, basicFields, '', 1));
    });
    expectRendersWithin(3);

    resetRenders();
    act(() => {
      editor.view.dispatch(closeSuggestion(editor.state.tr));
    });
    expectRendersWithin(3);
  });
});

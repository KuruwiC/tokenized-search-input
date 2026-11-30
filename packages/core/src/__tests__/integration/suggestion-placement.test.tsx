/**
 * Integration tests for where the open suggestion is placed under its container.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TokenizedSearchInput } from '../../editor/tokenized-search-input';
import { fields } from '../helpers/suggestion-layer';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  cleanup();
});

function suggestionRoot(): HTMLElement {
  const root = document.querySelector<HTMLElement>('[data-suggestion-root]');
  if (!root) throw new Error('no suggestion is open');
  return root;
}

describe('suggestion placement', () => {
  it('opens in the top layer by default, fixed to the viewport', async () => {
    const user = userEvent.setup();
    render(<TokenizedSearchInput fields={fields} />);

    await user.click(screen.getByRole('combobox'));
    await screen.findByRole('listbox');

    await waitFor(() => expect(suggestionRoot().style.position).toBe('fixed'));
    expect(suggestionRoot()).toHaveAttribute('data-popover-layer', 'top-layer');
  });

  it('opens in the layout of the container when told to stay inline', async () => {
    const user = userEvent.setup();
    render(<TokenizedSearchInput fields={fields} popoverLayer="inline" />);

    await user.click(screen.getByRole('combobox'));
    await screen.findByRole('listbox');

    await waitFor(() => expect(suggestionRoot().style.position).toBe('absolute'));
    expect(suggestionRoot()).toHaveAttribute('data-popover-layer', 'inline');
    expect(suggestionRoot()).not.toHaveAttribute('popover');
  });

  it('opens and is placed again on a scroll without ResizeObserver or IntersectionObserver', async () => {
    vi.stubGlobal('ResizeObserver', undefined);
    vi.stubGlobal('IntersectionObserver', undefined);
    const user = userEvent.setup();
    render(<TokenizedSearchInput fields={fields} singleLine />);

    await user.click(screen.getByRole('combobox'));
    await screen.findByRole('listbox');
    await waitFor(() => expect(suggestionRoot().dataset.placement).toBe('bottom'));
    suggestionRoot().removeAttribute('data-placement');

    fireEvent.scroll(window);

    await waitFor(() => expect(suggestionRoot().dataset.placement).toBe('bottom'));
  });
});

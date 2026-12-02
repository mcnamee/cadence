import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { IllustrationCard, IllustrationHero, IllustrationThumb } from '../src/components/Illustration';

vi.mock('../src/data/illustrations.json', () => ({
  default: { ids: ['db_floor_press'], aliases: { db_floor_press_paused: 'db_floor_press' } },
}));

describe('illustration components', () => {
  it('thumbnail renders with alt text, size and lazy loading (also via alias)', () => {
    render(<IllustrationThumb exerciseId="db_floor_press_paused" name="Paused Floor Press" />);
    const img = screen.getByRole('img', { name: 'Paused Floor Press - start and end position' });
    expect(img).toHaveAttribute('src', expect.stringMatching(/exercises\/db_floor_press\.webp$/));
    expect(img).toHaveAttribute('loading', 'lazy');
    expect(img).toHaveAttribute('width', '44');
    expect(img).toHaveAttribute('height', '44');
  });
  it('card is collapsed by default and expands to a full-width image on tap', async () => {
    const u = userEvent.setup();
    render(<IllustrationCard exerciseId="db_floor_press" name="Floor Press" />);
    expect(screen.getByTestId('illustration-card')).toHaveClass('bg-white', 'rounded-2xl');
    const small = screen.getByRole('img', { name: 'Floor Press - start and end position' });
    expect(small).toHaveAttribute('width', '40');
    await u.click(screen.getByRole('button', { name: 'Show start and end position' }));
    const big = screen.getByRole('img', { name: 'Floor Press - start and end position' });
    expect(big).toHaveAttribute('width', '640');
    expect(big).toHaveAttribute('height', '640');
    expect(big).toHaveClass('w-full');
    await u.click(screen.getByRole('button', { name: 'Hide start and end position' }));
    expect(screen.getByRole('img')).toHaveAttribute('width', '40');
  });
  it('renders nothing at all when no illustration exists', () => {
    const { container } = render(<><IllustrationThumb exerciseId="db_curl" name="Curl" /><IllustrationCard exerciseId="db_curl" name="Curl" /></>);
    expect(container).toBeEmptyDOMElement();
  });
  it('drops the image (no broken icon, no empty card) if it fails to load', () => {
    const { container } = render(<IllustrationCard exerciseId="db_floor_press" name="Floor Press" />);
    fireEvent.error(screen.getByRole('img'));
    expect(container).toBeEmptyDOMElement();
  });
  it('player hero shows the full image straight away (no tap needed), capped in height', () => {
    render(<IllustrationHero exerciseId="db_floor_press_paused" name="Paused Floor Press" />);
    expect(screen.queryByRole('button')).toBeNull();
    const img = screen.getByRole('img', { name: 'Paused Floor Press - start and end position' });
    expect(img).toHaveAttribute('width', '640');
    expect(img).toHaveClass('object-contain', 'h-full', 'w-full');
    expect(screen.getByTestId('illustration-hero')).toHaveClass('bg-white', 'rounded-2xl', 'flex-1');
  });
  it('player hero renders nothing when there is no illustration or it fails to load', () => {
    const { container, unmount } = render(<IllustrationHero exerciseId="db_curl" name="Curl" />);
    expect(container).toBeEmptyDOMElement();
    unmount();
    const r = render(<IllustrationHero exerciseId="db_floor_press" name="Floor Press" />);
    fireEvent.error(screen.getByRole('img'));
    expect(r.container).toBeEmptyDOMElement();
  });
});

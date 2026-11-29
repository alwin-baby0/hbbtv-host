// Carousel settings for each wedotv card type (sizes from wedotv's CARD_SIZES and railItems.js).
// wedotv rails are 1760 wide with cards 20px apart; the carousel uses a 40px gap instead (decided
// 2026-11-19: 20 looked too tight). visibleCount is how many cards fully fit in 1760 with that gap.
// See docs/wedotv-card-types.md.
const GAP = 40;

export const CARD_PRESETS = {
  // Poster image height (375 / 200), not wedotv's card height (360 / 185): the image hangs below the
  // card there, and titles aren't shown, so the image is what's visible.
  posterPortrait: { cardWidth: 273, cardHeight: 375, gap: GAP, visibleCount: 5 },
  posterLandscape: { cardWidth: 385, cardHeight: 200, gap: GAP, visibleCount: 4 },
  // A 4th card doesn't fit in 1760, so it's the peeking card
  // Grows to 455 while focused to show the summary (focusHeight); the rail below needs that room
  episode: { cardWidth: 425, cardHeight: 350, focusHeight: 455, gap: GAP, visibleCount: 3 },
  sportsEvent: { cardWidth: 350, cardHeight: 315, gap: GAP, visibleCount: 4 },
  continueWatching: { cardWidth: 385, cardHeight: 215, gap: GAP, visibleCount: 4 },
};

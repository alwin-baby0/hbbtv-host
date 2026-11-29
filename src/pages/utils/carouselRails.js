import { CarouselRail } from '../../components/Carousel';
import { toCardConfig } from './railItems';
import { CARD_TYPES, CARD_SIZES, RAIL_TYPES } from '../../constants/globalConstants';

/**
 * Rows on the infinite carousel (src/components/Carousel) with our cards (src/components/CarouselCards),
 * instead of HorizontalContainer. A row moves to the carousel by its rail type, once that type is tested.
 * Background and decisions: docs/infinite-carousel (migration plan and tracker).
 */

// Off: every row is a HorizontalContainer again, whatever CAROUSEL_RAIL_TYPES says
export const CAROUSEL_ENABLED = true;

// Rail types shown with the carousel; every other rail stays a HorizontalContainer
const CAROUSEL_RAIL_TYPES = [];

/**
 * Our card for one item of a carousel row, per rail type: (item, index, rail) => { type, item }, where
 * `item` is what the card reads (image, title, ...). Called each time a card shows another item.
 */
const CAROUSEL_CARDS = {};

// Rail types whose card size doesn't follow their cardType
const CAROUSEL_CARD_SIZES = {};

// Rail types whose rows load more items from their page while scrolling, and how many items before
// the last loaded one the request goes out (the next page is there before focus reaches the end)
const LOAD_MORE_RAIL_TYPES = [];
const LOAD_MORE_THRESHOLD = 7;

// Same look as HorizontalContainer's rails: title position and font, cards 10px in
const CAROUSEL_RAIL_LAYOUT = {
  titleStyle: {
    x: 9,
    y: 10,
    text: { fontFace: 'Montserrat-Bold', fontSize: 32, lineHeight: 39 },
  },
  titleHeight: 65,
  contentX: 10,
  // Like HorizontalContainer: focus moves across the visible cards, the row scrolls at its edges
  focusMode: 'edge',
  // Nothing left of the first card until the row first scrolls (it then wraps)
  emptyLeftAtStart: true,
};

// Height VerticalContainer expects of a row: card height + 95, as HorizontalContainer rows
const RAIL_EXTRA_HEIGHT = 95;

// Rails start 80-110px from the screen's left edge on every page; 120 keeps a margin
const SCREEN_WIDTH = 1920;
const RAIL_SCREEN_LEFT = 120;

/**
 * Whether a rail is shown with the carousel. Rails chunked into a grid (itemsPerRow, e.g. Continue
 * Watching and Favorites on My Account) stay HorizontalContainers.
 */
export const useCarousel = (rail) =>
  CAROUSEL_ENABLED &&
  CAROUSEL_RAIL_TYPES.includes(rail.railType) &&
  !rail.itemsPerRow &&
  rail.items?.length > 0;

/**
 * Card size and gap of a rail: CARD_SIZES[cardType], landscape or poster by the first item's
 * orientation, and the 20px gap from wedotv cards' 10px side margins.
 * @returns {{ cardWidth: number, cardHeight: number, gap: number }}
 */
export const getRailCardSize = ({ items, cardType = CARD_TYPES.POSTER }) => {
  const sizes = CARD_SIZES[cardType];
  const orientation = items && items.length ? items[0].orientation : undefined;

  if (!orientation) return { cardWidth: sizes?.width, cardHeight: sizes?.height, gap: 20 };
  return orientation === 'landscape'
    ? { cardWidth: sizes?.landscape_width, cardHeight: sizes?.landscape_height, gap: 20 }
    : { cardWidth: sizes?.poster_width, cardHeight: sizes?.poster_height, gap: 20 };
};

/**
 * Cards that fit before the rail scrolls, by HorizontalContainer's rule: it scrolls when the focused
 * card element's right edge passes the rail width. wedotv's card element can be narrower than its
 * image (poster cards are 270 wide, landscape images 385), so its own `w` is used when it has one.
 */
const getVisibleCount = (rail, railWidth, cardWidth, gap, isDetailsPlaylistAsset) => {
  const { items, railType, cardType = CARD_TYPES.POSTER, railItemsOptions } = rail;
  const firstCard = toCardConfig(
    items[0],
    0,
    railType,
    railItemsOptions,
    cardType,
    isDetailsPlaylistAsset
  );
  const elementWidth = firstCard?.w ?? cardWidth;
  const firstX = gap / 2; // the cards' left margin
  return Math.max(1, Math.floor((railWidth - firstX - elementWidth) / (cardWidth + gap)) + 1);
};

/**
 * Whole cards on screen once a rail that doesn't wrap stops at its last item. Can be one more than
 * visibleCount (episode cards: focus moves in 3 slots but 4 cards fit); the carousel then shows the
 * last card there instead of leaving an empty space after it.
 */
const getEndCount = (cardWidth, gap) => {
  const room = SCREEN_WIDTH - RAIL_SCREEN_LEFT - CAROUSEL_RAIL_LAYOUT.contentX;
  return Math.floor((room + gap) / (cardWidth + gap));
};

/**
 * A carousel row for a rail (useCarousel(rail) must be true).
 * @param {object} rail parsed rail: items, railType, cardType, railTitle, railItemsOptions, ...
 * @param {number} index row index in its column
 * @param {boolean} isDetailsPlaylistAsset row on a details page (see railItems' posterCard)
 * @param {number} railWidth the width HorizontalContainer would give this rail
 */
export const constructCarouselRail = (rail, index, isDetailsPlaylistAsset, railWidth) => {
  const { items, railType, cardType = CARD_TYPES.POSTER, railTitle, railItemsOptions } = rail;
  const { cardWidth, cardHeight, gap } = CAROUSEL_CARD_SIZES[railType] || getRailCardSize(rail);
  const cardFor = CAROUSEL_CARDS[railType];
  // Rows ending in View More must not wrap (View More would sit between the last and first item).
  // Episode rows don't wrap either: a season reads from the first to the last episode.
  const endsWithViewMore = items[items.length - 1]?.type === RAIL_TYPES.VIEW_MORE;
  const wraps = !endsWithViewMore && railType !== RAIL_TYPES.EPISODE;

  return {
    type: CarouselRail,
    collision: true,
    index,
    props: {
      ...CAROUSEL_RAIL_LAYOUT,
      railTitle,
      railHeight: cardHeight + RAIL_EXTRA_HEIGHT,
      meta: {
        railId: rail.railId,
        stripeId: rail.stripeId,
        page: rail.page,
        seasonId: rail.seasonId,
        seriesId: rail.seriesId,
        // Enter or click on a card (VerticalContainer's $railItemSelected): what the old card did,
        // its callback from the same card builder
        select: (item, i) =>
          toCardConfig(
            item,
            i,
            railType,
            railItemsOptions,
            cardType,
            isDetailsPlaylistAsset
          ).props?.callback?.(),
      },
      items,
      // Rows that load more items: the carousel asks the page ($railLoadMore) when focus gets within
      // loadMoreThreshold items of the last loaded one, and the page answers with appendItems.
      hasMore: LOAD_MORE_RAIL_TYPES.includes(railType) && !!rail.hasMore,
      loadMoreThreshold: LOAD_MORE_THRESHOLD,
      cardConfig: (item, i) => ({ w: cardWidth, h: cardHeight, ...cardFor(item, i, rail) }),
      cardWidth,
      cardHeight,
      gap,
      visibleCount: getVisibleCount(rail, railWidth, cardWidth, gap, isDetailsPlaylistAsset),
      endCount: getEndCount(cardWidth, gap),
      // ...and at the end the last card ends at the rail's right edge, where HorizontalContainer puts
      // it (pages clip just past it, e.g. SingleSeries' column at 1880)
      endWidth: railWidth - CAROUSEL_RAIL_LAYOUT.contentX,
      clipToVisible: false,
      infinite: wraps,
    },
  };
};

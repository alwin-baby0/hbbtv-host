import { Utils } from '@lightningjs/sdk';
import { CarouselRail } from '../../components/Carousel';
import PosterCard from '../../components/CarouselCards/PosterCard';
import ContinueWatchingCard from '../../components/CarouselCards/ContinueWatchingCard';
import ViewMoreCard from '../../components/CarouselCards/ViewMoreCard';
import SportsEventCard from '../../components/CarouselCards/SportsEventCard';
import EpisodeCard from '../../components/CarouselCards/EpisodeCard';
import CategoryCard from '../../components/CarouselCards/CategoryCard';
import BannerRow from '../../components/BannerRow/BannerRow';
import { hasOwnCardBuilder, toCardConfig } from './railItems';
import { fitImageSize } from '../../utils/imageSize';
import {
  CARD_TYPES,
  CARD_SIZES,
  IMAGE_SIZES,
  IMG_PATH,
  KEY_DELAYS_MS,
  RAIL_TYPES,
} from '../../constants/globalConstants';

/**
 * Rows on the infinite carousel (src/components/Carousel) with our cards (src/components/CarouselCards),
 * instead of HorizontalContainer. A row moves to the carousel by its rail type, once that type is tested.
 * Background and decisions: docs/infinite-carousel (migration plan and tracker).
 */

// Off: every row is a HorizontalContainer again, whatever CAROUSEL_RAIL_TYPES says
export const CAROUSEL_ENABLED = true;

// Off (decided 2026-11-29): no row wraps; every row stops at its first and last card, like
// HorizontalContainer. On: full rows wrap (see `wraps` in constructCarouselRail).
const CAROUSEL_WRAP = false;

// wedotv's focus look (FocusableItem): a red border (colors.focus), 5px wide, 1px out and 4px over
// the card's edge (so it touches the image, also on cards whose image is inset), a 15 px zoom and
// no dimming
const FOCUS_COLOR = 0xffd01c1f;
// Every focused card grows by this many px in width and in height (7.5 on each side)
const FOCUS_GROW = 25;
const withWedotvFocus = (Card) =>
  class extends Card {
    _focusGrow = FOCUS_GROW;
    _unfocusedAlpha = 1;
    _borderColor = FOCUS_COLOR;
    _borderWidth = 6;
    _borderOutside = 1;
    // wedotv's placeholder image when a card's image fails to load
    _placeholderSrc = Utils.asset(IMG_PATH.EMPTY_RAIL_PH);
  };
const WedotvPosterCard = withWedotvFocus(PosterCard);
// The hero row's cards: a box (the category cards' dark blue-grey) until their image loads
const HERO_LOADING_COLOR = 0xff2a2d40;
const WedotvHeroCard = class extends WedotvPosterCard {
  _loadingColor = HERO_LOADING_COLOR;
};
const WedotvContinueWatchingCard = class extends withWedotvFocus(ContinueWatchingCard) {
  // wedotv's play icon above the progress bar
  _playIconSrc = Utils.asset(IMG_PATH.PLAY_BTN_PLAYER);
};
const WedotvViewMoreCard = withWedotvFocus(ViewMoreCard);
const WedotvSportsEventCard = withWedotvFocus(SportsEventCard);
const WedotvEpisodeCard = withWedotvFocus(EpisodeCard);
const WedotvCategoryCard = withWedotvFocus(CategoryCard);

/**
 * Size of a card's element: its image. A row's slot (cardWidth × cardHeight) is wedotv's card size,
 * which can be taller than the image (poster cards: 390 for a 375 image; wedotv keeps room below
 * it), so the image size is given to the card. Posters by orientation, as wedotv's posterCard.
 */
const posterImageSize = (orientation) =>
  orientation === 'landscape'
    ? { w: CARD_SIZES.POSTER.landscape_image_width, h: CARD_SIZES.POSTER.landscape_image_height }
    : { w: CARD_SIZES.POSTER.poster_image_width, h: CARD_SIZES.POSTER.poster_image_height };

// Image as wedotv's posterCard picks it (railItems.js)
// The image sizes the cards load: just enough for the card on this screen (utils/imageSize), at most
// the 360 they loaded before. Episode cards keep the 180 thumbnail they always had. Functions: the
// screen size is read when the first rail is built, after startup.
const LANDSCAPE_SIZE = () => fitImageSize(CARD_SIZES.POSTER.landscape_image_height, IMAGE_SIZES.S);
const PORTRAIT_SIZE = () => fitImageSize(CARD_SIZES.POSTER.poster_image_height, IMAGE_SIZES.S);
const WIDE_CARD_SIZE = () => fitImageSize(CARD_SIZES.CONTINUE_WATCHING.image_height, IMAGE_SIZES.S);
const PLAYLIST_SIZE = () => fitImageSize(CARD_SIZES.COLLECTION.image_height, IMAGE_SIZES.S);
const HERO_CARD_SIZE = () => fitImageSize(CARD_SIZES.HERO.image_height, IMAGE_SIZES.S);
const EPISODE_SIZE = () => fitImageSize(CARD_SIZES.LANDSCAPE.image_height, '180');

const posterImage = (item) =>
  item.orientation === 'landscape'
    ? item.getLandscapePoster(LANDSCAPE_SIZE()).src
    : item.getPortraitPoster(PORTRAIT_SIZE()).src;

const isViewMore = (item) => item.type === RAIL_TYPES.VIEW_MORE;

// Movie, serie / series and channel rows: poster cards, View More last when the rail has more
const posterRowCard = (item, index, rail) => {
  const size = posterImageSize(rail.items[0]?.orientation);
  if (isViewMore(item)) return { type: WedotvViewMoreCard, ...size, item };
  return { type: WedotvPosterCard, ...size, item: { image: posterImage(item) } };
};

// Continue Watching on Home: the image fills wedotv's card (385 × 215); progress from position / duration
const continueWatchingRowCard = (item) => {
  const { width: w, height: h } = CARD_SIZES.CONTINUE_WATCHING;
  if (isViewMore(item)) return { type: WedotvViewMoreCard, w, h, item };
  return {
    type: WedotvContinueWatchingCard,
    w,
    h,
    item: {
      image: item.getLandscapePoster(WIDE_CARD_SIZE()).src,
      duration: item.duration,
      progress: { position: item.position },
    },
  };
};

// Favorites on My Account: a plain landscape poster at the Continue Watching card's size (385 × 215)
const favoritesRowCard = (item) => {
  const { width: w, height: h } = CARD_SIZES.CONTINUE_WATCHING;
  if (isViewMore(item)) return { type: WedotvViewMoreCard, w, h, item };
  return {
    type: WedotvPosterCard,
    w,
    h,
    item: { image: item.getLandscapePoster(WIDE_CARD_SIZE()).src },
  };
};

// Live Calendar ('sport_live'): wedotv's sports event card size (350 × 315), image as its
// sportsLiveCard picks it; the badge shows the model's dateWithTime ("date: time" or the date)
const sportsEventRowCard = (item) => {
  const { width: w, height: h } = CARD_SIZES.SPORTS;
  return {
    type: WedotvSportsEventCard,
    w,
    h,
    item: { image: item.getLandscapePoster().src, title: item.title, date: item.dateWithTime },
  };
};

// Episode rows on a series page: wedotv's episode card (425 wide, 350 high, growing to 455 while
// focused to show the summary; the row's slot is the 455). Title, image and texts as its episodeCard.
const episodeRowCard = (item) => ({
  type: WedotvEpisodeCard,
  w: CARD_SIZES.LANDSCAPE.width,
  h: CARD_SIZES.LANDSCAPE.container_height,
  item: {
    image: item.getThumbnailImage?.(EPISODE_SIZE()).src,
    title: item.title,
    season: item.seasonNumber,
    episode: item.episodeNumber,
    summary: item.summary,
    duration: item.durationString,
    year: item.year,
  },
});

// Playlist stripes ('playlist', wedotv's CollectionRailItem): only the image (415 × 230; wedotv's
// title is commented out), so the poster card at that size. View More gets the View More card
// (wedotv's playlist row shows an empty playlist card for it).
const playlistRowCard = (item) => {
  const w = CARD_SIZES.COLLECTION.image_width;
  const h = CARD_SIZES.COLLECTION.image_height;
  if (isViewMore(item)) return { type: WedotvViewMoreCard, w, h, item };
  return {
    type: WedotvPosterCard,
    w,
    h,
    item: { image: item.getLandscapePoster?.(PLAYLIST_SIZE())?.src || '' },
  };
};

// Hero row (Gallery's row of small cards under the big image): only the landscape image at wedotv's
// hero card size (385 × 215, HeroRailItem), so the poster card at that size
const heroRowCard = (item) => ({
  type: WedotvHeroCard,
  w: CARD_SIZES.HERO.image_width,
  h: CARD_SIZES.HERO.image_height,
  item: { image: item.getLandscapePoster(HERO_CARD_SIZE())?.src || '' },
});

/**
 * Our card for one item of a carousel row, per rail type: (item, index, rail) => { type, w, h, item },
 * where `item` is what the card reads (image, ...). Called each time a card shows another item.
 */
const CAROUSEL_CARDS = {
  [RAIL_TYPES.MOVIE]: posterRowCard,
  [RAIL_TYPES.SERIE]: posterRowCard,
  [RAIL_TYPES.SERIES]: posterRowCard,
  [RAIL_TYPES.CHANNEL]: posterRowCard,
  [RAIL_TYPES.CONTINUE_WATCHING]: continueWatchingRowCard,
  // My Account's Favorites row
  [RAIL_TYPES.FAVORITES]: favoritesRowCard,
  // Sports page: 'sport' rows (poster or landscape) and the Live Calendar
  [RAIL_TYPES.SPORT]: posterRowCard,
  [RAIL_TYPES.SPORT_LIVE]: sportsEventRowCard,
  // A season's episodes on the series page; never wrap, load the season's next pages
  [RAIL_TYPES.EPISODE]: episodeRowCard,
  // A stripe of playlists (no real data yet; tested with a made-up stripe)
  [RAIL_TYPES.COLLECTION]: playlistRowCard,
};

// Rail types shown with the carousel; every other rail stays a HorizontalContainer
const CAROUSEL_RAIL_TYPES = Object.keys(CAROUSEL_CARDS);

/**
 * A rail type wedotv has no card for (it shows poster cards), e.g. a Home row whose first item is a
 * `video`, `show` or `trailer`: shown as a carousel row of poster cards. Not types with a card of
 * their own (search, category, live, hero, banner, ...), which stay as they are.
 */
const isUnknownRailType = (railType) =>
  typeof railType === 'string' &&
  !CAROUSEL_RAIL_TYPES.includes(railType) &&
  !hasOwnCardBuilder(railType);

// Alpha of every carousel row (not the hero's) while it doesn't have focus; 1: not dimmed
const UNFOCUSED_ROW_ALPHA = 0.7;

// Space for a row's title above its cards
const ROW_TITLE_HEIGHT = 70;

// Space between two cards in every row (the hero's row has its own HERO_GAP, also 30)
const ROW_GAP = 30;

// Rail types whose card size doesn't follow their cardType. Playlist rows get cardType POSTER from
// the parser, but wedotv's playlist card is 420 wide (415 image) and 255 high whatever the stripe's
// poster_format; HorizontalContainer gets this from the cards themselves through flex.
// Continue Watching and Favorites: wedotv's Continue Watching card (385 × 215). My Account's rows
// come with cardType POSTER and items without an orientation, which has no poster size; Home's
// Continue Watching row (POSTER, landscape) already gets 385 × 215.
const userContentCardSize = {
  cardWidth: CARD_SIZES.CONTINUE_WATCHING.width,
  cardHeight: CARD_SIZES.CONTINUE_WATCHING.height,
  gap: ROW_GAP,
};
const CAROUSEL_CARD_SIZES = {
  [RAIL_TYPES.CONTINUE_WATCHING]: userContentCardSize,
  [RAIL_TYPES.FAVORITES]: userContentCardSize,
  [RAIL_TYPES.COLLECTION]: {
    cardWidth: 420,
    cardHeight: CARD_SIZES.COLLECTION.container_height,
    gap: ROW_GAP,
  },
};

// Rail types whose rows load more items from their page while scrolling, and how many items before
// the last loaded one the request goes out (the next page is there before focus reaches the end)
const LOAD_MORE_RAIL_TYPES = [RAIL_TYPES.EPISODE];
const LOAD_MORE_THRESHOLD = 7;

// Same look as HorizontalContainer's rails: title position and font, cards 10px in
const CAROUSEL_RAIL_LAYOUT = {
  titleStyle: {
    x: 9,
    y: 10,
    text: { fontFace: 'Montserrat-Bold', fontSize: 32, lineHeight: 39 },
  },
  // Space for the title above the cards (65 until 7 Dec 2026; the row grows with it)
  titleHeight: ROW_TITLE_HEIGHT,
  contentX: 10,
  // Focus stays on the first visible card and the row scrolls on every key, until it reaches its last
  // cards; then focus moves on across them
  focusMode: 'left',
  // Nothing left of the first card until the row first scrolls (it then wraps)
  emptyLeftAtStart: true,
  // Left / Right at most every KEY_DELAYS_MS.HORIZONTAL, in every row on every page
  keyDelay: KEY_DELAYS_MS.HORIZONTAL,
  unfocusedAlpha: UNFOCUSED_ROW_ALPHA,
};

// A row's height: card height + the title space + 30 below the cards (95 as HorizontalContainer rows,
// 100 since the title space grew to 70)
const RAIL_EXTRA_HEIGHT = ROW_TITLE_HEIGHT + 30;

// Rails start 80-110px from the screen's left edge on every page; 120 keeps a margin
const SCREEN_WIDTH = 1920;
const RAIL_SCREEN_LEFT = 120;

/**
 * Whether a rail is shown with the carousel. Rails chunked into a grid (itemsPerRow, e.g. playlists'
 * collection pages) stay HorizontalContainers. Episode rows are never a grid: parseSeasonData sets
 * itemsPerRow to the API's page length, which a page never exceeds. Rail types wedotv has no card for
 * are carousel rows of poster cards (isUnknownRailType).
 */
export const useCarousel = (rail) =>
  CAROUSEL_ENABLED &&
  (CAROUSEL_RAIL_TYPES.includes(rail.railType) ||
    // Poster cards need the items' orientation for their size
    (isUnknownRailType(rail.railType) && !!rail.items?.[0]?.orientation)) &&
  (!rail.itemsPerRow || rail.railType === RAIL_TYPES.EPISODE) &&
  rail.items?.length > 0;

/**
 * Card size and gap of a rail: CARD_SIZES[cardType], landscape or poster by the first item's
 * orientation, and the 20px gap from wedotv cards' 10px side margins.
 * @returns {{ cardWidth: number, cardHeight: number, gap: number }}
 */
export const getRailCardSize = ({ items, cardType = CARD_TYPES.POSTER }) => {
  const sizes = CARD_SIZES[cardType];
  const orientation = items && items.length ? items[0].orientation : undefined;

  if (!orientation) return { cardWidth: sizes?.width, cardHeight: sizes?.height, gap: ROW_GAP };
  return orientation === 'landscape'
    ? { cardWidth: sizes?.landscape_width, cardHeight: sizes?.landscape_height, gap: ROW_GAP }
    : { cardWidth: sizes?.poster_width, cardHeight: sizes?.poster_height, gap: ROW_GAP };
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
 * @param {{ size?, cardFor?, railHeight?, contentTop? }} [options] a card size, card builder, row
 *   height and space above the cards other than the rail type's (the VOD category cards)
 */
export const constructCarouselRail = (
  rail,
  index,
  isDetailsPlaylistAsset,
  railWidth,
  options = {}
) => {
  const { items, railType, cardType = CARD_TYPES.POSTER, railTitle, railItemsOptions } = rail;
  const { cardWidth, cardHeight, gap } =
    options.size || CAROUSEL_CARD_SIZES[railType] || getRailCardSize(rail);
  // Unknown rail types (see isUnknownRailType): poster cards, as wedotv shows them
  const cardFor = options.cardFor || CAROUSEL_CARDS[railType] || posterRowCard;
  // Rows ending in View More must not wrap (View More would sit between the last and first item).
  // Episode rows don't wrap either: a season reads from the first to the last episode.
  const endsWithViewMore = items[items.length - 1]?.type === RAIL_TYPES.VIEW_MORE;
  const wraps = CAROUSEL_WRAP && !endsWithViewMore && railType !== RAIL_TYPES.EPISODE;

  return {
    type: CarouselRail,
    collision: true,
    index,
    props: {
      ...CAROUSEL_RAIL_LAYOUT,
      railTitle,
      railHeight: options.railHeight ?? cardHeight + RAIL_EXTRA_HEIGHT,
      contentTop: options.contentTop ?? 0,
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

// Temporary switch (2026-12-07), to go back if the design is rejected: the VOD pages' categories
// (Movies, Series, Sports) as a carousel row of CategoryCards (a gradient and the title) instead of
// CategoryPicker's buttons. Off: the buttons again. Other category rails (series seasons, Live TV
// genres, collection pages) keep their buttons either way.
export const CATEGORY_CARDS_ENABLED = true;

// Narrower (385) and lower (215) than a landscape card; the row keeps space below the cards
const CATEGORY_CARD_SIZE = { cardWidth: 320, cardHeight: 140, gap: ROW_GAP };
// The row has no title: space above the cards (from the hero's cards above) about as much as below
// them (to the next rail's title)
const CATEGORY_ROW_TOP = 45;
const CATEGORY_ROW_HEIGHT = CATEGORY_ROW_TOP + CATEGORY_CARD_SIZE.cardHeight + 60;
const CATEGORY_ROW_WIDTH = 1760;

const categoryRowCard = (item) => ({ type: WedotvCategoryCard, item });

/** Whether a VOD page's category rail is shown as CategoryCards (see CATEGORY_CARDS_ENABLED) */
export const useCategoryCards = (rail) =>
  CAROUSEL_ENABLED &&
  CATEGORY_CARDS_ENABLED &&
  rail?.railType === RAIL_TYPES.CATEGORY &&
  rail.items?.length > 0;

/**
 * The VOD page's categories as a carousel row of CategoryCards (useCategoryCards(rail) must be true):
 * no title; Enter opens the category, as its button did.
 * @param {object} rail the parsed category rail (items: Category)
 * @param {number} index row index in its column
 */
export const constructCategoryRail = (rail, index) =>
  constructCarouselRail({ ...rail, railTitle: '' }, index, false, CATEGORY_ROW_WIDTH, {
    size: CATEGORY_CARD_SIZE,
    cardFor: categoryRowCard,
    railHeight: CATEGORY_ROW_HEIGHT,
    contentTop: CATEGORY_ROW_TOP,
  });

/**
 * Whether a rail is a banner shown as a BannerRow (one image) instead of a HorizontalContainer with one
 * BannerRailItem. Follows CAROUSEL_ENABLED, so switching the carousel off brings the old row back too.
 */
export const useBannerRow = (rail) =>
  CAROUSEL_ENABLED && rail.railType === RAIL_TYPES.BANNER && rail.items?.length > 0;

/**
 * A BannerRow for a banner rail (useBannerRow(rail) must be true): the banner image as wedotv's
 * bannerCard picks it.
 * @param {object} rail parsed banner rail (items: [Banner])
 * @param {number} index row index in its column
 */
export const constructBannerRow = (rail, index) => ({
  type: BannerRow,
  index,
  props: { imageSrc: rail.items[0].getCtvPoster(1080) },
});

// Off: Gallery's hero row is a HorizontalContainer of HeroRailItems again (independent of
// CAROUSEL_ENABLED, so the hero can be switched back on its own)
export const HERO_CAROUSEL_ENABLED = true;

// Hero row settings, matching the HorizontalContainer it replaces (Gallery's Bullets: 1760 wide,
// cards 385 wide with 15px margins on both sides)
const HERO_ROW_WIDTH = 1760;
const HERO_GAP = 30;

/**
 * Props for the hero carousel in Gallery: the hero items (GalleryItems) and the row's settings.
 * More items load near the end ($carouselLoadMore) while `hasMore` is true; the API has no has_more
 * flag, so that is until a page comes back empty. Meanwhile the row stops at its ends; once all
 * items are loaded it wraps (both ways). The carousel's index is always the item's index in the
 * list (wrapped), which Gallery reads sliderData.items[index] with for the big image.
 * @param {object[]} items the hero items (sliderData.items)
 * @param {{ hasMore?: boolean }} options
 */
export const heroCarouselProps = (items, { hasMore = false } = {}) => {
  const cardWidth = CARD_SIZES.HERO.width;
  const cardHeight = CARD_SIZES.HERO.height;
  const firstX = HERO_GAP / 2; // the old cards' left margin
  return {
    items,
    hasMore,
    cardConfig: heroRowCard,
    cardWidth,
    cardHeight,
    gap: HERO_GAP,
    // HorizontalContainer's rule: it scrolls once the focused card would end past the row's width
    visibleCount: Math.floor((HERO_ROW_WIDTH - firstX - cardWidth) / (cardWidth + HERO_GAP)) + 1,
    endCount: getEndCount(cardWidth, HERO_GAP),
    endWidth: HERO_ROW_WIDTH - firstX,
    // As the rows: focus on the first visible card, the row scrolls on every key
    focusMode: 'left',
    infinite: true,
    // Nothing left of the first card until the row first scrolls, like the old row
    emptyLeftAtStart: true,
    clipToVisible: false,
    // The hero list is short (about 10 items), so ask for the next page a few cards before the end
    loadMoreThreshold: 3,
    // Left / Right at most every KEY_DELAYS_MS.HORIZONTAL, as the rows
    keyDelay: KEY_DELAYS_MS.HORIZONTAL,
  };
};

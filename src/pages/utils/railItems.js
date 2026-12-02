import { Router } from '@lightningjs/sdk';
import LiveChannelRailItem from '../../components/RailItems/LiveChannelRailItem';
import {
  RAIL_TYPES,
  VIDEO_TYPES,
  CATEGORY_TYPES,
  ROUTES,
  IMAGE_SIZES,
  CARD_TYPES,
} from '../../constants/globalConstants';
import LandscapeRailItem from '../../components/RailItems/LandscapeRailItem';
import PosterRailItem from '../../components/RailItems/PosterRailItem';
import SportsEventsRailItem from '../../components/RailItems/SportsEventsRailItem';
import CategoryPickerItem from '../../components/CategoryPickerItem/CategoryPickerItem';
import EPGRailItems from '../../components/RailItems/EPGRailItems';
import HeroRailItem from '../../components/RailItems/HeroRailItems';
import CollectionRailItem from '../../components/RailItems/CollectionRailItem';
import BannerRailItem from '../../components/RailItems/BannerRailItem';
import { DetailService, EPGService } from '../../Services';
import ContinueWatchingRailItem from '../../components/RailItems/ContinueWatchingRailItem';
import ViewMoreRailItem from '../../components/RailItems/ViewMoreRailItem';
import { formatTimeHMS } from '../Player/utils';

export const railItemConstructor = (railItems, railType, railItemsOptions, cardType, isDetailsPlaylistAsset) => {
  // EPG rows aren't one card per item (see constructEPGS)
  if (railType === RAIL_TYPES.EPGS) return constructEPGS(railItems, railItemsOptions, cardType);

  if (!(railType in CARD_BUILDERS)) {
    console.warn('unknown rail type:', railType, ', defaulting to simple rail items');
  }
  return railItems.map((railItem, index) =>
    toCardConfig(railItem, index, railType, railItemsOptions, cardType, isDetailsPlaylistAsset)
  );
};

/**
 * The template for one card of a rail: component, props and callbacks.
 * railItemConstructor builds a rail's cards with it, and a carousel can build one card at a time.
 */
export const toCardConfig = (railItem, index, railType, railItemsOptions, cardType, isDetailsPlaylistAsset) => {
  const build = CARD_BUILDERS[railType] || CARD_BUILDERS.default;
  return build(railItem, index, railItemsOptions, cardType, isDetailsPlaylistAsset);
};

const posterCard = (railItem, index, railItemsOptions, cardType, isDetailsPlaylistAsset) => ({
  type: railItem.type !== RAIL_TYPES.VIEW_MORE ? PosterRailItem : ViewMoreRailItem,
  collision: true,
  w: 270,
  flexItem: {
    marginLeft: 10,
    marginRight: 10,
    marginTop: 10,
    marginBottom: 10,
  },
  ...railItemsOptions,
  props: {
    ...(railItem.type !== RAIL_TYPES.VIEW_MORE && {
      itemTitle: railItem.title ? railItem.title : '',
      imageSrc:
        railItem.orientation === 'landscape'
          ? railItem.getLandscapePoster(IMAGE_SIZES.S).src
          : railItem.getPortraitPoster(IMAGE_SIZES.S).src,
    }),
    ...(railItem.type === RAIL_TYPES.VIEW_MORE && { cardType }),
    itemType: railItem.type,
    index: index,
    callback: () => {

      let storeRoute = true
      const lastRoute = Router.getHistory()?.at(-1)?.hash
      const wasInDetailsPage = lastRoute?.includes('details')
      if (isDetailsPlaylistAsset && wasInDetailsPage) storeRoute = false
      railItem.type === RAIL_TYPES.EPISODE
        ? Router.navigate(railItem.url, { episodeId: railItem.id, title: railItem.title })
        : Router.navigate(railItem.url, storeRoute);
    },
    orientation: railItem.orientation,
  },
});

const collectionCard = (railItem, index, railItemsOptions) => ({
  type: CollectionRailItem,
  collision: true,
  w: 420,
  flexItem: {
    marginLeft: 10,
    marginRight: 10,
    marginTop: 10,
    marginBottom: 10,
  },
  ...railItemsOptions,
  props: {
    itemTitle: railItem.title ? railItem.title : '',
    imageSrc: railItem?.getLandscapePoster?.(IMAGE_SIZES.S)?.src || '',
    itemType: railItem.type,
    index,
    callback: () => {
      Router.navigate(railItem.url);
    },
  },
});

const constructEPGS = (railItems, railItemsOptions, cardType) => {
  let items = [];

  items.push(
    ...railItems.map((railItem, index) => {
      const year = new Date(railItem.startTime).getFullYear();
      const width = year < 2023 ? 12000 : railItem.getDuration() * 8.33;

      return {
        collision: true,
        type: EPGRailItems,
        w: width,
        h: 95,
        ...railItemsOptions,
        props: {
          ...railItem,
          index,
        },
      };
    })
  );

  return items;
};

// What Enter / click on a hero card does: open the item's page, or play it (trailer, live stream).
// Used by the old hero card (heroCard) and the hero carousel (Gallery).
export const heroSelect = async (railItem) => {
  switch (railItem.type) {
    case CATEGORY_TYPES.MOVIE: {
      Router.navigate(`${ROUTES.MOVIE_DETAILS}/${railItem.id}`);
      break;
    }
    case CATEGORY_TYPES.SERIE: {
      Router.navigate(`${ROUTES.SERIES_DETAILS}/${railItem.id}`);
      break;
    }
    case CATEGORY_TYPES.EVENT: {
      Router.navigate(`${ROUTES.EVENT_DETAILS}/${railItem.id}`);
      break;
    }
    case CATEGORY_TYPES.TRAILER: {
      Router.navigate(ROUTES.PLAYER, {
        videoUrl: railItem.trailerUrl ?? railItem.videoUrl,
        duration: railItem.duration,
      });
      break;
    }
    case CATEGORY_TYPES.COLLECTION:
    case CATEGORY_TYPES.PLAYLIST: {
      Router.navigate(`${ROUTES.COLLECTION}/${`${railItem.id}`}`);
      break;
    }
    case CATEGORY_TYPES.LIVESTREAM: {
      const epgProgram = await EPGService.getGenresCategory('', '', railItem.id);
      const epgStreamSrc = epgProgram[0].url;

      Router.navigate(ROUTES.PLAYER, {
        videoUrl: epgStreamSrc,
        duration: 0,
        videoType: VIDEO_TYPES.STREAM_NOW,
      });
      break;
    }
    default:
      console.warn('unknown category type:', railItem.type);
  }
};

// The video a focused hero card plays behind the gallery
export const heroTrailerUrl = (railItem) =>
  railItem.type === RAIL_TYPES.TRAILER ? railItem.trailerUrl : railItem.videoUrl;

const heroCard = (railItem, index, railItemsOptions) => {
  return {
    type: HeroRailItem,
    collision: true,
    flexItem: {
      marginLeft: 15,
      marginRight: 15,
    },
    ...railItemsOptions,
    props: {
      index,
      imageSrc: railItem.getLandscapePoster(IMAGE_SIZES.S).src,
      callback: () => heroSelect(railItem),
      url: heroTrailerUrl(railItem),
    },
  };
};

const padNumber = (number) => String(number).padStart(2, '0');

// "S01 E01 - title", from meta.series season/episode; just the title when either is missing.
const getEpisodeTitle = ({ title = '', seasonNumber, episodeNumber }) =>
  seasonNumber && episodeNumber
    ? `S${padNumber(seasonNumber)} E${padNumber(episodeNumber)} - ${title}`
    : title;

const episodeCard = (railItem, index, railItemsOptions) => ({
  type: LandscapeRailItem,
  collision: true,
  flexItem: {
    marginLeft: 10,
    marginRight: 10,
    marginTop: 10,
    marginBottom: 10,
  },
  ...railItemsOptions,
  props: {
    itemTitle: getEpisodeTitle(railItem),
    itemSummary: railItem.summary,
    itemDescription: railItem.description,
    durationString: railItem.durationString,
    year: railItem.year,
    imageSrc: railItem?.getThumbnailImage?.(IMAGE_SIZES.M).src,
    index,
    // Returns the request, so the card can show a loader until it's done
    callback: () => {
      const hash = Router.getActiveHash()
      return DetailService.getAdCues(railItem.id, railItem.seriesId, railItem.videoUrl).then(
        ({ data: result }) => {
          if (hash === Router.getActiveHash()) {
            Router.navigate(ROUTES.PLAYER, {
              videoUrl: result?.entry[0]?.files?.url ?? railItem.src,
              videoId: railItem.id,
              duration: railItem.duration,
              videoType: VIDEO_TYPES.SERIES,
              seriesID: railItem.seriesId,
              seasonId: railItem.seasonId,
              ssai: result?.entry[0]?.extensions?.ssai ?? railItem.ssai,
              episodeTitle: railItem.title,
              seasonNumber: railItem.seasonNumber,
              episodeNumber: railItem.episodeNumber,
            });
          }
        }
      );
    },
  },
});

const sportsLiveCard = (railItem, index, railItemsOptions) => ({
  w: 350,
  type: SportsEventsRailItem,
  collision: true,
  flexItem: {
    marginLeft: 10,
    marginRight: 10,
    marginTop: 10,
    marginBottom: 10,
  },
  ...railItemsOptions,
  props: {
    itemTitle: railItem.title,
    itemDescription: railItem.description,
    itemDateWithTime: railItem.dateWithTime,
    imageSrc: railItem.getLandscapePoster().src,
    radius: 9,
    strokeWidth: 4,
    index,
    callback: () => {
      Router.navigate(railItem.url);
    },
    ...railItemsOptions.props,
  },
});

// LIVETV
const liveChannelCard = (railItem, index, railItemsOptions) => {
  return {
    w: 260,
    h: 100,
    type: LiveChannelRailItem,
    flexItem: {
      marginLeft: 10,
      marginRight: 10,
      marginTop: 10,
      marginBottom: 10,
    },
    channelInfo: railItem,
    ...railItemsOptions,
    props: {
      itemTitle: railItem.title,
      itemDescription: railItem.description,
      itemDateWithTime: railItem.dateWithTime,
      imageSrc: railItem.getLandscapePoster().src,
      radius: 9,
      strokeWidth: 4,
    },
  };
};

const categoryCard = (railItem, index, railItemsOptions) => {
  return {
    type: CategoryPickerItem,
    flexItem: {
      marginLeft: 7,
      marginRight: 7,
    },
    collision: true,
    ...railItemsOptions,
    props: {
      itemInfo: railItem,
      callback: railItem.navigateToLink,
      w: 240,
      h: 55,
      radius: 10,
      strokeWidth: 2,
      index: index,
    },
  };
};

// Banner
const bannerCard = (railItem, index, railItemsOptions) => ({
  type: BannerRailItem,
  w: 1760,
  flexItem: {
    marginLeft: 10,
    marginRight: 10,
    marginTop: 10,
    marginBottom: 10,
  },
  ...railItemsOptions,
  props: {
    itemTitle: railItem.title ? railItem.title : '',
    imageSrc: railItem.getCtvPoster(1080),
    itemType: railItem.type,
    callback: () => { },
  },
});

const continueWatchingCard = (railItem, index, railItemsOptions, enableProgressBar = false) => ({
  type: railItem.type !== RAIL_TYPES.VIEW_MORE ? ContinueWatchingRailItem : ViewMoreRailItem,
  collision: true,
  flexItem: {
    marginLeft: 10,
    marginRight: 10,
    marginTop: 10,
    marginBottom: 10,
  },
  ...railItemsOptions,
  props: {
    duration: railItem.duration,
    position: railItem.position,
    progress: railItem.progress,
    ...(railItem.type !== RAIL_TYPES.VIEW_MORE && {
      itemTitle: railItem.title ? railItem.title : '',
      imageSrc: railItem.getLandscapePoster(IMAGE_SIZES.S).src,
    }),
    ...(railItem.type === RAIL_TYPES.VIEW_MORE && { cardType: CARD_TYPES.CONTINUE_WATCHING }),
    itemType: railItem.type,
    index: index,
    ...(railItem.type !== RAIL_TYPES.VIEW_MORE && { enableProgressBar }),
    callback: () => {
      Router.navigate(railItem.url);
    },
  },
});

// Card builder per rail type: (railItem, index, railItemsOptions, cardType, isDetailsPlaylistAsset)
const CARD_BUILDERS = {
  [RAIL_TYPES.MOVIE]: posterCard,
  [RAIL_TYPES.SERIE]: posterCard,
  [RAIL_TYPES.SPORT]: posterCard,
  [RAIL_TYPES.SEARCH]: posterCard,
  [RAIL_TYPES.EPISODE]: episodeCard,
  [RAIL_TYPES.SPORT_LIVE]: sportsLiveCard,
  [RAIL_TYPES.LIVETV]: liveChannelCard,
  [RAIL_TYPES.CATEGORY]: categoryCard,
  [RAIL_TYPES.HERO]: heroCard,
  [RAIL_TYPES.COLLECTION]: collectionCard,
  [RAIL_TYPES.BANNER]: bannerCard,
  [RAIL_TYPES.CONTINUE_WATCHING]: (railItem, index, options) =>
    continueWatchingCard(railItem, index, options, true),
  [RAIL_TYPES.FAVORITES]: (railItem, index, options) => continueWatchingCard(railItem, index, options),
  // Unknown rail types: poster cards, without the details-page check (as before)
  default: (railItem, index, options, cardType) => posterCard(railItem, index, options, cardType),
};

/**
 * Whether wedotv has a card of its own for a rail type. Any other rail type is shown with poster
 * cards (CARD_BUILDERS.default).
 */
export const hasOwnCardBuilder = (railType) => railType in CARD_BUILDERS;

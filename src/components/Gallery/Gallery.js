import { Lightning, VideoPlayer, Registry, Router } from '@lightningjs/sdk';
import GalleryItem from '../GalleryItem/GalleryItem';
import { heroBackgroundSize } from '../../utils/imageSize';
import HorizontalContainer from '../HorizontalContainer/HorizontalContainer';
import { Carousel } from '../Carousel';
import { railItemConstructor, heroSelect, heroTrailerUrl } from '../../pages/utils/railItems';
import { HERO_CAROUSEL_ENABLED, heroCarouselProps } from '../../pages/utils/carouselRails';
import { loader, unloader } from '../Player/HLS';
import { animate } from '../../utils/appUtils';

// Hero carousel: a focused card plays its video once focus rests on it this long (as HeroRailItem)
const TRAILER_DELAY = 300;

// The old row (HorizontalContainer at x 75, cards with 15px margins): the first card at x 90.
// zIndex 3 as HeroRailItem's: the cards draw over the hole punched for the trailer video.
const HERO_ROW = { x: 90, y: 820 - 265, zIndex: 3 };

const isDidomiVisible = () => !!(window.Didomi && window.didomiVisible);

export default class Gallery extends Lightning.Component {
  _sliderIndex = 0;
  _trailerPlayAttempted = false
  _props = {
    sliderData: [],
    parentState: null,
    // () => Promise of the next page of hero items ({ items }; none left: no items). The service
    // also adds them to sliderData.items. Hero carousel only (the old row's page loads them).
    fetchMore: null,
  };

  static _template() {
    return {
      x: 0,
      y: 0,
      w: 1920,
      h: 800,
      HeroSection: {
        type: GalleryItem,
      },
      // The row of small cards: the carousel (HERO_CAROUSEL_ENABLED) or the old HorizontalContainer
      Bullets: HERO_CAROUSEL_ENABLED
        ? { type: Carousel, ...HERO_ROW } // (its own collision: 2 passes the pointer to the cards)
        : {
          type: HorizontalContainer,
          collision: true,
          props: {
            y: 820 - 265,
            x: 75,
            w: 1760,
            h: 215,
          },
        },
    };
  }

  set props(props) {
    const previousSliderData = this._props.sliderData;
    this._props = { ...this._props, ...props };
    const { sliderData, parentState } = this._props;

    // Hero carousel: the same hero items with other props (Home sets bgY on every move between the
    // hero and the rails) keep the row where it is; the new bgY applies to the next item shown. New
    // hero items (first load, feed refresh, another vod type) start again at the first card.
    if (HERO_CAROUSEL_ENABLED && sliderData === previousSliderData) return;

    this._sliderIndex = 0;
    if (!HERO_CAROUSEL_ENABLED) this._Bullets._focusedIndex = 0;

    this._Info.patch({
      GalleryButton: undefined,
      Summary: undefined,
      TopSection: { SummSub: undefined },
      Metadata: {
        visible: false,
      },
    });

    if (HERO_CAROUSEL_ENABLED) {
      // Starts at the first card (setItems), which shows it above if the hero has focus. More items
      // may come while the page gave a way to load them.
      this._Bullets.props = heroCarouselProps(sliderData.items, {
        hasMore: typeof this._props.fetchMore === 'function',
      });
      return;
    }

    const parsedItems = railItemConstructor(sliderData.items, 'HeroRails', {});

    this._Bullets.patch({
      props: {
        items: parsedItems,
        parentState,
      },
    });
  }

  // Hero carousel: what each HeroRailItem did on focus, done here for the focused item. The big
  // image and info change at once; the video starts once focus rests on the card (TRAILER_DELAY),
  // and any video of the card before stops.
  _showHeroItem(index) {
    const item = this._props.sliderData?.items?.[index];
    if (!item) return;
    this._stopHeroTrailer();
    this.$changeGalleryItem(index);
    this._trailerTimeout = Registry.setTimeout(() => {
      this._trailerTimeout = null;
      this.fireAncestors('$punchHoleTV', 350, 0, 1570, 883, 0);
      this.$playTrailer(heroTrailerUrl(item));
    }, TRAILER_DELAY);
  }

  _stopHeroTrailer() {
    if (this._trailerTimeout) {
      Registry.clearTimeout(this._trailerTimeout);
      this._trailerTimeout = null;
    }
    this.fireAncestors('$unpunchHole');
    this.$stopVideo();
  }

  // The carousel also reports focus while the hero isn't focused (new items, attach): only a
  // focused hero shows the item
  $carouselFocusChanged(item, index) {
    if (this.hasFocus()) this._showHeroItem(index);
  }

  // Pointer on a hero card: the page focuses the hero (as HorizontalContainer's $handleItemHover),
  // which shows the card through _focus, or here when the hero already had focus
  $carouselHovered(item, index) {
    if (!Router.isNavigating()) Router.focusPage();
    const hadFocus = this.hasFocus();
    this.fireAncestors('$handleStateHover', 0, this._props.parentState);
    if (hadFocus && index !== this._sliderIndex) this._showHeroItem(index);
  }

  // Focus near the last hero card: the next page of hero items. The service adds them to
  // sliderData.items (what $changeGalleryItem reads); the carousel gets every item of that list it
  // doesn't have yet, so its indexes stay those of the list even if the props were set again (feed
  // refresh) while the request ran. No more pages once a page comes back empty (or fails).
  async $carouselLoadMore() {
    const { fetchMore, sliderData } = this._props;
    if (typeof fetchMore !== 'function') return;
    let page = null;
    try {
      page = await fetchMore();
    } catch (error) {
      console.warn('Loading more hero items failed:', error?.message);
    }
    // Other hero items meanwhile (feed refresh, another vod type): their carousel started fresh
    // with them, and this page isn't theirs
    if (this._props.sliderData !== sliderData) return;
    const items = sliderData?.items || [];
    const newItems = items.slice(this._Bullets.items.length);
    // No more pages: the row wraps from now on
    this._Bullets.appendItems(newItems, { hasMore: page?.items?.length > 0 });
  }

  $carouselItemSelected(item) {
    if (isDidomiVisible()) return;
    this.$stopVideo();
    heroSelect(item);
  }

  // While the consent dialog is open no key reaches the hero (the old row and cards ignored them)
  _captureKey() {
    return HERO_CAROUSEL_ENABLED && isDidomiVisible();
  }

  _focus() {
    if (HERO_CAROUSEL_ENABLED) this._showHeroItem(this._Bullets.focusIndex);
  }

  get _HeroSection() {
    return this.tag('HeroSection');
  }

  get _Info() {
    return this.tag('HeroSection.Info');
  }

  get _Bullets() {
    return this.tag('Bullets');
  }

  _handleDidomiVisibilityChanged = ({ detail }) => {
    if (!detail.visible && this._trailerPlayAttempted) {
      Registry.setTimeout(() => {
        VideoPlayer.play();
        animate(this._HeroSection._BackgroundImage, 'alpha', 0);
        this._trailerPlayAttempted = false;
      }, 500);
    }
  }

  _firstEnable() {
    Registry.addEventListener(document, 'didomiVisibilityChanged', this._handleDidomiVisibilityChanged);
  }

  _enable() {
    VideoPlayer.position(0, 380);
    VideoPlayer.size(1540, 883);
    VideoPlayer.consumer(this);
    VideoPlayer.loader(loader);
    VideoPlayer.unloader(unloader);
  }

  _disable() {
    if (this._trailerTimeout) {
      Registry.clearTimeout(this._trailerTimeout);
      this._trailerTimeout = null;
    }
    Registry.removeEventListener(document, 'didomiVisibilityChanged', this._handleDidomiVisibilityChanged);
  }

  $videoPlayerCanPlay() {
    if (window.didomiVisible) {
      VideoPlayer.pause()
      this._trailerPlayAttempted = true;
      return
    }
    VideoPlayer.play()
    animate(this._HeroSection._BackgroundImage, 'alpha', 0);
  }

  $playTrailer(url) {
    this._trailerPlayAttempted = false;
    VideoPlayer.loop(true);
    VideoPlayer.open(url);
  }

  $stopVideo() {
    VideoPlayer.clear();
  }

  $changeGalleryItem(index) {
    const { sliderData, bgY } = this._props;
    this._sliderIndex = index;
    this._HeroSection.patch({
      props: {
        badgeText: sliderData.items[index].badgeText,
        galleryItem: sliderData.items[index],
        infoY: 160,
        bgY: bgY,
        badgeY: -50,
      },
    });

    this._HeroSection._BackgroundImage.visible = false;

    this._HeroSection._BackgroundImage.patch({
      visible: true,
      w: 1570,
      h: 883,
      src: sliderData.items[index].getLandscapePoster(heroBackgroundSize())?.src,
      alpha: 1,
    });
  }

  _unfocus() {
    super._inactive();
    if (HERO_CAROUSEL_ENABLED) this._stopHeroTrailer();
    this.$changeGalleryItem(this._sliderIndex);
  }

  _getFocused() {
    return this._Bullets;
  }

  _handleScroll(event) {
    if (window.Didomi && window.didomiVisible) {
      return true;
    }

    if (event.deltaY > 0) {
      this.fireAncestors('$setStateOnScroll', this._props.scrollDownState);
    }
  }
}

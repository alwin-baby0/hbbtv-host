import { Colors, Lightning, Router, Utils, VideoPlayer } from '@lightningjs/sdk';
import LiveTVPreview from '../../components/LiveTVPreview/LiveTVPreview';
import CategoryPicker from '../../components/CategoryPicker/CategoryPicker';
import EpgGrid from '../../components/EpgGrid/EpgGrid.js';
import { eventTrackPayload } from '../../utils/device';
import colors from '../../../reskin/colors.json';
import {
  EVENT_NAMES,
  IMG_PATH,
  ROUTES,
  TRANSLATIONS,
  VIDEO_TYPES,
} from '../../constants/globalConstants';
import { t, hideElementsAndCheckCmp } from '../../utils';
import { epgStore } from './epgStore';

export default class LiveTV extends Lightning.Component {
  _props = {};
  focusedState = '';

  static _template() {
    return {
      Wrapper: {
        h: 1080,
        w: 1920,
        Column: {
          type: LiveTVPreview,
          w: 1700,
          h: 415,
        },
        Categories: {
          type: CategoryPicker,
          props: {
            x: 110,
            y: 580,
            parentState: 'Categories',
          },
        },
        // The EPG: logos at x 110, programmes at x 300, both from y 745
        Grid: {
          type: EpgGrid,
          x: 110,
          y: 745,
        },
      },
    };
  }

  // A channel in the preview from the store's data, without a request. The stream is switched only if
  // it's another channel; the programme info comes from the loaded programmes (when the channel's
  // programmes arrive later, then).
  _previewChannel(channel, programme = epgStore.liveProgramme(channel.id)) {
    this._previewChannelId = channel.id;
    const player = this._LiveSectionPlayer;
    // A new stream only for another channel: not when this one plays, or was already asked for and is
    // still loading (or failed). Each restart rebuilds the hls.js player.
    if (channel.url !== this._previewUrl && !player._isPlayingTheSameChannel(channel.url)) {
      this._previewUrl = channel.url;
      player._updateChannel(channel.url);
    }
    if (this._unwaitPreview) this._unwaitPreview();
    this._unwaitPreview = null;
    if (programme) {
      this._showPreviewInfo(channel, programme);
      return;
    }
    // Programmes not loaded yet: fill the info when they are
    this._unwaitPreview = epgStore.onChange((change) => {
      if (!change.programmes.includes(channel.id)) return;
      this._unwaitPreview();
      this._unwaitPreview = null;
      const live = epgStore.liveProgramme(channel.id);
      if (live) this._showPreviewInfo(channel, live);
    });
  }

  _showPreviewInfo(channel, programme) {
    // When this programme ends, the next one's text (the stream goes on; nothing is fetched)
    clearTimeout(this._previewEnd);
    const untilEnd = programme.end - Date.now();
    if (untilEnd > 0 && untilEnd < 24 * 60 * 60 * 1000) {
      this._previewEnd = setTimeout(() => {
        if (this._previewChannelId !== channel.id) return;
        const next = epgStore.liveProgramme(channel.id);
        if (next && next.id !== programme.id) this._showPreviewInfo(channel, next);
      }, untilEnd + 1000);
    }
    this.$updateChannelInfo(
      {
        id: programme.id,
        title: programme.title,
        summary: programme.summary,
        startTime: programme.start,
        endTime: programme.end,
      },
      null,
      channel.id
    );
  }

  // Focus stayed 500 ms on a programme: its channel goes to the preview. The preview plays the
  // channel's live stream, so its text shows what is on now (the focused card shows its own title and
  // time). The same channel isn't restarted.
  $epgFocusSettled(channel) {
    this._previewChannel(channel);
  }

  // Enter or click on a programme: the channel's live stream in the player
  $epgSelect(channel) {
    if (!channel.url) return;
    VideoPlayer.close();
    this._previewUrl = null;
    const hash = Router.getActiveHash();
    setTimeout(() => {
      this.fireAncestors('$unpunchHole');
      if (hash === Router.getActiveHash()) {
        Router.navigate(ROUTES.PLAYER, {
          videoUrl: channel.url,
          duration: 0,
          videoType: VIDEO_TYPES.STREAM_NOW,
          shouldSaveProgress: false,
        });
      }
    }, 500);
  }

  // A genre (or ALL) from the categories. The store opens its channel list (programmes come from the
  // cache; only channels not seen yet are fetched, the visible rows first); the grid starts fresh on
  // it and the preview plays its first channel. Of quick successive choices only the last is applied.
  async _switchGenre(value) {
    const token = (this._genreToken = (this._genreToken || 0) + 1);
    await epgStore.openList({ genre: value !== 'all' ? value : undefined });
    if (token !== this._genreToken) return;
    this._Grid.reset();
    const channel = epgStore.channels()[0];
    if (channel) this._previewChannel(channel);
  }

  // The mouse focused a card or logo: the page's focus goes to the grid
  $epgHovered() {
    if (this.focusedState === 'EPGS') return;
    if (!Router.isNavigating()) Router.focusPage();
    this._setState('EPGS');
    this.focusedState = 'EPGS';
  }

  set props(props) {
    this._props = { ...this._props, ...props };

    this.fireAncestors('$setNavbarVisibility', true);

    eventTrackPayload(EVENT_NAMES.BROWSE_CHANNELS, 4);
  }

  $updateChannelInfo(matchingEntry, channelInfo, channelId) {
    const isProgramChannel = (channel) => String(channel.id) === String(channelId);
    const channelImage = epgStore.channels().find(isProgramChannel) || epgStore.channel(channelId);

    this._Column.props = {
      ...matchingEntry,
      channelInfo: channelInfo,
      channelImage,
    };
  }

  _firstEnable() {
    hideElementsAndCheckCmp()
    this.fireAncestors('$punchHoleTV');
    this._Grid.props = {
      assets: {
        liveIcon: Utils.asset(IMG_PATH.PLAY_BTN_LIVE),
        logoBackground: Utils.asset(IMG_PATH.LIVE_CHANNEL_BG),
      },
      nowLabel: t(TRANSLATIONS.NOW)?.toUpperCase(),
      nowColor: Colors(colors.focusEpg).get(),
      keysBlocked: () => !!(window.Didomi && window.didomiVisible),
    };
    // The page's own containers let the pointer reach the grid (Lightning only searches through
    // elements with collision set)
    this.tag('Wrapper').collision = 2;
    // Browsers block video with sound until the user has clicked or pressed a key (TVs don't): a
    // preview started on load (e.g. after a reload) stays paused. The first key or click on Live TV
    // resumes it.
    const resume = () => {
      const video = document.querySelector('video');
      if (video && video.paused && video.src && Router.getActiveHash()?.startsWith(ROUTES.LIVE)) {
        VideoPlayer.play();
      }
    };
    window.addEventListener('keydown', resume, true);
    window.addEventListener('click', resume, true);
    // The preview starts in _active (runs next)
    this._setState('Categories');
    this.focusedState = 'Categories';
  }

  async _active() {
    this.fireAncestors('$setNavbarVisibility', true);

    eventTrackPayload(EVENT_NAMES.BROWSE_CHANNELS, 4);
    // Back from the player: the focused channel; otherwise the list's first one. Started after this
    // activation: LiveTVPlayer's own _active (it runs after the page's) pauses the video, which would
    // stop a stream opened now.
    const channel = this._Grid.focusedChannel || epgStore.channels()[0];
    clearTimeout(this._previewStart);
    if (channel) this._previewStart = setTimeout(() => this._previewChannel(channel), 0);
  }

  _disable() {
    VideoPlayer.clear();
    this._previewUrl = null;
  }

  _handleBack() {
    if (window.Didomi && window.didomiVisible) {
      return true;
    }

    Router.setHistory([]);
    Router.navigate(ROUTES.HOME);
  }

  _inactive() {
    this.fireAncestors('$unpunchHole');
    this._previewUrl = null;
  }

  $updateChannels(val) {
    return this._switchGenre(val.itemInfo.data.value);
  }

  get id() {
    return 'LiveTV';
  }

  get _Column() {
    return this.tag('Column');
  }

  get _Categories() {
    return this.tag('Categories');
  }

  get _Grid() {
    return this.tag('Grid');
  }

  get _LiveSectionPlayer() {
    return this.tag('Column.LiveSection.Player');
  }

  // The mouse over the categories (they report their state name). Without a name there is no state
  // to go to: the grid reports the mouse with $epgHovered.
  $handleStateHover(index, stateName = null) {
    if (!stateName) return;
    this._setState(stateName);
    this.focusedState = stateName;
  }

  static _states() {
    return [
      class Categories extends this {
        // Focus on the categories plays the list's first channel once it stays there (500 ms, as on
        // the grid): passing through to a genre doesn't start a stream. On page open _active starts
        // the preview sooner (this state starts before LiveTVPlayer's _active pauses the video).
        $enter() {
          const channel = epgStore.channels()[0];
          clearTimeout(this._previewStart);
          if (channel) this._previewStart = setTimeout(() => this._previewChannel(channel), 500);
        }

        $exit() {
          clearTimeout(this._previewStart);
        }

        _getFocused() {
          return this._Categories;
        }

        _handleUp() {
          if (window.Didomi && window.didomiVisible) {
            return true;
          }

          if (!Router.isNavigating()) {
            Router.focusWidget(ROUTES.MENU_WIDGET);
          }
        }

        _handleDown() {
          if (window.Didomi && window.didomiVisible) {
            return true;
          }

          if (this._Grid.canEnter()) {
            this._setState('EPGS');
            this.focusedState = 'EPGS';
          }
        }
      },

      class EPGS extends this {
        // Coming into the EPG from the categories: back where focus was, or the first row's live
        // programme
        $enter() {
          this._Grid.enter();
        }

        _getFocused() {
          return this._Grid;
        }

        // Back moves focus to the categories, like Up from the first row; Back on the categories goes
        // Home (the page's _handleBack)
        _handleBack() {
          if (window.Didomi && window.didomiVisible) {
            return true;
          }

          this._setState('Categories');
          this.focusedState = 'Categories';
        }

        _handleUp() {
          if (window.Didomi && window.didomiVisible) {
            return true;
          }

          this._setState('Categories');
          this.focusedState = 'Categories';
        }
      },
    ];
  }
}

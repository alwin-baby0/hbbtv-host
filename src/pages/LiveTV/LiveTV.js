import { Colors, Lightning, Router, VideoPlayer } from '@lightningjs/sdk';
import LiveTVPreview from '../../components/LiveTVPreview/LiveTVPreview';
import { EPGService } from '../../Services';
import VerticalContainer from '../../components/VerticalContainer/VerticalContainer';
import LiveChannelRailItem from '../../components/RailItems/LiveChannelRailItem';
import { constructRails } from '../utils';
import HorizontalContainer from '../../components/HorizontalContainer/HorizontalContainer';
import CategoryPicker from '../../components/CategoryPicker/CategoryPicker';
import EPGTimeSlot from './components/EPGTimeSlot';
import EPGContainer from '../../components/EPGContainer/EPGContainer';
import { eventTrackPayload } from '../../utils/device';
import colors from '../../../reskin/colors.json';
import { EVENT_NAMES, ROUTES, TRANSLATIONS, VIDEO_TYPES } from '../../constants/globalConstants';
import { t, clamp, hideElementsAndCheckCmp } from '../../utils';
import { Utils } from '@lightningjs/sdk';
import EpgGrid from '../../components/EpgGrid/EpgGrid.js';
import { IMG_PATH } from '../../constants/globalConstants';
import { USE_NEW_GRID } from './gridSwitch';
import { epgStore } from './epgStore';

export default class LiveTV extends Lightning.Component {
  _props = {
    lastId: 0,
  };
  pixelPerHour = 500; // Pixels per hour for EPG time slots
  channelUpdateInterval = null;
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
        Channels: {
          clipping: true,
          y: 745,
          w: 180,
          h: 360,
          x: 110,
          type: VerticalContainer,
        },
        EPGChannels: {
          y: 665,
          x: 290,
          w: 1620,
          h: 460,
          clipping: true,
          TimeSlot: {
            h: 50,
            w: 1615,
            x: 10,
            type: HorizontalContainer,
            clipping: true,
          },
          EPGData: {
            clipping: true,
            y: 80,
            w: 1615,
            h: 360,
            x: 10,
            type: EPGContainer,
            props: {
              w: 1615,
              parentState: 'EPGS',
              page: ROUTES.LIVE,
            },
          },
          Flag: {
            flex: { direction: 'column', justifyContent: 'center', alignItems: 'center' },
            Now: {
              x: -40,
              h: 35,
              rect: true,
              color: Colors(colors.focusEpg).get(),
              shader: {
                type: Lightning.shaders.RoundedRectangle,
                radius: 18,
              },
              flex: { direction: 'column', justifyContent: 'center', alignItems: 'center' },
              Text: {
                shader: {
                  type: Lightning.shaders.RoundedRectangle,
                  radius: 0,
                },
                h: 22,
                text: {
                  text: '',
                  fontSize: 18,
                  fontFace: 'Montserrat-SemiBold',
                  lineHeight: 21,
                },
              },
            },
            NowLine: {
              x: -40,
              rect: true,
              color: Colors(colors.focusEpg).get(),
              h: 400,
              w: 5,
              zIndex: 100,
            },
          },
          ProgressScroll: {
            rect: true,
            color: Colors('#D9D9D9').alpha(0.2).get(),
            h: 5,
            w: 1615,
            x: 10,
            y: 50,
            Progress: {
              rect: true,
              color: Colors('#D9D9D9').get(),
              h: 5,
              w: 180,
            },
          },
        },
        // New grid (USE_NEW_GRID): logos at x 110, programmes at x 300, both from y 745
        NewGrid: {
          type: EpgGrid,
          x: 110,
          y: 745,
          visible: false,
        },
      },
    };
  }

  // New grid: a channel in the preview from the store's data, without the request today's preview
  // makes for it (C1). The stream is switched only if it's another channel; the programme info comes
  // from the loaded programmes (when the channel's programmes arrive later, then).
  _previewChannel(channel, programme = epgStore.liveProgramme(channel.id)) {
    this._previewChannelId = channel.id;
    const player = this._LiveSectionPlayer;
    if (!player._isPlayingTheSameChannel(channel.url)) player._updateChannel(channel.url);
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

  // New grid: focus stayed 500 ms on any programme: its channel goes to the preview (user, 2 Dec 2026;
  // today only a live programme does). The preview plays the channel's live stream, so its text shows
  // what is on now (the focused card shows its own title and time). The same channel isn't restarted.
  $epgFocusSettled(channel) {
    this._previewChannel(channel);
  }

  // New grid: Enter or click on a programme: the channel's live stream in the player (as today's card)
  $epgSelect(channel) {
    if (!channel.url) return;
    VideoPlayer.close();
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

  // New grid: a genre (or ALL) from the categories. The store opens its channel list (programmes come
  // from the cache; only channels not seen yet are fetched, the visible rows first); the grid starts
  // fresh on it and the preview plays its first channel. Of quick successive choices only the last is
  // applied.
  async _switchGenre(value) {
    const token = (this._genreToken = (this._genreToken || 0) + 1);
    await epgStore.openList({ genre: value !== 'all' ? value : undefined });
    if (token !== this._genreToken) return;
    this._NewGrid.reset();
    const channel = epgStore.channels()[0];
    if (channel) this._previewChannel(channel);
  }

  // New grid: the mouse focused a card or logo: the page's focus goes to the grid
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
    if (USE_NEW_GRID) return;
    // filteredChannelsItems is null if the channel request returned nothing
    const focusedChannel = EPGService.filteredChannelsItems?.[
      this._Channels._focusedIndex !== -1 ? this._Channels._focusedIndex : 0
    ];
    if (focusedChannel) this.$updateChannel(focusedChannel);

    this.createTimeArray(EPGService.startTime, EPGService.endTime).then((result) => {
      const calculatedPixels = (result.startMinutes / 60) * this.pixelPerHour;
      let marginOffset = 0;
      const hourss = result.timeArray.map((hour, index) => {
        let marginLeft = 0;
        if (index === 0) {
          marginLeft = -calculatedPixels;
        }
        marginOffset += marginLeft;
        return {
          type: EPGTimeSlot,
          w: 250,
          h: 50,
          flexItem: { marginLeft: marginLeft },
          props: {
            startTime: hour,
            xPos: 483,
          },
        };
      });

      this._TimeSlot.props = {
        w: hourss.length * 250 + marginOffset,
        items: hourss,
      };

      this._EPGData.setInitialOffset();
    });

    if (!this.channelUpdateInterval) {
      this.channelUpdateInterval = setInterval(() => this.fetchChannels(), 60 * 60000);
    }
  }

  $updateChannelInfo(matchingEntry, channelInfo, channelId) {
    this._props.lastId = matchingEntry.id;

    // Find the program's channel by its id, not by the focused row: the focus may have moved on
    // since the request, or that row may have no channel at its index
    const isProgramChannel = (channel) => String(channel.id) === String(channelId);
    const channelImage = USE_NEW_GRID
      ? epgStore.channels().find(isProgramChannel) || epgStore.channel(channelId)
      :
      // The shown list first: a category's channels need not be loaded in the "ALL" list
      EPGService.filteredChannelsItems?.find(isProgramChannel) ||
      EPGService.channelsItems?.find(isProgramChannel) ||
      // Last resort: the channel of the focused row
      EPGService.filteredChannelsItems?.[this._EPGData._focusedIndex];

    this._Column.props = {
      ...matchingEntry,
      channelInfo: channelInfo,
      channelImage,
    };
  }

  $slideTimeSlot(x) {
    this._TimeSlot._setScrollPosition(x);
    const percent = -x / (((EPGService.endTime - EPGService.startTime) / (1000 * 60)) * 8.33);
    this._EPGChannels.patch({
      Flag: {
        x: x + ((new Date().getTime() - EPGService.startTime) / (1000 * 60)) * 8.33 + 10,
      },
      ProgressScroll: {
        Progress: {
          x: clamp(percent * 1615, 0, 1435),
        },
      },
    });
  }

  createTimeArray = async (startTime, endTime) => {
    // Parse startTime and endTime
    let startDate = new Date(startTime);
    let endDate = new Date(endTime);

    // Calculate the start and end hours and minutes
    let startHour = startDate.getHours();
    let startMinutes = startDate.getMinutes();
    let endHour = endDate.getHours();
    let endMinutes = endDate.getMinutes();

    // Calculate the pixels for the initial remaining minutes
    const initialMinutesInPixels = (startMinutes / 60) * this.pixelPerHour;

    // Adjust startHour and endHour based on the given conditions
    if (startMinutes > 0 && startMinutes < 30) {
      startMinutes = 30;
    } else if (startMinutes >= 30) {
      startHour += 1;
      startMinutes = 0;
    } else {
      startMinutes = 0;
    }

    if (endMinutes > 0) {
      endHour += 1;
      endMinutes = 0;
    } else {
      endMinutes = 0;
    }

    // Handle the case where end time is on the next day
    let timeArray = [];
    let hour = startDate.getHours();
    let maxDepth = 1000;
    while (maxDepth) {
      timeArray.push(`${hour}:00`);
      if (hour !== endHour || startDate.getDate() !== endDate.getDate()) {
        timeArray.push(`${hour}:30`);
      }

      hour++;
      startDate.setTime(startDate.getTime() + 60 * 60 * 1000);
      if (hour === 24) {
        hour = 0;
      }

      if (startDate.getTime() > endDate.getTime()) {
        break;
      }

      maxDepth--;
    }

    // Add the next rounded hour if end time is not a rounded hour
    if (endMinutes !== 0) {
      timeArray.push(`${endHour + 1}:00`);
    }

    return {
      timeArray: timeArray,
      initialMinutesInPixels: initialMinutesInPixels,
      startHour: startDate.getHours(), // Correcting this line to use startDate again
      startMinutes: startDate.getMinutes(), // Correcting this line to use startDate again
    };
  };

  _firstEnable() {
    hideElementsAndCheckCmp()
    this.fireAncestors('$punchHoleTV');
    if (USE_NEW_GRID) {
      // The old grid, logo column, ruler, now line and scroll bar give way to the new grid
      this.tag('Channels').visible = false;
      this._EPGChannels.visible = false;
      this._NewGrid.patch({
        visible: true,
        props: {
          assets: {
            liveIcon: Utils.asset(IMG_PATH.PLAY_BTN_LIVE),
            logoBackground: Utils.asset(IMG_PATH.LIVE_CHANNEL_BG),
          },
          nowLabel: t(TRANSLATIONS.NOW)?.toUpperCase(),
          nowColor: Colors(colors.focusEpg).get(),
          keysBlocked: () => !!(window.Didomi && window.didomiVisible),
        },
      });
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
      // The preview starts in _active (runs next), so the channel is fetched once
    } else {
      this.$updateChannel({ ...EPGService.channelsItems[0], src: EPGService.channelsItems[0].url });
    }
    this._setState('Categories');
    this.focusedState = 'Categories';

    this.Now.patch({
      w: t(TRANSLATIONS.NOW)?.length * 20 + 10,
      Text: {
        text: {
          text: t(TRANSLATIONS.NOW)?.toUpperCase(),
        },
      },
    });
  }

  $selectedEPG(id) {
    const { lastId } = this._props;
    // You can use the lastId as needed here
    this._props.lastId = id; // Save the lastId

    // Example of using lastId
    this._EPGData.Items.children[this._EPGData._focusedIndex].Items.children[0]._selectButton(
      id,
      lastId
    );
  }

  async _active() {
    this.fireAncestors('$setNavbarVisibility', true);

    eventTrackPayload(EVENT_NAMES.BROWSE_CHANNELS, 4);
    if (USE_NEW_GRID) {
      // Back from the player: the focused channel; otherwise the list's first one. Started after this
      // activation: LiveTVPlayer's own _active (it runs after the page's) pauses the video, which would
      // stop a stream opened now (today's preview starts later, after its request).
      const channel = this._NewGrid.focusedChannel || epgStore.channels()[0];
      clearTimeout(this._previewStart);
      if (channel) this._previewStart = setTimeout(() => this._previewChannel(channel), 0);
      return;
    }
    // filteredChannelsItems is null if the channel request returned nothing
    const focusedChannel = EPGService.filteredChannelsItems?.[
      this._Channels._focusedIndex !== -1 ? this._Channels._focusedIndex : 0
    ];
    if (focusedChannel) this.$updateChannel(focusedChannel);

    this.createTimeArray(EPGService.startTime, EPGService.endTime).then((result) => {
      const calculatedPixels = (result.startMinutes / 60) * this.pixelPerHour;
      let marginOffset = 0;
      const hourss = result.timeArray.map((hour, index) => {
        let marginLeft = 0;
        if (index === 0) {
          marginLeft = -calculatedPixels;
        }
        marginOffset += marginLeft;
        return {
          type: EPGTimeSlot,
          w: 250,
          h: 50,
          flexItem: { marginLeft: marginLeft },
          props: {
            startTime: hour,
            xPos: 483,
          },
        };
      });

      this._TimeSlot.props = {
        w: hourss.length * 250 + marginOffset,
        items: hourss,
      };

      this._EPGData.setInitialOffset();
    });

    if (!this.channelUpdateInterval) {
      this.channelUpdateInterval = setInterval(() => this.fetchChannels(), 60 * 60000);
    }
  }

  _disable() {
    VideoPlayer.clear();
  }

  _handleBack() {
    if (window.Didomi && window.didomiVisible) {
      return true;
    }

    Router.setHistory([]);
    Router.navigate(ROUTES.HOME);
  }

  $updateChannel(singleChannel) {
    this._LiveSectionPlayer._changeChannel(singleChannel);
  }

  async fetchChannels() {
    if (Router.getActiveHash() !== ROUTES.PLAYER) {
      const channelsEPGS = [];
      EPGService.channelsItems.forEach((channelsItem) => {
        channelsEPGS.push(EPGService.getEPG(channelsItem.id, channelsItem.url));
      });

      const channelsEPGSResults = await Promise.all(channelsEPGS);

      const focusedIndex = this._EPGData._focusedIndex;
      const y = this._EPGData.Items.y;
      this._EPGData._clear();

      const channelsAll = EPGService.channelsItems
        .map((channelInfo, index) => {
          if (!channelInfo) {
            console.warn(`No channelInfo for index ${index}`);
            return null;
          }

          const matchingEpg = channelsEPGSResults.find((epgInfo) => {
            return Number(epgInfo.channelId) === channelInfo.id;
          });
          const rails = constructRails(matchingEpg);

          this._EPGData._appendItems(rails);
          return {
            type: LiveChannelRailItem,
            channelInfo: channelInfo,
            channelEPG: matchingEpg,
            w: 190,
            h: 105,
            channelIndex: index,
            props: {
              icon: channelInfo.icon,
            },
          };
        })
        .filter((channel) => channel !== null);

      this._Channels.props = {
        items: channelsAll,
        parentState: 'Channels',
      };

      this._EPGData.setInitialOffset();
      this._EPGData.Items.smooth = { y: y };
      this._Channels.Items.smooth = { y: y };
      this._EPGData._focusedIndex = focusedIndex;
      this.focusedState === 'EPGS' &&
        this._EPGData.Items.children[this._EPGData._focusedIndex]._focus();

      const focusedChannel = EPGService.filteredChannelsItems?.[
        this._Channels._focusedIndex !== -1 ? this._Channels._focusedIndex : 0
      ];
      if (focusedChannel) this.$updateChannel(focusedChannel);
    }
  }

  _inactive() {
    clearInterval(this.channelUpdateInterval);
    this.channelUpdateInterval = null;
    this.fireAncestors('$unpunchHole');
  }

  async $updateChannels(val) {
    if (USE_NEW_GRID) return this._switchGenre(val.itemInfo.data.value);
    await EPGService.fetchCategoryType(
      val.itemInfo.data.value !== 'all' ? val.itemInfo.data.value : ''
    );
    const result = await this.createTimeArray(EPGService.startTime, EPGService.endTime);
    const calculatedPixels = (result.startMinutes / 60) * this.pixelPerHour;
    this._TimeSlot.props = {
      items: [],
    };
    const hourss = result.timeArray.map((hour, index) => {
      let marginLeft = 0;
      if (index === 0) {
        marginLeft = -calculatedPixels; // Adjust this value based on your layout needs
      }
      return {
        type: EPGTimeSlot,
        w: 250,
        h: 50,
        flexItem: { marginLeft: marginLeft },
        props: {
          startTime: hour,
          xPos: 483,
        },
      };
    });

    this._TimeSlot.props = {
      items: hourss,
    };

    const filteredChannels = await EPGService.getFilteredChannels();

    this._EPGData._clear();

    const channels = filteredChannels
      .map((channelInfo, index) => {
        if (!channelInfo) {
          console.warn(`No channelInfo for index ${index}`);
          return null;
        }

        const matchingEpg = EPGService.epgs.find(
          (epgInfo) => Number(epgInfo.channelId) === channelInfo.id
        );

        const rails = constructRails(matchingEpg);
        this._EPGData._appendItems(rails);
        return {
          type: LiveChannelRailItem,
          channelInfo: channelInfo,
          channelEPG: matchingEpg,
          w: 190,
          h: 105,
          channelIndex: index,
          props: {
            icon: channelInfo.icon,
          },
        };
      })
      .filter((channel) => channel !== null);

    this._Channels.props = {
      items: channels,
      parentState: 'Channels',
    };

    this._EPGData.setInitialOffset();
  }

  get id() {
    return 'LiveTV';
  }

  get Now() {
    return this.tag('Now');
  }

  get _Column() {
    return this.tag('Column');
  }

  get _Categories() {
    return this.tag('Categories');
  }

  get _EPGChannels() {
    return this.tag('EPGChannels');
  }

  get _EPGData() {
    return this.tag('EPGData');
  }

  get _Channels() {
    return this.tag('Channels');
  }

  get _NewGrid() {
    return this.tag('NewGrid');
  }

  get _TimeSlot() {
    return this.tag('TimeSlot');
  }

  get _LiveSectionPlayer() {
    return this.tag('Column.LiveSection.Player');
  }

  $handleStateHover(index, stateName = null) {
    if (stateName) {
      this._setState(stateName);
      this.focusedState = stateName;
      return;
    }
    this._setState(states[index]);
    this.focusedState = states[index];
  }

  static _states() {
    return [
      class Channels extends this {
        _getFocused() {
          return this._Channels;
        }

        _handleRight() {
          if (window.Didomi && window.didomiVisible) {
            return true;
          }

          this._setState('EPGS');
          this.focusedState = 'EPGS';
        }

        _handleUp() {
          if (window.Didomi && window.didomiVisible) {
            return true;
          }

          this._setState('Categories');
          this.focusedState = 'Categories';
        }
      },

      class Categories extends this {
        // New grid: focus on the categories plays the list's first channel (user, 2 Dec 2026). Started
        // a tick later: on page open this state starts before LiveTVPlayer's _active pauses the video.
        $enter() {
          if (!USE_NEW_GRID) return;
          const channel = epgStore.channels()[0];
          clearTimeout(this._previewStart);
          if (channel) this._previewStart = setTimeout(() => this._previewChannel(channel), 0);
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

          if (USE_NEW_GRID ? this._NewGrid.canEnter() : this._EPGData?.Items?.children?.length) {
            this._setState('EPGS');
            this.focusedState = 'EPGS';
          }
        }
      },

      class EPGS extends this {
        // Coming into the EPG from the categories or the channel list: land on the live program
        $enter() {
          if (USE_NEW_GRID) this._NewGrid.enter();
          else this._EPGData.focusLiveProgram();
        }

        _getFocused() {
          return USE_NEW_GRID ? this._NewGrid : this._EPGData;
        }

        // New grid: Back moves focus to the categories, like Up from the first row (user, 2 Dec 2026);
        // Back on the categories still goes Home (the page's _handleBack)
        _handleBack(e) {
          if (!USE_NEW_GRID) return super._handleBack(e);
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

        async $verticalContainerIndexChange(index) {
          if (EPGService.hasMore && !EPGService.loading && EPGService.stripesFetched - 3 <= index) {
            const startAt = EPGService.stripesFetched;
            const newStripes = await EPGService.fetchMoreEPGs();
            const rails = constructRails(newStripes.results);

            this._EPGData._appendItems(rails);

            this._EPGData.setInitialOffset(startAt, newStripes.length);
          }

          this._Channels._focusedIndex = index;
          this._Channels.Items.smooth = { y: index === 0 ? 0 : this._EPGData._scrollPosition };

          if (
            EPGService.hasMoreChannels &&
            !EPGService.loading &&
            this._Channels.Items.children.length - 1 === index
          ) {
            // Shared with fetchMoreEPGs: the two loaders must never run at the same time, and this
            // handler fires again on every refocus while the request is pending
            EPGService.loading = true;
            try {
              const channels = await EPGService.fetchMoreChannels();
              const channelsEPGS = channels.map((channel) =>
                EPGService.getEPG(channel.id, channel.url)
              );
              const epgResults = await Promise.all(channelsEPGS);

              // Same results for both lists (one request per channel), see EPGService.initialFetch
              EPGService.epgs.push(...epgResults);
              EPGService.epgsAll.push(...epgResults);

              EPGService.reCalculateEpgContainer();

              EPGService.stripesFetched = EPGService.epgs.length;

              const channelsAll = channels
                .map((channelInfo, index) => {
                  if (!channelInfo) {
                    console.warn(`No channelInfo for index ${index}`);
                    return null;
                  }

                  const matchingEpg = EPGService.epgs.find((epgInfo) => {
                    return Number(epgInfo.channelId) === channelInfo.id;
                  });
                  const rails = constructRails(matchingEpg);

                  this._EPGData._appendItems(rails);
                  return {
                    type: LiveChannelRailItem,
                    channelInfo: channelInfo,
                    channelEPG: matchingEpg,
                    w: 190,
                    h: 105,
                    channelIndex: index,
                    props: {
                      icon: channelInfo.icon,
                    },
                  };
                })
                .filter((channel) => channel !== null);
              this._Channels._appendItems(channelsAll);

              this._EPGData.setInitialOffset();
            } finally {
              EPGService.loading = false;
            }
          }
        }
      },
    ];
  }
}

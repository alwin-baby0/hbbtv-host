import { Colors, Lightning, Router, Utils } from '@lightningjs/sdk';
import colors from '../../../reskin/colors.json';
import Button from '../Button/Button';
import { DetailService } from '../../Services';
import { capitalizeFirstLetter } from '../../utils';
import {
  IMG_PATH,
  ROUTES,
  TRANSLATIONS,
  VIDEO_TYPES,
} from '../../constants/globalConstants';
import { t } from '../../utils';
import { heroBackgroundSize } from '../../utils/imageSize';

// The hero's dark overlay: five plain rectangles with corner colours, drawn by Lightning's default
// shader on its shared 1x1 white texture (no texture of their own). They match the old 1920x1080
// overlay.png (an 8.3 MB texture, kept permanently), whose three fades are linear: left dark to x 355
// and clear by 905; top clear by 153; bottom from 692, dark by 885.
const OVERLAY_DARK = 0xff1c1c24;
const OVERLAY_CLEAR = 0x001c1c24;
const overlayLook = () => ({
  w: 1920,
  h: 1082,
  LeftSolid: { rect: true, x: 0, w: 355, h: 1082, color: OVERLAY_DARK },
  LeftFade: { rect: true, x: 355, w: 550, h: 1082, colorLeft: OVERLAY_DARK, colorRight: OVERLAY_CLEAR },
  TopFade: { rect: true, x: 0, w: 1920, h: 153, colorTop: OVERLAY_DARK, colorBottom: OVERLAY_CLEAR },
  BottomFade: { rect: true, x: 0, y: 692, w: 1920, h: 193, colorTop: OVERLAY_CLEAR, colorBottom: OVERLAY_DARK },
  BottomSolid: { rect: true, x: 0, y: 885, w: 1920, h: 197, color: OVERLAY_DARK },
});

export default class GalleryItem extends Lightning.Component {
  _props = {
    enabled: true,
    infoY: 110,
    bgY: 0,
    badgeY: 0,
  };

  _countDownInterval = null;
  _days = 0;
  _hours = 0;
  _minutes = 0;
  _seconds = 0;
  remainingUntilStart = 0;

  static _template() {
    return {
      w: 1920,
      BackgroundImage: {
        y: 0,
        x: 350,
        w: 1570,
        h: 883,
      },
      GradientOverlay: {
        zIndex: 1,
        y: 0,
        w: 1920,
        x: 200,
      },
      Spinner: {
        w: 120,
        h: 120,
        texture: Lightning.Tools.getSvgTexture(Utils.asset(IMG_PATH.SPINNER), 120, 120),
        x: 960,
        y: 400,
        mount: 0.5,
        rotation: 0,
        zIndex: 3,
      },
      Info: {
        zIndex: 3,
        x: 110,
        h: 550,
        flex: { direction: 'column', justifyContent: 'center' },
        TopSection: {
          flex: { direction: 'row', alignItems: 'center' },
          flexItem: {
            marginBottom: 25,
          },
          Badge: {
            visible: false,
            rect: true,
            texture: Lightning.Tools.getRoundRect(
              200,
              55,
              10,
              2,
              Colors(colors.white).get(),
              true,
              Colors('#4a4a49').get()
            ),
            h: 55,
            flex: {
              direction: 'row',
              alignItems: 'center',
              justifyContent: 'center',
            },
            Text: {
              flexItem: {
                alignSelf: 'center',
              },
              text: {
                text: 'Home',
                fontSize: 24,
                fontFace: 'Montserrat-Regular',
                textColor: Colors(colors.white).get(),
              },
            },
            flexItem: {
              marginRight: 40,
            },
          },
          Date: {
            visible: false,
            w: 330,
            h: 50,
            color: Colors('#cf1c1e').get(),
            rect: true,
            shader: { type: Lightning.shaders.RoundedRectangle, radius: 10 },
            flex: { direction: ' row', alignItems: 'center' },
            Text: {
              h: 30,
              y: 9,
              text: {
                text: '',
                fontSize: 24,
                fontFace: 'Montserrat-Semibold',
                textColor: Colors('#FFFFFF').get(),
                textAlign: 'center',
                maxLines: 1,
              },
            },
            flexItem: {
              marginRight: 40,
            },
          },
          SummSub: {
            flex: { direction: 'row', alignItems: 'center' },
            Summary: {
              text: {
                fontSize: 24,
                fontFace: 'Montserrat-Regular',
              },
            },
            Subtitle: {
              text: {
                fontSize: 24,
              },
              flexItem: {
                marginLeft: 10,
              },
            },
          }
        },
        Countdown: {
          visible: false,
          flex: { direction: 'row', alignItems: 'center', justifyContent: 'flex-start' },
          flexItem: {
            marginTop: 15,
            marginBottom: 25,
          },
          Container: {
            rect: true,
            flexItem: false,
            shader: {
              type: Lightning.shaders.RoundedRectangle,
              radius: 12,
              stroke: 2.2,
              strokeColor: 0xFFFFFFFF,
              fillColor: 0x401b1b23,
            },
          },
          Start: {
            flexItem: { marginLeft: 50, marginTop: 8 },
            text: {
              text: t(TRANSLATIONS.START_IN),
              fontSize: 24,
              fontFace: 'Montserrat-Semibold',
            },
          },
          Days: {
            flex: { direction: 'row' },
            flexItem: { marginLeft: 50, marginTop: 8 },
            Number: {
              text: {
                fontFace: 'Montserrat-Bold',
                fontSize: 44,
              },
            },
            Label: {
              y: 19,
              flexItem: { marginLeft: 5, },
              text: {
                text: t(TRANSLATIONS.DAYS_LABEL),
                fontSize: 24,
              },
            },
          },
          Hours: {
            flexItem: { marginLeft: 50, marginTop: 8 },
            flex: { direction: 'row' },
            Number: {
              text: {
                fontSize: 44,
                fontFace: 'Montserrat-Bold',
              },
            },
            Label: {
              y: 19,
              flexItem: { marginLeft: 5, },
              text: {
                text: t(TRANSLATIONS.HOURS_LABEL),
                fontSize: 24,
              },
            },
          },
          Mins: {
            flexItem: { marginLeft: 50, marginTop: 8 },
            flex: { direction: 'row' },
            Number: {
              text: {
                fontSize: 44,
                fontFace: 'Montserrat-Bold',
              },
            },
            Label: {
              y: 19,
              flexItem: { marginLeft: 5, },
              text: {
                text: t(TRANSLATIONS.MINUTESS_LABEL),
                fontSize: 24,
              },
            },
          },
          Sec: {
            flexItem: { marginLeft: 50, marginTop: 8, marginRight: 50 },
            flex: { direction: 'row' },
            Number: {
              text: {
                fontSize: 44,
                fontFace: 'Montserrat-Bold',
              },
            },
            Label: {
              y: 19,
              flexItem: { marginLeft: 5, },
              text: {
                text: t(TRANSLATIONS.SECONDS_LABEL),
                fontSize: 24,
              },
            },
          },
        },
        Title: {
          text: {
            text: '',
            fontSize: 48,
            fontFace: 'Montserrat-SemiBold',
            maxLines: 2,
          },
        },
        Description: {
          flexItem: {
            marginTop: 10,
            marginBottom: 5,
          },
          text: {
            fontFace: 'Montserrat-Regular',
            fontSize: 25,
            lineHeight: 31,
            maxLines: 4,
            maxLinesSuffix: '...',
          },
        },
        Venue: {
          w: 698,
          h: 31,
          text: {
            wordWrapWidth: 650,
            fontFace: 'Montserrat-Regular',
            color: Colors('#BDBDBD').get(),
            fontSize: 22,
          },
        },
        GalleryButton: {
          type: Button,
          collision: true,
          flexItem: {
            marginTop: 10,
          },
        },
        TrailerButton: {
          type: Button,
          collision: true,
          x: 485,
          y: -88,
          props: {
            width: 250,
            height: 78,
          },
          flexItem: {
            marginTop: 10,
          },
          visible: false,
        },
        AuthorizedButtons: {
          x: 715,
          y: -176,
          h: 70,
          flex: { direction: 'row' },
          ContinueWatching: {
            collision: true,
            alpha: 0,
            type: Button,
            flexItem: {
              marginTop: 10,
            },
          },
          FavoriteButton: {
            collision: true,
            alpha: 0,
            type: Button,
            flexItem: {
              marginTop: 10,
            },
          },
        },
        Metadata: {
          flex: { direction: 'column' },
          AgeRating: {
            w: 700,
            h: 30,
            flex: { direction: 'row', alignItems: 'center' },
            Title: {
              h: 90,
              text: {
                text: '',
                fontSize: 22,
                lineHeight: 34,
                fontFace: 'Montserrat-SemiBold',
                textColor: Colors(colors.metadata).get(),
              },
            },
            TextValue: {
              w: 750,
              h: 90,
              flexItem: { marginLeft: 10 },
              text: {
                text: '',
                fontSize: 22,
                lineHeight: 34,
                fontFace: 'Montserrat-Regular',
                textColor: Colors(colors.metadata).get(),
              },
            },
          },
          Genre: {
            w: 700,
            h: 30,
            flex: { direction: 'row', alignItems: 'center' },
            Title: {
              h: 90,
              text: {
                text: '',
                fontSize: 22,
                lineHeight: 34,
                fontFace: 'Montserrat-SemiBold',
                textColor: Colors(colors.metadata).get(),
              },
            },
            TextValue: {
              w: 750,
              h: 90,
              flexItem: { marginLeft: 10 },
              text: {
                text: '',
                fontSize: 22,
                lineHeight: 34,
                fontFace: 'Montserrat-Regular',
                textColor: Colors(colors.metadata).get(),
              },
            },
          },
          Cast: {
            w: 700,
            h: 30,
            flex: { direction: 'row', alignItems: 'center' },
            Title: {
              h: 90,
              text: {
                text: '',
                fontSize: 22,
                lineHeight: 34,
                fontFace: 'Montserrat-SemiBold',
                textColor: Colors(colors.metadata).get(),
              },
            },
            TextValue: {
              w: 700,
              h: 90,
              flexItem: { marginLeft: 10 },
              text: {
                text: '',
                fontSize: 22,
                lineHeight: 34,
                fontFace: 'Montserrat-Regular',
                wordWrapWidth: 650,
                maxLines: 1,
                textColor: Colors(colors.metadata).get(),
              },
            },
          },
          Director: {
            w: 700,
            h: 30,
            flex: { direction: 'row', alignItems: 'center' },
            Title: {
              h: 90,
              text: {
                text: '',
                fontSize: 22,
                lineHeight: 34,
                fontFace: 'Montserrat-SemiBold',
                textColor: Colors(colors.metadata).get(),
              },
            },
            TextValue: {
              w: 700,
              h: 90,
              flexItem: { marginLeft: 10 },
              text: {
                text: '',
                fontSize: 22,
                lineHeight: 34,
                fontFace: 'Montserrat-Regular',
                textColor: Colors(colors.metadata).get(),
              },
            },
          },
        },
      },
    };
  }

  set props(props) {
    this._Info.visible = true;
    this._Spinner.visible = false;
    this._props = { ...this._props, ...props };
    const {
      galleryItem,
      enabled,
      firstEpisodeVideoId,
      firstEpisodeUrl,
      firstEpisodeTitle,
      firstEpisodeEpisodeNumber,
      firstEpisodeSeasonNumber,
      firstEpisodeSeasonId,
      fallbackImage,
      isDeeplinkEpisode,
      seriesId,
      ssai,
      badgeText,
      startTime,
      endTime,
      infoY,
      bgY,
      badgeY,
      episodeTitle,
      seasonTitle,
      seriesTitle,
    } = this._props;

    const {
      title,
      summary,
      buttonLabel,
      url,
      duration,
      videoType,
      director,
      cast,
      genre,
      rating,
      durationString,
      year,
      country,
      imdbScore,
      eventDate,
      eventTime,
      streamUrl,
      trailerUrl,
    } = galleryItem;

    const imdbScoreLabeled = imdbScore ? `IMDB ${imdbScore}` : '';
    let factLine;

    if (videoType !== 'event') {
      const factItems = [durationString, year, country, imdbScoreLabeled]
      const filteredFactItems = []
      for (const item of factItems) {
        if (item) filteredFactItems.push(item)
      }
      factLine = filteredFactItems.join(' | ');
    } else {
      factLine =
        eventDate && eventTime
          ? [eventDate, eventTime].join(' | ')
          : eventDate
            ? eventDate
            : eventTime
              ? eventTime
              : '';
    }

    const tAgeR = t(TRANSLATIONS.AGE_RATING) + ':';
    const tGenre = t(TRANSLATIONS.GENRE) + ':';
    const tCastTitle = t(TRANSLATIONS.CAST) + ':';
    const tDirTitle = t(TRANSLATIONS.DIRECTOR) + ':';
    const castText = cast ? cast.join(', ') : '';
    const dirText = director
      ? Array.isArray(director)
        ? director.join(', ')
        : director
      : undefined;
    const genreText = genre ? (Array.isArray(genre) ? genre.join(', ') : genre) : undefined;

    if (videoType === 'event') {
      const targetTimestamp = startTime;
      const endTimestamp = endTime;
      const eventEndsIn = endTimestamp - Date.now();
      this.remainingUntilStart = targetTimestamp - Date.now();
      const shouldCallUpdateInitially = this.remainingUntilStart > 0;

      const totalSeconds = Math.max(0, Math.floor(this.remainingUntilStart / 1000));

      this._days = Math.floor(totalSeconds / (24 * 60 * 60));
      this._hours = Math.floor((totalSeconds % (24 * 60 * 60)) / 3600);
      this._minutes = Math.floor((totalSeconds % 3600) / 60);
      this._seconds = totalSeconds % 60;

      this.updateUI();
      if (!this._countDownInterval && !!this.remainingUntilStart) {
        this._countDownInterval = setInterval(() => {
          this.remainingUntilStart -= 1000;
          if (this.remainingUntilStart <= 0) {
            this.remainingUntilStart = 0;
            clearInterval(this._countDownInterval);
            this._countDownInterval = null;
            if (shouldCallUpdateInitially) {
              this.fireAncestors('$updateEvent', 'remaining = 0');
            }
          }
          this.updateUI();
        }, 1000);
      }

      if (this._endAlarm) {
        clearTimeout(this._endAlarm);
        this._endAlarm = null;
      }
      if (eventEndsIn > 0 && !this._endAlarm) {
        this._endAlarm = setTimeout(() => {
          this._endAlarm = null;
          this.fireAncestors('$updateEvent', 'event ended');
        }, eventEndsIn);
      }
    }

    this._Info.patch({
      TopSection: {
        Badge: {
          visible: true,
        }
      },
    });

    if (videoType !== 'event') {
      this._Summary?.patch({
        text: {
          text: factLine,
        },
      });
      this._Info.patch({
        Venue: undefined,
        Countdown: undefined,
        TopSection: {
          Date: undefined,
          Badge: {
            Text: {
              text: {
                text: capitalizeFirstLetter(badgeText) || capitalizeFirstLetter(TRANSLATIONS.SERIES),
              },
            },
          }
        },
        Metadata: {
          AgeRating: {
            Title: {
              text: {
                text: tAgeR,
              },
            },
            TextValue: {
              text: {
                text: rating,
              },
            },
            visible: rating,
          },
          Genre: {
            Title: {
              text: {
                text: tGenre,
              },
            },
            TextValue: {
              text: {
                text: genreText,
              },
            },
            visible: genre?.length,
          },
          Director: {
            Title: {
              text: {
                text: tDirTitle,
              },
            },
            TextValue: {
              text: {
                text: dirText,
              },
            },
            visible: dirText,
          },
          Cast: {
            Title: {
              text: {
                text: tCastTitle,
              },
            },
            TextValue: {
              text: {
                text: castText,
              },
            },
            visible: cast?.length,
          },
        },
      });
    } else {
      const _handleOnAfterUpdate = () => {
        if (this._Countdown?.finalW > this._CountdownContainer?.w) this._Countdown.patch({ Container: { w: this._Countdown.finalW } })
        if (this._Countdown?.finalH > this._CountdownContainer?.h) this._Countdown.patch({ Container: { h: this._Countdown.finalH } })
      }
      this._Info.patch({
        Countdown: {
          onAfterUpdate: _handleOnAfterUpdate,
          visible: this.remainingUntilStart > 0,
        },
        TopSection: {
          SummSub: undefined,
          Badge: {
            Text: {
              text: {
                text: capitalizeFirstLetter(badgeText ?? 'Event'),
              },
            },
          },
          Date: {
            visible: factLine ? true : false,
            w: 330,
            h: 50,
            color: Colors('#cf1c1e').get(),
            rect: true,
            shader: { type: Lightning.shaders.RoundedRectangle, radius: 10 },
            flex: { direction: ' row', alignItems: 'center' },
            flexItem: {
              marginRight: 40,
            },
            Text: {
              h: 30,
              y: 9,
              text: {
                text: factLine,
                fontSize: 24,
                fontFace: 'Montserrat-Semibold',
                textColor: Colors('#FFFFFF').get(),
                textAlign: 'center',
                maxLines: 1,
              },
            },
          }
        },
      });
    }

    const bgImageSrc = () => {
      let src;
      if (isDeeplinkEpisode && galleryItem.getThumbnailImage(heroBackgroundSize())?.src) {
        src = galleryItem.getThumbnailImage(heroBackgroundSize())?.src;
        return src;
      } else if (galleryItem.getLandscapePoster(heroBackgroundSize())?.src) {
        src = galleryItem.getLandscapePoster(heroBackgroundSize())?.src;
        return src;
      } else if (fallbackImage) {
        return fallbackImage;
      } else return Utils.asset(IMG_PATH.GRADIENT_SVG);
    };

    this.patch({
      BackgroundImage: {
        w: 1570,
        h: 883,
        src: bgImageSrc(),
        y: bgY,
      },
      GradientOverlay: {
        ...overlayLook(),
        y: bgY,
      },
      Info: {
        Title: {
          text: {
            text: episodeTitle || seasonTitle || title || '',
            fontSize: bgY !== 0 ? 50 : 50,
            wordWrapWidth: bgY !== 0 ? 800 : 800,
          },
        },
        Description: {
          text: {
            text: summary || '',
            wordWrapWidth: bgY !== 0 ? 800 : 800,
          },
        },
      },
    });

    this._TrailerButton &&
      (() => {
        if (trailerUrl) {
          const callback = () => {
            Router.navigate(ROUTES.PLAYER, {
              videoUrl: trailerUrl,
              shouldSaveProgress: false,
            });
          };

          const btnIcon = Utils.asset(IMG_PATH.PLAY_BTN);

          this._TrailerButton.patch({
            props: {
              buttonLabel: t(TRANSLATIONS.TRAILER)?.toUpperCase(),
              callback: callback,
              buttonIcon: btnIcon,
            },
            visible: true,
          });
        } else {
          this._AuthorizedButtons.patch({
            y: -88,
            x: 445,
          });
        }
      })();

    this._GalleryButton &&
      (() => {
        // Define the callback based on the enabled prop
        let callback = () => null;
        let btnIcon = '';

        if (enabled) {
          callback = () => {
            if (isDeeplinkEpisode) {
              Router.navigate(ROUTES.PLAYER, {
                videoUrl: url,
                videoId: firstEpisodeVideoId,
                duration: duration,
                episodeTitle: firstEpisodeTitle,
                videoType: 'series',
                seriesID: seriesId,
                ssai: ssai,
              });
              return;
            }
            if (videoType === 'event' && streamUrl) {
              Router.navigate(ROUTES.PLAYER, {
                videoUrl: streamUrl,
                duration: 0,
                videoType: VIDEO_TYPES.STREAM_NOW,
                title,
                shouldSaveProgress: false,
              });
              return;
            }
            if (streamUrl) {
              Router.navigate(ROUTES.PLAYER, {
                videoUrl: streamUrl,
                shouldSaveProgress: false,
              });
              return;
            }

            // this._Info.visible = false;
            this._Spinner.visible = true;
            this._Spinner
              .animation({
                duration: 2, // animation duration in seconds
                repeat: -1, // repeat indefinitely
                actions: [
                  { p: 'rotation', v: { 0: 0, 1: 10 * Math.PI } }, // rotate 360 degrees
                ],
              })
              .start();

            const hash = Router.getActiveHash()
            DetailService.getAdCues(firstEpisodeVideoId, seriesId, firstEpisodeUrl).then(
              ({ data: result }) => {
                if (hash === Router.getActiveHash()) {
                  Router.navigate(ROUTES.PLAYER, {
                    videoUrl: result?.entry[0]?.files?.url ?? firstEpisodeUrl,
                    episodeTitle: firstEpisodeTitle,
                    title: seriesTitle,
                    videoId: firstEpisodeVideoId,
                    episodeNumber: firstEpisodeEpisodeNumber,
                    seasonNumber: firstEpisodeSeasonNumber,
                    seasonId: firstEpisodeSeasonId,
                    duration: duration,
                    videoType: VIDEO_TYPES.SERIES,
                    seriesID: seriesId,
                    ssai: result?.entry[0]?.extensions?.ssai ?? ssai,
                  });
                }
              }
            );
          };

          btnIcon = Utils.asset(IMG_PATH.PLAY_BTN);
        }

        // Patch the button with the correct props, including the conditionally set callback
        this._GalleryButton.patch({
          props: {
            buttonLabel: buttonLabel,
            callback: callback,
            buttonIcon: btnIcon,
          },
        });
      })();
  }

  updateUI() {
    const totalSeconds = Math.max(0, Math.floor(this.remainingUntilStart / 1000));
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    console.log(`${days}d ${hours}h ${minutes}m ${seconds}s`);

    this._Info.patch({
      Countdown: {
        visible: totalSeconds > 0,
        flex: { direction: 'row', alignItems: 'center', justifyContent: 'flex-start' },
        flexItem: {
          marginTop: 15,
          marginBottom: 25,
        },
        Container: {
          rect: true,
          flexItem: false,
          shader: {
            type: Lightning.shaders.RoundedRectangle,
            radius: 12,
            stroke: 2.2,
            strokeColor: 0xFFFFFFFF,
            fillColor: 0x401b1b23,
          },
        },
        Start: {
          flexItem: { marginLeft: 50, marginTop: 8 },
          text: {
            text: t(TRANSLATIONS.START_IN),
            fontSize: 24,
            fontFace: 'Montserrat-Semibold',
          },
        },
        Days: {
          flex: { direction: 'row' },
          flexItem: { marginLeft: 50, marginTop: 8 },
          Number: {
            text: {
              text: days,
              fontFace: 'Montserrat-Bold',
              fontSize: 44,
            },
          },
          Label: {
            y: 19,
            flexItem: { marginLeft: 5, },
            text: {
              text: t(TRANSLATIONS.DAYS_LABEL),
              fontSize: 24,
            },
          },
        },
        Hours: {
          flexItem: { marginLeft: 50, marginTop: 8 },
          flex: { direction: 'row' },
          Number: {
            text: {
              text: hours,
              fontSize: 44,
              fontFace: 'Montserrat-Bold',
            },
          },
          Label: {
            y: 19,
            flexItem: { marginLeft: 5, },
            text: {
              text: t(TRANSLATIONS.HOURS_LABEL),
              fontSize: 24,
            },
          },
        },
        Mins: {
          flexItem: { marginLeft: 50, marginTop: 8 },
          flex: { direction: 'row' },
          Number: {
            text: {
              text: minutes,
              fontSize: 44,
              fontFace: 'Montserrat-Bold',
            },
          },
          Label: {
            y: 19,
            flexItem: { marginLeft: 5, },
            text: {
              text: t(TRANSLATIONS.MINUTESS_LABEL),
              fontSize: 24,
            },
          },
        },
        Sec: {
          flexItem: { marginLeft: 50, marginTop: 8, marginRight: 50 },
          flex: { direction: 'row' },
          Number: {
            text: {
              text: seconds,
              fontSize: 44,
              fontFace: 'Montserrat-Bold',
            },
          },
          Label: {
            y: 19,
            flexItem: { marginLeft: 5, },
            text: {
              text: t(TRANSLATIONS.SECONDS_LABEL),
              fontSize: 24,
            },
          },
        },
      },
    });
  }

  get _Info() {
    return this.tag('Info');
  }

  get _Countdown() {
    return this.tag('Countdown');
  }

  get _CountdownContainer() {
    return this.tag('Countdown.Container');
  }

  get _Spinner() {
    return this.tag('Spinner');
  }

  get _Summary() {
    return this.tag('Summary');
  }

  get _GalleryButton() {
    return this.tag('GalleryButton');
  }

  get _TrailerButton() {
    return this.tag('TrailerButton');
  }

  get _AuthorizedButtons() {
    return this.tag('AuthorizedButtons');
  }

  get _ContinueWatching() {
    return this.tag('AuthorizedButtons.ContinueWatching');
  }

  get _FavoriteButton() {
    return this.tag('AuthorizedButtons.FavoriteButton');
  }

  get _BackgroundImage() {
    return this.tag('BackgroundImage');
  }

  _active() {
    setTimeout(this._setState('GalleryButton'));
  }

  _firstActive() {
    setTimeout(this._setState('GalleryButton'));
  }

  _disable() {
    this._props.enabled = true;
  }

  _inactive() {
    clearInterval(this._countDownInterval);
    this._countDownInterval = null;
  }

  // Removed from the page (e.g. the page scroller rebuilds the hero): stop both event timers, so they
  // don't keep this item in memory (the end alarm can be hours away) or fire on an item that's gone
  _detach() {
    clearInterval(this._countDownInterval);
    this._countDownInterval = null;
    clearTimeout(this._endAlarm);
    this._endAlarm = null;
  }

  $setButtonState(buttonName) {
    this.fireAncestors(
      '$handleStateHover',
      this.parent.children.indexOf(this),
      this._props.parentState
    );

    switch (buttonName) {
      case 'GalleryButton':
        this._setState('GalleryButton');
        this._TrailerButton.unfocus();
        this._ContinueWatching._unfocus();
        this._FavoriteButton._unfocus();
        break;
      case 'TrailerButton':
        this._setState('TrailerButton');
        this._GalleryButton._unfocus();
        this._ContinueWatching._unfocus();
        this._FavoriteButton._unfocus();
        break;
      case 'ContinueWatching':
        this._setState('ContinueWatching');
        this._TrailerButton.unfocus();
        this._GalleryButton._unfocus();
        this._FavoriteButton._unfocus();
        break;
      case 'FavoriteButton':
        this._setState('FavoriteButton');
        this._TrailerButton.unfocus();
        this._ContinueWatching._unfocus();
        this._GalleryButton._unfocus();
        break;
    }
  }

  static _states() {
    return [
      class GalleryButton extends this {
        _getFocused() {
          return this._GalleryButton;
        }

        _handleRight() {
          if (window.Didomi && window.didomiVisible) {
            return true;
          }

          if (this._TrailerButton.visible) {
            this._setState('TrailerButton');
          } else if (this._ContinueWatching.alpha > 0) {
            this._setState('ContinueWatching');
          } else if (this._FavoriteButton.alpha > 0) {
            this._setState('FavoriteButton');
          } else {
            return false;
          }
        }
      },

      class TrailerButton extends this {
        _getFocused() {
          return this._TrailerButton;
        }

        _handleRight() {
          if (window.Didomi && window.didomiVisible) {
            return true;
          }

          if (this._ContinueWatching.alpha > 0) {
            this._setState('ContinueWatching');
          } else if (this._FavoriteButton.alpha > 0) {
            this._setState('FavoriteButton');
          } else {
            return false;
          }
        }

        _handleLeft() {
          if (window.Didomi && window.didomiVisible) {
            return true;
          }

          this._setState('GalleryButton');
        }
      },
      class ContinueWatching extends this {
        _getFocused() {
          return this._ContinueWatching;
        }

        _handleRight() {
          if (window.Didomi && window.didomiVisible) {
            return true;
          }

          if (this._FavoriteButton.alpha > 0) {
            this._setState('FavoriteButton');
          } else return false;
        }

        _handleLeft() {
          if (window.Didomi && window.didomiVisible) {
            return true;
          }

          if (this._TrailerButton.visible) {
            this._setState('TrailerButton');
          } else {
            this._setState('GalleryButton');
          }
        }

        _handleDown() {
          if (window.Didomi && window.didomiVisible) {
            return true;
          }

          return false;
        }
      },
      class FavoriteButton extends this {
        _getFocused() {
          return this._FavoriteButton;
        }
        _handleRight() {
          if (window.Didomi && window.didomiVisible) {
            return true;
          }

          return false;
        }
        _handleLeft() {
          if (window.Didomi && window.didomiVisible) {
            return true;
          }

          if (this._ContinueWatching.alpha > 0) {
            this._setState('ContinueWatching');
          } else if (this._TrailerButton.visible) {
            this._setState('TrailerButton');
          } else {
            this._setState('GalleryButton');
          }
        }
      },
    ];
  }
}

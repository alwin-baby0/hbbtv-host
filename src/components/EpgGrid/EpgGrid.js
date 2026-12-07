// The EPG grid: channel logos and programme cards, drawn from an EpgStore through GridWindow.
// Cheapest Lightning form: plain elements (no components per card), absolute positions (no flexbox),
// rects tinted by colour (no textures per card), one moving layer per area. Row slots (reused) carry
// the logos and the placeholders; the cards are one pool for the whole grid that keeps each card with
// its programme while it can (Lightning frees a text texture when an element's text changes, so a card
// given to another programme would cost new text uploads, and again on the way back). Imports nothing
// outside this folder.
//
// Keys: Right / Left / Down / Up move focus through GridWindow; a key that can't move (row ends, Up
// from the first row) returns false, so the page handles it (Up: back to the categories). Focus is
// shown by recolouring the focused card (free); a card that isn't live also moves its title up and
// gets the grid's one focus time text (cardText.js), and a card that can't show its text gets the
// overlay (overlay.js). Cards carry as little text as they can: only the live card has a time.
//
// Above the rows (as today's page): the time ruler (a label every 30 minutes; labels kept with their
// time like cards), the scroll indicator, and the now line with its "NOW" flag. The ruler and the now
// line sit in layers that slide with the programmes; the now line is placed by time, so keys don't move
// it (only a timer, every minute).
//
// The page is told (fireAncestors): $epgFocusSettled(channel, programme) when focus has stayed on a
// programme for previewDelayMs (the preview), $epgSelect(channel, programme) on Enter or click,
// $epgHovered() when the mouse focuses a card or logo (the page moves its focus to the grid). Mouse:
// hover focuses a card (or a logo's row) without scrolling, click = Enter, wheel = Up / Down. While
// keysBlocked() (the consent dialog) keys and the mouse do nothing.
//
// Placed by the page at the top left of the logo column; the programme area sits `programmesX`
// to the right of it.
import { Lightning } from '@lightningjs/sdk';
import GridWindow from './GridWindow.js';
import { assignRows, CardPool } from './slots.js';
import { needsOverlay, overlayBox } from './overlay.js';
import { cardText, PADDING } from './cardText.js';
import { labelText, labelTimes, thumbX } from './ruler.js';
import { KEY_DELAYS_MS } from '../../constants/globalConstants';
import { ANIMATIONS_ENABLED } from '../../utils/appUtils';

const CARD_H = 95;
const COLORS = {
  card: 0xff252835,
  live: 0xff353849,
  focus: 0xffa61619,
  text: 0xffffffff,
};
const TITLE = { fontFace: 'Montserrat-SemiBold', fontSize: 20, y: 20 };
const TIME = { fontFace: 'Montserrat-Light', fontSize: 18, y: 47 };
// Text as today's card lays it out (which texts a card shows: cardText.js): the title wraps (one
// line, "..") at the card width − 20 (cards over 200 px) or − 50, and texts are clipped at the card's
// right edge. The clip is a cut of the text texture (cutEx), not element clipping, which would cost a
// separate draw call per card.
const WRAP_WIDE = 200;
const LIVE_ICON = { x: 140, y: 49, w: 20, h: 20 };
const LOGO = { w: 180, h: CARD_H, iconW: 120, iconH: 75 };
// Above the rows, relative to their top (today's positions): ruler at -80, scroll track at -30
const RULER = {
  y: -80,
  h: 50,
  textX: -18,
  fontFace: 'Montserrat-Regular',
  fontSize: 18,
  capacity: 60,
};
const TRACK = { y: -30, h: 5, w: 1615, thumbW: 180, color: 0x33d9d9d9, thumbColor: 0xffd9d9d9 };
const NOW_LINE = { x: -7.5, y: -45, w: 5, h: 400 }; // the line's left edge relative to "now"
const NOW_FLAG = { x: -40, y: -80, h: 35, fontFace: 'Montserrat-SemiBold', fontSize: 18 };
const MINUTE = 60 * 1000;
const sameCardContent = (a, b) => a === b || (a && b && a.title === b.title && a.end === b.end);

let measureContext = null;
// Full text width (Lightning's own is already cut by wordWrapWidth / maxLines)
const textWidth = (text, { fontSize, fontFace }) => {
  if (!measureContext) measureContext = document.createElement('canvas').getContext('2d');
  measureContext.font = `${fontSize}px ${fontFace}`;
  return measureContext.measureText(text || '').width;
};

const two = (n) => (n < 10 ? `0${n}` : `${n}`);
const clock = (ms) => {
  const date = new Date(ms);
  return `${two(date.getHours())}:${two(date.getMinutes())}`;
};

export default class EpgGrid extends Lightning.Component {
  static _template() {
    return {
      collision: 2,
      Logos: {
        w: LOGO.w,
        clipping: true,
        collision: 2,
        Layer: { collision: 2 },
      },
      Programmes: {
        clipping: true,
        collision: 2,
        Layer: { collision: 2 },
      },
      Ruler: {
        y: RULER.y,
        h: RULER.h,
        clipping: true,
        Layer: {},
      },
      Track: {
        y: TRACK.y,
        h: TRACK.h,
        rect: true,
        color: TRACK.color,
        Thumb: { rect: true, w: TRACK.thumbW, h: TRACK.h, color: TRACK.thumbColor },
      },
      // Drawn last: the now line runs over the cards
      Now: {
        y: RULER.y,
        clipping: true,
        Layer: {
          Line: {
            rect: true,
            y: NOW_LINE.y - RULER.y,
            w: NOW_LINE.w,
            h: NOW_LINE.h,
            visible: false,
          },
          Flag: {
            y: NOW_FLAG.y - RULER.y,
            h: NOW_FLAG.h,
            visible: false,
            Text: {
              mountX: 0.5,
              mountY: 0.5,
              y: NOW_FLAG.h / 2,
              text: {
                text: '',
                fontFace: NOW_FLAG.fontFace,
                fontSize: NOW_FLAG.fontSize,
                textColor: COLORS.text,
              },
            },
          },
        },
      },
    };
  }

  _construct() {
    this._settings = {
      programmesX: 190,
      viewWidth: 1615, // width the scroll rules use (today's rail width)
      clipWidth: 1610, // width drawn: today's grid is clipped 5 px earlier by its outer container
      viewHeight: 360,
      verticalFocus: 'live',
      verticalScroll: 'edge', // GridWindow's: 'edge' (today's rule) | 'fixed' (focus stays on the 2nd row)
      cardCapacity: 200, // cards made before hidden ones are given to new programmes
      textsPerFrame: 3, // cards that get their texts per frame (each text is a canvas render + upload)
      minTextWidth: 50, // a card with less room for text than this (about 4 letters) shows none
      assets: {}, // { liveIcon, logoBackground } image urls
      nowLabel: 'NOW', // the flag's text (the page passes the translation)
      nowColor: 0xffe01d21, // the now line and flag (the page passes its focus colour)
      previewDelayMs: 500, // focus kept this long on a programme: $epgFocusSettled (today's 500 ms)
      tickMs: MINUTE, // the grid's clock: now line, live colours, stale rows refetched (shorter in tests)
      keysBlocked: () => false, // true while keys and the mouse must do nothing (the consent dialog)
    };
    this._store = null;
    this._grid = null;
    this._lastVerticalAt = -Infinity; // when the last Up / Down was accepted (key delay)
    this._lastHorizontalAt = -Infinity; // when the last Left / Right was accepted (key delay)
    this._slots = [];
    this._slotRows = [];
    this._pool = null;
    this._channels = [];
    this._unsubscribe = null;
    this._focused = false; // the grid is in the focus path
    this._focusCard = null; // the card recoloured for focus
    this._overlay = null;
    this._animated = false; // after the first key move, scroll changes slide
    this._needWidths = new Map(); // programme key -> width its text needs
    this._textQueue = new Set(); // cards and ruler labels waiting for their texts
    this._textFrame = null;
    this._labels = null; // ruler labels, kept with their time
    this._nowTimer = null;
    this._flagKey = null;
    this._previewTimer = null;
  }

  /**
   * @param {{ store, assets?, programmesX?, viewWidth?, clipWidth?, viewHeight?, verticalFocus?,
   *   cardCapacity?, nowLabel?, nowColor?, now? }} props
   * A new store (or the first one) starts the grid on the store's current list.
   */
  set props(props) {
    const { store, ...settings } = props;
    const assetsChanged = settings.assets && settings.assets !== this._settings.assets;
    this._settings = { ...this._settings, ...settings };
    if (assetsChanged) this._applyAssets();
    const { programmesX, clipWidth, viewHeight } = this._settings;
    this.patch({
      Logos: { h: viewHeight },
      Programmes: { x: programmesX, w: clipWidth, h: viewHeight },
      Ruler: { x: programmesX, w: clipWidth },
      Track: { x: programmesX, w: Math.min(TRACK.w, clipWidth) },
      Now: { x: programmesX, w: clipWidth, h: viewHeight - RULER.y },
    });
    this._makeFlag();
    if (store && store !== this._store) this._start(store);
  }

  // The "NOW" flag: one rounded texture in the now colour, made again only if its text or colour changes
  _makeFlag() {
    const { nowLabel, nowColor } = this._settings;
    const key = `${nowLabel}|${nowColor}`;
    if (key === this._flagKey) return;
    this._flagKey = key;
    const w = (nowLabel || '').length * 20 + 10; // today's width rule
    this.tag('Now.Layer.Line').color = nowColor;
    this.tag('Now.Layer.Flag').patch({
      w,
      texture: Lightning.Tools.getRoundRect(
        w,
        NOW_FLAG.h,
        NOW_FLAG.h / 2 - 1,
        0,
        0,
        true,
        nowColor
      ),
      Text: { x: w / 2, text: { text: nowLabel || '' } },
    });
  }

  // The now line and flag at "now" (grid x, so keys don't move them; their layer slides)
  _placeNow() {
    if (!this._grid) return;
    const x = this._grid.xOf(this._grid.now());
    this.tag('Now.Layer.Line').patch({ visible: true, x: x + NOW_LINE.x });
    this.tag('Now.Layer.Flag').patch({ visible: true, x: x + NOW_FLAG.x });
  }

  // Every tick (a minute): the now line, cards that went live or ended recoloured, and the visible
  // rows checked against the store's stale rules in memory, no request unless stale (render →
  // ensureRows): every 2 hours all programmes go stale; the visible rows are fetched again, the rest of
  // the grid when it comes into view. Replaces today's hourly full rebuild.
  _startNowTimer() {
    if (this._nowTimer) clearInterval(this._nowTimer);
    this._nowTimer = setInterval(() => {
      this._placeNow();
      this._render();
    }, this._settings.tickMs);
  }

  _start(store) {
    if (this._unsubscribe) this._unsubscribe();
    this._store = store;
    this._makeWindow();
    this._makeSlots(this._grid.slotCount);
    this._subscribe();
    this._placeNow();
    this._startNowTimer();
    this._render();
  }

  /**
   * A fresh start on the store's current list (Live TV opened again, not back from the player): focus
   * and scroll as on the first visit. Cards and their texts are kept (still keyed by programme).
   */
  reset() {
    if (!this._store) return;
    this._clearFocus();
    this._animated = false;
    // Row slots are given out again: the same row number may be another channel on the new list
    this._slotRows = this._slotRows.map(() => null);
    this._makeWindow();
    this._placeNow();
    this._render();
  }

  _makeWindow() {
    const store = this._store;
    this._channels = store.channels();
    const { viewWidth, viewHeight, verticalFocus, verticalScroll, now } = this._settings;
    this._grid = new GridWindow({
      rowCount: () => this._channels.length,
      programmes: (row) => {
        const channel = this._channels[row];
        return channel ? store.programmes(channel.id) : null;
      },
      viewWidth,
      viewHeight,
      verticalFocus,
      verticalScroll,
      ...(now && { now }),
      // The same origin as the window before (a reset, e.g. hours later): kept cards and ruler labels
      // were placed from it and keep their x (a new origin would shift them all)
      ...(this._grid && { origin: this._grid.origin }),
    });
  }

  _subscribe() {
    const store = this._store;
    if (this._unsubscribe) this._unsubscribe();
    this._unsubscribe = store.onChange((change) => {
      if (change.lists.includes(store.currentListId)) this._channels = store.channels();
      // Refetched programmes for the focused row: keep focus on the same programme
      const focused = this._grid.focus && this._channels[this._grid.focus.row];
      if (focused && change.programmes.includes(focused.id)) this._grid.refreshFocus();
      this._render();
    });
  }

  // Back on screen (e.g. from the player): listen to the store again, the now line to now
  _attach() {
    if (!this._store || this._unsubscribe) return;
    this._subscribe();
    this._placeNow();
    this._startNowTimer();
    this._render();
  }

  _detach() {
    if (this._unsubscribe) this._unsubscribe();
    this._unsubscribe = null;
    if (this._textFrame !== null) cancelAnimationFrame(this._textFrame);
    this._textFrame = null;
    if (this._nowTimer) clearInterval(this._nowTimer);
    this._nowTimer = null;
    this._stopPreviewTimer();
  }

  get grid() {
    return this._grid;
  }

  /** The focused programme's channel, or null */
  get focusedChannel() {
    return (this._grid?.focus && this._channels[this._grid.focus.row]) || null;
  }

  // ---------------------------------------------------------------- focus and keys

  /** True if some row has programmes (the page enters the grid only then) */
  canEnter() {
    return !!this._grid && this._grid.hasProgrammes();
  }

  /**
   * Into the grid from the categories: back where focus was (Back or Up took it out; the grid keeps its
   * focus and scroll meanwhile), or the first row's live programme the first time on this list.
   * False if nothing to land on.
   */
  enter() {
    if (!this._grid) return false;
    const result = this._grid.resume();
    this._afterMove(result);
    return result.moved;
  }

  _focus() {
    this._focused = true;
    this._showFocus();
    this._focusChanged();
  }

  _unfocus() {
    this._focused = false;
    this._clearFocus();
    this._stopPreviewTimer();
  }

  // Focus moved (or the grid got focus): after previewDelayMs on the same programme, tell the page
  _focusChanged() {
    this._stopPreviewTimer();
    if (!this._focused || !this._grid?.focus) return;
    const { row, id, start } = this._grid.focus;
    this._previewTimer = setTimeout(() => {
      this._previewTimer = null;
      const focus = this._grid?.focus;
      if (!this._focused || !focus || focus.row !== row || focus.id !== id || focus.start !== start)
        return;
      const programme = this._grid.focusedProgramme();
      const channel = this._channels[row];
      if (programme && channel) this.fireAncestors('$epgFocusSettled', channel, programme);
    }, this._settings.previewDelayMs);
  }

  _stopPreviewTimer() {
    if (this._previewTimer !== null) clearTimeout(this._previewTimer);
    this._previewTimer = null;
  }

  _handleEnter() {
    if (this._settings.keysBlocked()) return true;
    this._select();
    return true;
  }

  _select() {
    const programme = this._grid?.focusedProgramme();
    const channel = this.focusedChannel;
    if (programme && channel) this.fireAncestors('$epgSelect', channel, programme);
  }

  // ---------------------------------------------------------------- mouse

  // Called by Lightning for each element newly under the pointer (cards, logos, their containers)
  _handleHover(element) {
    if (!this._grid || this._settings.keysBlocked()) return;
    this._pointAt(element);
  }

  _handleClick(target) {
    if (!this._grid || this._settings.keysBlocked()) return true;
    if (this._pointAt(target)) this._select();
    return true;
  }

  _handleScroll(event) {
    if (!this._focused || this._settings.keysBlocked()) return true;
    if (event.deltaY > 0) this._move('down');
    else if (event.deltaY < 0) this._move('up');
    return true;
  }

  // A card or a logo under the pointer: focus there without scrolling. True if it is one.
  _pointAt(element) {
    const grid = this._grid;
    let result = null;
    if (element && element._epgProgramme) {
      const row = element._epgRow;
      const index = grid.programmesOf(row)?.indexOf(element._epgProgramme) ?? -1;
      result = index >= 0 ? grid.pointAt(row, index) : null;
    } else if (element && element._epgSlot !== undefined) {
      const row = this._slotRows[element._epgSlot];
      if (row != null) result = grid.pointAtRow(row);
    }
    if (!result) return false;
    if (result.moved) {
      this.fireAncestors('$epgHovered');
      this._showFocus();
      this._focusChanged();
    }
    return true;
  }

  _handleRight() {
    return this._move('right');
  }

  _handleLeft() {
    return this._move('left');
  }

  _handleDown() {
    return this._move('down');
  }

  _handleUp() {
    return this._move('up');
  }

  // A key: false lets the page handle it (row ends, Up from the first row). A key sooner than its
  // delay after the last accepted one of the same direction (KEY_DELAYS_MS: Up / Down and the wheel,
  // or Left / Right) is dropped.
  _move(direction) {
    if (!this._grid) return false;
    if (this._settings.keysBlocked()) return true;
    const vertical = direction === 'up' || direction === 'down';
    const now = Date.now();
    const last = vertical ? this._lastVerticalAt : this._lastHorizontalAt;
    if (now - last < (vertical ? KEY_DELAYS_MS.VERTICAL : KEY_DELAYS_MS.HORIZONTAL)) return true;
    const result = this._grid[direction]();
    if (!result.moved) return false;
    if (vertical) this._lastVerticalAt = now;
    else this._lastHorizontalAt = now;
    this._animated = true;
    this._afterMove(result);
    return true;
  }

  // Only what the move changed: the window (scroll or rows), otherwise just the focus
  _afterMove(result) {
    if (result.scrolledX || result.scrolledY || result.rowsChanged) this._render();
    else this._showFocus();
    if (result.moved) this._focusChanged();
  }

  // The focused card in the focus colour; the overlay only if the card can't show its text
  _showFocus() {
    const grid = this._grid;
    if (!this._focused || !grid || !grid.focus) {
      this._clearFocus();
      return;
    }
    const programme = grid.focusedProgramme();
    const channel = this._channels[grid.focus.row];
    const card = programme && channel ? this._pool.get(this._key(channel.id, programme)) : null;
    if (this._focusCard && this._focusCard !== card) this._restoreCard(this._focusCard);
    this._focusCard = card || null;
    if (card) card.color = COLORS.focus;
    if (!programme) {
      this._overlay.visible = false;
      this._focusTime.visible = false;
      return;
    }

    const now = grid.now();
    const live = programme.start <= now && now < programme.end;
    const { x, w } = grid.card(programme);
    const placement = {
      cardX: x,
      cardW: w,
      needW: this._needWidth(programme, live),
      viewLeft: grid.scrollX,
      viewWidth: this._settings.clipWidth,
    };
    if (!needsOverlay(placement)) {
      this._overlay.visible = false;
      this._showFocusTime(card, programme, live);
      return;
    }
    this._focusTime.visible = false;
    const box = overlayBox(placement);
    const overlay = this._overlay;
    overlay.patch({ visible: true, x: box.x, y: grid.rowY(grid.focus.row), w: box.w });
    const title = overlay.tag('Title');
    title.text.wordWrapWidth = Math.max(0, box.w - 2 * PADDING);
    title.text.text = programme.title || '';
    overlay.tag('Time').text.text = `${clock(programme.start)} - ${clock(programme.end)}`;
    overlay.tag('Icon').visible = live && box.w >= LIVE_ICON.x + LIVE_ICON.w;
  }

  // A focused card that isn't live: its title up (if it has one) and the focus time below it. Its
  // title waiting in the text queue gets the top position there (_applyText).
  _showFocusTime(card, programme, live) {
    const focusTime = this._focusTime;
    if (!card || live) {
      focusTime.visible = false;
      return;
    }
    const layout = cardText({
      w: card.w,
      live: false,
      focused: true,
      minTextWidth: this._settings.minTextWidth,
    });
    if (!layout.title) {
      focusTime.visible = false;
      return;
    }
    card.tag('Title').y = layout.titleY;
    focusTime.patch({ visible: true, x: card.x + layout.padding, y: card.y + TIME.y });
    focusTime.text.cutEx = layout.room;
    focusTime.text.text = `${clock(programme.start)} - ${clock(programme.end)}`;
  }

  _clearFocus() {
    if (this._focusCard) this._restoreCard(this._focusCard);
    this._focusCard = null;
    if (this._overlay) this._overlay.visible = false;
    if (this._focusTime) this._focusTime.visible = false;
  }

  // Back to the card's own look: colour, and the title in the middle for a card that isn't live
  _restoreCard(card) {
    card.color = card._epgLive ? COLORS.live : COLORS.card;
    const layout = cardText({
      w: card.w,
      live: card._epgLive,
      focused: false,
      minTextWidth: this._settings.minTextWidth,
    });
    card.tag('Title').y = layout.titleY;
  }

  // Width the programme's title, time (and live icon) need, measured once per programme
  _needWidth(programme, live) {
    const key = `${programme.id}|${programme.start}`;
    let width = this._needWidths.get(key);
    if (width === undefined) {
      const text = Math.max(
        textWidth(programme.title, TITLE),
        textWidth(`${clock(programme.start)} - ${clock(programme.end)}`, TIME)
      );
      width = Math.ceil(text) + 2 * PADDING;
      this._needWidths.set(key, width);
    }
    return live ? Math.max(width, LIVE_ICON.x + LIVE_ICON.w + PADDING) : width;
  }

  // A card's key: channel, programme id and start (unique even if the API repeats an id in a row)
  _key(channelId, programme) {
    return `${channelId}|${programme.id}|${programme.start}`;
  }

  // ---------------------------------------------------------------- elements

  _makeSlots(count) {
    const rowsLayer = this.tag('Programmes.Layer');
    const logosLayer = this.tag('Logos.Layer');
    rowsLayer.childList.clear();
    logosLayer.childList.clear();
    const { viewWidth, cardCapacity } = this._settings;
    const { logoBackground, liveIcon } = this._settings.assets;

    const rulerLayer = this.tag('Ruler.Layer');
    rulerLayer.childList.clear();
    this._labels = new CardPool(
      () =>
        rulerLayer.childList.a({
          text: {
            text: '',
            fontFace: RULER.fontFace,
            fontSize: RULER.fontSize,
            textColor: COLORS.text,
          },
        }),
      RULER.capacity
    );

    // Drawn in this order: placeholders, cards, the focus overlay on top
    const placeholders = rowsLayer.childList.a({});
    const cards = rowsLayer.childList.a({ collision: 2 });
    this._pool = new CardPool(() => this._makeCard(cards), cardCapacity);

    this._slots = [];
    this._slotRows = new Array(count).fill(null);
    for (let i = 0; i < count; i++) {
      const placeholder = placeholders.childList.a({
        rect: true,
        h: CARD_H,
        w: viewWidth,
        color: COLORS.card,
        visible: false,
      });
      const logo = logosLayer.childList.a({
        visible: false,
        collision: true,
        w: LOGO.w,
        h: LOGO.h,
        Background: { w: LOGO.w, h: LOGO.h, ...(logoBackground && { src: logoBackground }) },
        Icon: {
          x: (LOGO.w - LOGO.iconW) / 2,
          y: (LOGO.h - LOGO.iconH) / 2,
          w: LOGO.iconW,
          h: LOGO.iconH,
        },
      });
      logo._epgSlot = i;
      this._slots.push({ logo, placeholder });
    }

    // The focused card's time, for a card that isn't live (one text for the whole grid)
    this._focusTime = rowsLayer.childList.a({
      visible: false,
      text: {
        text: '',
        fontFace: TIME.fontFace,
        fontSize: TIME.fontSize,
        wordWrap: false,
        textColor: COLORS.text,
      },
    });

    this._overlay = rowsLayer.childList.a({
      rect: true,
      h: CARD_H,
      color: COLORS.focus,
      visible: false,
      Title: {
        x: PADDING,
        y: TITLE.y,
        text: {
          text: '',
          fontFace: TITLE.fontFace,
          fontSize: TITLE.fontSize,
          maxLines: 1,
          textColor: COLORS.text,
        },
      },
      Time: {
        x: PADDING,
        y: TIME.y,
        text: {
          text: '',
          fontFace: TIME.fontFace,
          fontSize: TIME.fontSize,
          wordWrap: false,
          textColor: COLORS.text,
        },
      },
      Icon: { ...LIVE_ICON, visible: false, ...(liveIcon && { src: liveIcon }) },
    });
  }

  // Image urls given after the slots were made: on the logo backgrounds and the cards made so far
  _applyAssets() {
    const { liveIcon, logoBackground } = this._settings.assets;
    for (const slot of this._slots) {
      if (logoBackground) slot.logo.tag('Background').src = logoBackground;
    }
    if (liveIcon && this._pool) this._pool.all.forEach((card) => (card.tag('Icon').src = liveIcon));
    if (liveIcon && this._overlay) this._overlay.tag('Icon').src = liveIcon;
  }

  _makeCard(parent) {
    const { liveIcon } = this._settings.assets;
    return parent.childList.a({
      rect: true,
      collision: true,
      h: CARD_H,
      color: COLORS.card,
      Title: {
        y: TITLE.y,
        text: {
          text: '',
          fontFace: TITLE.fontFace,
          fontSize: TITLE.fontSize,
          maxLines: 1,
          textColor: COLORS.text,
        },
      },
      Time: {
        y: TIME.y,
        text: {
          text: '',
          fontFace: TIME.fontFace,
          fontSize: TIME.fontSize,
          wordWrap: false,
          textColor: COLORS.text,
        },
      },
      Icon: { ...LIVE_ICON, visible: false, ...(liveIcon && { src: liveIcon }) },
    });
  }

  // A card's content: position, width, colour now; its texts later (_queueText), when it is in view.
  // Each text is a canvas render and a texture upload, the most expensive thing per card on a TV, so
  // the frame right after a key carries none of them and cards off screen (the buffer) get none yet.
  _applyCard(card, programme, now) {
    const { x, w } = this._grid.card(programme);
    const live = programme.start <= now && now < programme.end;
    card.x = x;
    card.w = w;
    card._epgLive = live;
    card.color = live ? COLORS.live : COLORS.card;
    card.visible = true;
    card._epgText = programme;
    card.tag('Title').visible = false;
    card.tag('Time').visible = false;
    card.tag('Icon').visible = live && w >= LIVE_ICON.x + LIVE_ICON.w;
    this._textQueue.add(card);
  }

  // The card's texts by cardText: a text it doesn't show is emptied (frees its texture), not hidden
  _applyText(card, programme) {
    const w = card.w;
    const layout = cardText({
      w,
      live: card._epgLive,
      focused: card === this._focusCard,
      minTextWidth: this._settings.minTextWidth,
    });
    const title = card.tag('Title');
    const time = card.tag('Time');
    title.visible = layout.title;
    time.visible = layout.time;
    if (layout.title) {
      title.patch({ x: layout.padding, y: layout.titleY });
      title.text.wordWrapWidth = Math.max(0, w > WRAP_WIDE ? w - 20 : w - 50);
      title.text.cutEx = layout.room;
      title.text.text = programme.title || '';
    } else {
      title.text.text = '';
    }
    if (layout.time) {
      time.x = layout.padding;
      time.text.cutEx = layout.room;
      time.text.text = `${clock(programme.start)} - ${clock(programme.end)}`;
    } else {
      time.text.text = '';
    }
  }

  // Texts for queued cards in view (where the scroll is going), at most textsPerFrame per frame,
  // starting on the frame after the one a key's move is drawn in. Cards off screen wait in the queue.
  _scheduleTexts() {
    if (this._textFrame !== null || !this._textQueue.size) return;
    // Two frames on: the next frame draws the move itself
    this._textFrame = requestAnimationFrame(() => {
      this._textFrame = requestAnimationFrame(() => {
        this._textFrame = null;
        this._applyQueuedTexts();
      });
    });
  }

  _applyQueuedTexts() {
    const grid = this._grid;
    if (!grid) return;
    const { clipWidth, viewHeight, textsPerFrame } = this._settings;
    const left = grid.scrollX;
    const right = left + clipWidth;
    const top = grid.scrollY - CARD_H;
    const bottom = grid.scrollY + viewHeight;
    let done = 0;
    let waiting = false;
    for (const element of this._textQueue) {
      if (!element.visible) continue;
      const label = element._epgLabelTime !== undefined;
      // A label: in view if its text (about 60 px) is; a card: if any of it is
      const w = label ? 60 : element.w;
      if (element.x + w <= left || element.x >= right) continue;
      if (!label && (element.y <= top || element.y >= bottom)) continue;
      if (done === textsPerFrame) {
        waiting = true;
        break;
      }
      this._textQueue.delete(element);
      if (label) element.text.text = labelText(element._epgLabelTime);
      else this._applyText(element, element._epgText);
      done++;
    }
    // More in view: next frame (one frame per batch)
    if (waiting) {
      this._textFrame = requestAnimationFrame(() => {
        this._textFrame = null;
        this._applyQueuedTexts();
      });
    }
  }

  // ---------------------------------------------------------------- render

  /** Draws the window: logos and placeholders per row slot, the cards of every row's window time */
  _render() {
    const grid = this._grid;
    if (!grid) return;
    const [first, last] = grid.windowRows();
    const { slotRows, changed } = assignRows(this._slotRows, first, last);
    this._slotRows = slotRows;
    const now = grid.now();

    for (let i = 0; i < this._slots.length; i++) {
      const slot = this._slots[i];
      const row = slotRows[i];
      if (row == null) {
        slot.logo.visible = false;
        slot.placeholder.visible = false;
        continue;
      }
      if (changed.includes(i)) {
        slot.logo.patch({ visible: true, y: grid.rowY(row) });
        slot.logo.tag('Icon').src = this._channels[row]?.icon;
      }
      const items = grid.programmesOf(row);
      if (items && items.length) slot.placeholder.visible = false;
      else slot.placeholder.patch({ visible: true, x: grid.scrollX, y: grid.rowY(row) });
    }

    // Every row's programmes in the window time, as one set of cards
    const keys = [];
    const entries = [];
    for (let row = first; row <= last; row++) {
      const channel = this._channels[row];
      const items = grid.programmesOf(row);
      if (!channel || !items || !items.length) continue;
      const [from, to] = grid.windowProgrammes(row);
      for (let i = from; i < to; i++) {
        keys.push(this._key(channel.id, items[i]));
        entries.push({ programme: items[i], row, channelId: channel.id });
      }
    }
    const { shown, released } = this._pool.show(keys);
    for (const card of released) card.visible = false;
    for (let i = 0; i < shown.length; i++) {
      const { card, fresh } = shown[i];
      const { programme, row } = entries[i];
      // Content (texts) only for a card given to this programme now, or a programme that changed in
      // refetched data (same id and start, other title or end): an unchanged one keeps its texts
      if (fresh || !sameCardContent(card._epgProgramme, programme)) {
        this._applyCard(card, programme, now);
      } else {
        // Live or ended since it was set (the tick): colour and live icon only, no texts
        const live = programme.start <= now && now < programme.end;
        if (live !== card._epgLive) {
          card._epgLive = live;
          if (card !== this._focusCard) card.color = live ? COLORS.live : COLORS.card;
          card.tag('Icon').visible = live && card.w >= LIVE_ICON.x + LIVE_ICON.w;
          // Live: its time and the title up; ended: the title back in the middle, no time
          card._epgText = programme;
          this._textQueue.add(card);
        }
      }
      card._epgProgramme = programme;
      card._epgRow = row;
      card.y = grid.rowY(row);
      card.visible = true;
    }

    // Ruler labels for the window time, kept with their time (texts queued like the cards')
    const [from, to] = grid.windowTime();
    const times = labelTimes(from, to);
    const labels = this._labels.show(times);
    for (const label of labels.released) label.visible = false;
    for (const { key: time, card: label, fresh } of labels.shown) {
      if (fresh) {
        label.x = grid.xOf(time) + RULER.textX;
        label._epgLabelTime = time;
        label.text.text = '';
        this._textQueue.add(label);
      }
      label.visible = true;
    }

    // Scroll indicator: how far the view is through the loaded time range
    const range = this._store.timeRange();
    const thumb = thumbX(
      grid.scrollX,
      grid.xOf(range.start),
      grid.xOf(range.end),
      TRACK.w,
      TRACK.thumbW
    );

    // Layers: slide once keys move the grid (the same default animation as today's rows); they jump
    // when animations are off (ANIMATIONS_ENABLED)
    const programmesLayer = this.tag('Programmes.Layer');
    const logosLayer = this.tag('Logos.Layer');
    const rulerLayer = this.tag('Ruler.Layer');
    const nowLayer = this.tag('Now.Layer');
    const thumbElement = this.tag('Track.Thumb');
    if (this._animated && ANIMATIONS_ENABLED) {
      programmesLayer.setSmooth('x', -grid.scrollX);
      programmesLayer.setSmooth('y', -grid.scrollY);
      logosLayer.setSmooth('y', -grid.scrollY);
      rulerLayer.setSmooth('x', -grid.scrollX);
      nowLayer.setSmooth('x', -grid.scrollX);
      thumbElement.setSmooth('x', thumb);
    } else {
      programmesLayer.patch({ x: -grid.scrollX, y: -grid.scrollY });
      logosLayer.y = -grid.scrollY;
      rulerLayer.x = -grid.scrollX;
      nowLayer.x = -grid.scrollX;
      thumbElement.x = thumb;
    }

    this._showFocus();
    this._scheduleTexts();

    const [visibleFirst, visibleLast] = grid.visibleRows();
    if (visibleLast >= visibleFirst) this._store.ensureRows(visibleFirst, visibleLast);
  }
}

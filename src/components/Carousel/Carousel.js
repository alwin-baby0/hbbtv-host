import { Lightning } from '@lightningjs/sdk';
import Card from './Card.js';
import RailCard from './RailCard.js';
import CardWindow from './CardWindow.js';
import CarouselDataSource from './CarouselDataSource.js';
import { ANIMATIONS_ENABLED } from '../../utils/appUtils';

// Room around the visible slots so the focused card's scale and border aren't clipped
const PADDING = 30;
const SLIDE = { duration: 0.3, timingFunction: 'ease-out' };

// Settings accepted by the props setter (anything else is ignored)
const SETTINGS = [
  'visibleCount',
  'bufferCount',
  'cardWidth',
  'cardHeight',
  'gap',
  'recycleCards',
  'cardType',
  'cardConfig',
  'loadMoreThreshold',
  'clipToVisible',
  'infinite',
  'focusMode',
  'emptyLeftAtStart',
  'endCount',
  'endWidth',
  'keyDelay',
];

/**
 * Horizontal carousel that keeps a fixed number of card elements.
 *
 * - CarouselDataSource maps card numbers to items (wrapping in infinite mode).
 * - CardWindow decides which card numbers need an element.
 * - This component creates/destroys (or recycles) the card elements accordingly. Each card sits at
 *   x = (cardNumber − firstVisible) × step inside the Strip, so the Strip itself always comes back to
 *   the left of the Viewport; a move shifts the cards and slides the Strip to cover it.
 *
 * Settings are read on setItems; changing them takes effect on the next setItems. They can also be
 * passed together with the items through `props` (the app's template + props pattern).
 *
 * Cards: by default each card is a `cardType` (Card) that gets `item`. With `cardConfig(item, index)`
 * returning a template ({ type, ...props }) each card is a RailCard that builds that template, so an
 * app can reuse its existing card components and their props.
 *
 * Signals (via fireAncestors): $carouselFocusChanged(item, index), $carouselItemSelected(item, index),
 * $carouselLoadMore(loadedCount), $carouselHovered(item, index).
 *
 * Mouse: hovering a card focuses it without scrolling (the content stays under the pointer); the next
 * Left/Right moves on from that card. A click does the same as Enter on that card.
 *
 * Loading more data: pass `hasMore: true` with setItems/appendItems while more items may come. The
 * carousel then doesn't wrap, and asks for more ($carouselLoadMore, once per batch) when focus gets
 * within loadMoreThreshold items of the last loaded one. With `hasMore: false` (the default) and
 * more items than visible slots it scrolls infinitely.
 */
export default class Carousel extends Lightning.Component {
  visibleCount = 5;
  bufferCount = 2;
  cardWidth = 300;
  cardHeight = 420;
  gap = 40;
  recycleCards = true;
  cardType = Card;
  loadMoreThreshold = 7;
  // false: cards outside the visible slots peek in at the screen edges; true: clip to the slots
  clipToVisible = false;
  // false: never wrap; the carousel stops at the first and last item even when all are loaded
  infinite = true;
  // 'left': focus stays in the leftmost slot and the rail scrolls on every move; 'edge': focus moves
  // across the visible cards and the rail scrolls only at its edges
  focusMode = 'left';
  // true: in infinite mode nothing shows left of the first card until the rail first scrolls
  emptyLeftAtStart = false;
  // Rails that don't wrap: cards in view once the rail stops at its last item (null: visibleCount).
  // Set it to the number of whole cards on screen so no empty space is left after the last card.
  endCount = null;
  // Rails that don't wrap: the width the rail can show. At the end the cards slide left just enough
  // for the last card to end inside it (the first card in view is then partly cut, like a classic TV
  // rail). null: no end alignment.
  endWidth = null;
  // (item, index) => template for the card, e.g. { type: PosterCard, props: {...} }; null: cardType
  cardConfig = null;
  // Left / Right sooner than this (ms) after the last one let through are dropped (taken, the carousel
  // doesn't move); 0: none
  keyDelay = 0;

  // collision 2: Lightning passes pointer events through to the cards (which have collision true)
  static _template() {
    return {
      collision: 2,
      Viewport: {
        collision: 2,
        Strip: { collision: 2, transitions: { x: SLIDE } },
      },
    };
  }

  _construct() {
    this._dataSource = new CarouselDataSource();
    this._window = new CardWindow();
    this._cards = new Map(); // card number → card element
    this._hasMore = false;
    this._loadRequested = false;
    this._started = false;
    // Card number focused by the mouse; null when focus follows the keyboard (the CardWindow)
    this._pointerFocus = null;
    // Card number the card positions are relative to (the first visible one after the last move)
    this._baseCardNumber = 0;
  }

  get _Strip() {
    return this.tag('Viewport.Strip');
  }

  get _step() {
    return this.cardWidth + this.gap;
  }

  /**
   * Template + props entry point: `{ items, hasMore, ...settings }`. Applies the settings, then
   * replaces the items (same as setItems).
   */
  set props({ items = [], hasMore = false, ...settings } = {}) {
    SETTINGS.forEach((key) => {
      if (key in settings) this[key] = settings[key];
    });
    this.setItems(items, { hasMore });
  }

  /** Replaces the items and starts again at the first item. */
  setItems(items, { hasMore = false } = {}) {
    this._started = true;
    this._hasMore = hasMore;
    this._loadRequested = false;
    this._pointerFocus = null;
    this._dataSource.setItems(items);

    // A fresh window (settings may have changed); everything currently shown is removed
    this._window = new CardWindow({
      visibleCount: this.visibleCount,
      bufferCount: this.bufferCount,
      infinite: this.infinite,
      focusMode: this.focusMode,
      emptyLeftAtStart: this.emptyLeftAtStart,
      endCount: this.endCount,
    });
    this._layout();
    this._baseCardNumber = 0;
    const changes = this._window.setLength(this._dataSource.length, { hasMore });
    changes.removed = [...this._cards.keys()];
    this._sync(changes);
    this._placeStrip({ animate: false });
    this._notifyFocus();
    this._checkLoadMore();
  }

  /**
   * Adds items at the end, keeping focus and the cards on screen. Pass `hasMore: false` with the
   * last batch (or alone, with no items) to allow infinite scrolling.
   */
  appendItems(items, { hasMore = false } = {}) {
    if (!this._started) {
      this.setItems(items, { hasMore });
      return;
    }

    const wasEmpty = this._dataSource.isEmpty;
    const hasMoreChanged = hasMore !== this._hasMore;
    const added = this._dataSource.appendItems(items);
    this._hasMore = hasMore;
    // A new request only after real progress, so an empty batch can't cause a request loop
    if (added > 0 || hasMoreChanged) this._loadRequested = false;

    this._sync(this._window.update(this._dataSource.length, { hasMore }));
    this._placeStrip({ animate: !wasEmpty });
    if (wasEmpty) this._notifyFocus();
    this._checkLoadMore();
  }

  /** Whether more items may still be loaded (as last passed to setItems/appendItems). */
  get hasMore() {
    return this._hasMore;
  }

  /** Moves focus one card right. Returns false when blocked (end of the items in normal mode). */
  next() {
    return this._move(1);
  }

  /** Moves focus one card left. Returns false when blocked (start of the items in normal mode). */
  previous() {
    return this._move(-1);
  }

  /**
   * Jumps to an item index without animation. In infinite mode the index wraps and the nearest card
   * number for that item is used; in normal mode it is clamped to the items.
   */
  focusOn(index) {
    const { length } = this._dataSource;
    if (length === 0) return;

    this._pointerFocus = null;
    let cardNumber = index;
    if (this._window.isInfinite) {
      let delta = this._dataSource.indexOf(index) - this._dataSource.indexOf(this._window.focus);
      if (delta > length / 2) delta -= length;
      if (delta < -length / 2) delta += length;
      cardNumber = this._window.focus + delta;
    }

    this._sync(this._window.focusOn(cardNumber));
    this._placeStrip({ animate: false });
    this._notifyFocus();
    this._checkLoadMore();
  }

  /**
   * Focuses the visible card whose centre is nearest to a screen x position, without scrolling
   * (moving up or down from another row keeps the position). Left/Right then move on from it.
   */
  focusNearestX(screenX) {
    const { length } = this._dataSource;
    if (length === 0) return;
    const [carouselX] = this.core.getAbsoluteCoords(0, 0);
    const first = this._window.firstVisible;
    let slot = Math.round((screenX - carouselX - this.cardWidth / 2) / this._step);
    slot = Math.max(0, Math.min(slot, this.visibleCount - 1));
    let cardNumber = first + slot;
    // Without wrapping there may be fewer items than visible slots
    if (!this._window.isInfinite) cardNumber = Math.min(cardNumber, length - 1);

    this._pointerFocus = cardNumber === this._window.focus ? null : cardNumber;
    this._refocus();
    this._notifyFocus();
  }

  get items() {
    return this._dataSource.items;
  }

  /** Card number of the focused card: the hovered one, or the keyboard focus. */
  get _focusedCardNumber() {
    return this._pointerFocus ?? this._window.focus;
  }

  /** Item index of the focused card, or -1 when there are no items. */
  get focusIndex() {
    return this._dataSource.indexOf(this._focusedCardNumber);
  }

  get isInfinite() {
    return this._window.isInfinite;
  }

  /** Card elements that currently exist. */
  get elementCount() {
    return this._Strip.children.length;
  }

  /** Card numbers that currently have an element, left to right (for debugging). */
  get cardNumbers() {
    return [...this._window.cardNumbers];
  }

  _move(step) {
    // After a hover, move on from the hovered card (it may be several slots right of the keyboard focus)
    if (this._pointerFocus !== null) {
      step = this._pointerFocus + step - this._window.focus;
      this._pointerFocus = null;
      if (step === 0) {
        this._refocus();
        this._notifyFocus();
        return true;
      }
    }
    const changes = this._window.move(step);
    if (!changes) return false;
    this._sync(changes);
    this._placeStrip({ animate: true });
    this._notifyFocus();
    this._checkLoadMore();
    return true;
  }

  // Signals sent before the carousel is attached (e.g. props set while its rail is being created)
  // reach no ancestor, so they are sent again once it is attached
  _attach() {
    this._notifyFocus();
    this._checkLoadMore();
  }

  /** Asks for more items (once per batch) when focus is near the last loaded item. */
  _checkLoadMore() {
    if (!this._hasMore || this._loadRequested || !this.attached) return;
    // While hasMore is true the carousel is bounded, so focus is the item index
    const remaining = this._dataSource.length - 1 - this._window.focus;
    if (remaining > this.loadMoreThreshold) return;
    this._loadRequested = true;
    this.fireAncestors('$carouselLoadMore', this._dataSource.length);
  }

  _notifyFocus() {
    if (this._dataSource.isEmpty || !this.attached) return;
    this.fireAncestors(
      '$carouselFocusChanged',
      this._dataSource.at(this._focusedCardNumber),
      this.focusIndex
    );
  }

  /**
   * Repositions the cards relative to the first visible card number and slides the Strip back to
   * the left of the Viewport.
   *
   * Why relative: the Strip has no size, so its bounds are just its origin. With cards at
   * cardNumber × step the Strip would drift far outside the Viewport after a few moves; Lightning
   * then marks it inactive and skips everything in it for pointer hit-testing (hover and click stop
   * working, although the cards still render).
   *
   * When animating, the Strip may only lag so far behind its target that everything on screen still
   * has a card element: bufferCount cards when clipped to the visible slots, one less when the
   * nearest hidden card peeks in. With fast key presses it jumps forward to that limit first and
   * slides the rest.
   */
  _placeStrip({ animate }) {
    const strip = this._Strip;
    const { firstVisible } = this._window;
    const target = PADDING - this._endShift(firstVisible);
    // Focus moved inside the view and the end shift stayed the same: nothing to move
    if (animate && firstVisible === this._baseCardNumber && target === this._stripTarget) return;
    this._stripTarget = target;
    const shift = (firstVisible - this._baseCardNumber) * this._step;
    this._baseCardNumber = firstVisible;
    this._cards.forEach((card, cardNumber) => {
      card.x = (cardNumber - firstVisible) * this._step;
    });

    // stop() before a direct set: a running transition would overwrite x on the next frame
    const transition = strip.transition('x');
    transition.stop();

    if (!animate || !ANIMATIONS_ENABLED) {
      strip.x = target;
      return;
    }

    // The cards moved left by `shift`; moving the Strip right by the same amount keeps what is on
    // screen in place, then the Strip slides back to the target
    strip.x += shift;

    const lagCards = this.clipToVisible ? this.bufferCount : this.bufferCount - 1;
    const maxLag = Math.max(0, lagCards) * this._step;
    const lag = strip.x - target;
    if (Math.abs(lag) > maxLag) {
      strip.x = target + Math.sign(lag) * maxLag;
    }
    strip.setSmooth('x', target);
  }

  /**
   * endWidth: how far the cards slide left at the end so the last card ends inside endWidth. Never
   * further than the row has scrolled (firstVisible cards), so the first item never moves left of
   * the row's start: a short row whose items all fit on screen counts as "at the end" from the
   * start, and must stay where it is. Never so far that the focused card is cut either (focusMode
   * 'left': the focused card is the first one in view): the cards slide the rest of the way once
   * focus moves on to the last cards.
   */
  _endShift(firstVisible) {
    if (this.endWidth == null || !this._window.atEnd) return 0;
    const lastRight = (this._dataSource.length - 1 - firstVisible) * this._step + this.cardWidth;
    const focusedLeft = (this._window.focus - firstVisible) * this._step;
    return Math.min(Math.max(0, lastRight - this.endWidth), firstVisible * this._step, focusedLeft);
  }

  _layout() {
    const visibleWidth = this.visibleCount * this._step - this.gap;
    const preload = this.bufferCount * this._step;
    this.patch({
      w: visibleWidth,
      h: this.cardHeight,
      Viewport: {
        clipping: this.clipToVisible,
        x: -PADDING,
        y: -PADDING,
        w: visibleWidth + PADDING * 2,
        h: this.cardHeight + PADDING * 2,
        // Load the hidden cards' textures before they come into view; top and bottom keep Lightning's
        // default margin, so rows scrolling into view vertically load as they do elsewhere
        boundsMargin: [preload, 100, preload, 100],
        Strip: { y: PADDING },
      },
    });
  }

  /** Applies a CardWindow change: removes cards that left, adds cards that entered. */
  _sync({ added, removed }) {
    const spares = [];

    removed.forEach((cardNumber) => {
      const card = this._cards.get(cardNumber);
      if (!card) return;
      this._cards.delete(cardNumber);
      if (cardNumber === this._pointerFocus) this._pointerFocus = null;
      if (this.recycleCards) spares.push(card);
      else this._Strip.childList.remove(card);
    });

    added.forEach((cardNumber) => {
      let card = spares.pop();
      if (!card) {
        card = this.stage.c({
          type: this.cardConfig ? RailCard : this.cardType,
          w: this.cardWidth,
          h: this.cardHeight,
          collision: true,
          ...(this.cardConfig && { cardConfig: this.cardConfig }),
        });
        this._Strip.childList.add(card);
      }
      card.x = (cardNumber - this._baseCardNumber) * this._step;
      card.itemIndex = this._dataSource.indexOf(cardNumber);
      card.item = this._dataSource.at(cardNumber);
      this._cards.set(cardNumber, card);
    });

    // Spares not needed for this change (e.g. fewer items than before) are destroyed
    spares.forEach((card) => this._Strip.childList.remove(card));

    this._refocus();
  }

  _handleLeft() {
    if (this._keyTooSoon()) return true;
    return this.previous();
  }

  _handleRight() {
    if (this._keyTooSoon()) return true;
    return this.next();
  }

  // keyDelay: true while it hasn't passed since the last Left / Right let through
  _keyTooSoon() {
    if (!this.keyDelay) return false;
    const now = Date.now();
    if (now - (this._lastKeyAt ?? -Infinity) < this.keyDelay) return true;
    this._lastKeyAt = now;
    return false;
  }

  _handleEnter() {
    if (this._dataSource.isEmpty) return false;
    this.fireAncestors(
      '$carouselItemSelected',
      this._dataSource.at(this._focusedCardNumber),
      this.focusIndex
    );
    return true;
  }

  /** Card number of a card element (or of the card containing an element), or undefined. */
  _cardNumberOf(element) {
    let card = element;
    while (card && card.parent !== this._Strip) card = card.parent;
    if (!card) return undefined;
    for (const [cardNumber, c] of this._cards) {
      if (c === card) return cardNumber;
    }
    return undefined;
  }

  /** Focuses a card under the pointer without scrolling. */
  _focusByPointer(cardNumber) {
    if (cardNumber === undefined) return;
    if (cardNumber !== this._focusedCardNumber) {
      this._pointerFocus = cardNumber;
      this._refocus();
      this._notifyFocus();
    }
    // Sent even for the card that is already focused here: the page may have moved focus to
    // another rail meanwhile and needs it to come back to this one
    this.fireAncestors('$carouselHovered', this._dataSource.at(cardNumber), this.focusIndex);
  }

  // Lightning calls this for each newly hovered element in this component: the cards' wrappers
  // (Viewport, Strip) resolve to no card and are ignored
  _handleHover(element) {
    this._focusByPointer(this._cardNumberOf(element));
  }

  // A card under the pointer that is not this component's own element (a Card or RailCard is a
  // component of its own) reports its hover here
  $carouselCardHovered(card) {
    this._focusByPointer(this._cardNumberOf(card));
  }

  // Same as Enter on the clicked card: the card's own Enter handler first, otherwise the carousel's
  _handleClick(target) {
    const cardNumber = this._cardNumberOf(target);
    if (cardNumber === undefined) return false;
    this._focusByPointer(cardNumber);
    const card = this._cards.get(cardNumber);
    const content = card._child || card;
    if (typeof content._handleEnter === 'function' && content._handleEnter() !== false) return true;
    return this._handleEnter();
  }

  _getFocused() {
    return this._cards.get(this._focusedCardNumber) || this;
  }
}

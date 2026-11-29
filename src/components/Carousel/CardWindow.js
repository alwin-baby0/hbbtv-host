/**
 * Decides which card numbers need a card element. Plain numbers only: no Lightning, no data.
 *
 * Infinite mode (more items than visible slots, and all items loaded): the focused card is always
 * in the leftmost visible slot and the window holds `bufferCount` hidden cards on each side, so it
 * always has `visibleCount + 2 × bufferCount` card numbers. Moving by one drops a number at one end
 * and adds one at the other (`cardNumbers` is used as a deque: shift/push or pop/unshift).
 *
 * Bounded mode (all items fit in the visible slots, or more items may still be loaded): no
 * wrapping, card numbers stay within 0…length-1 and focus stops at both ends. Focus stays in the
 * leftmost slot until the view reaches the last items; then the view stops and focus moves within
 * it. With `visibleCount` items or fewer the view never scrolls. `endCount` (default visibleCount):
 * how many cards are in view once it stops at the end, so the last card can sit further right than
 * the slots focus normally moves in.
 *
 * focusMode 'edge' (instead of the default 'left'): focus moves across the visible slots and the
 * view only scrolls when focus would leave it, like a classic TV rail. Moves inside the view change
 * nothing but the focus (no cards added or removed, no slide).
 *
 * emptyLeftAtStart: in infinite mode, no cards left of card 0 until the view has scrolled or focus
 * wrapped left, so a fully loaded rail starts with nothing on its left like a bounded one.
 */
export default class CardWindow {
  constructor({
    visibleCount = 5,
    bufferCount = 2,
    infinite = true,
    focusMode = 'left',
    emptyLeftAtStart = false,
    endCount = null,
  } = {}) {
    this.visibleCount = visibleCount;
    // Bounded mode: cards in view when the view stops at the last item. More than visibleCount when
    // whole cards fit beyond the slots focus moves in (they'd otherwise be an empty space at the end).
    this.endCount = Math.max(visibleCount, endCount ?? visibleCount);
    this.bufferCount = bufferCount;
    // false: never wrap, always bounded
    this.infinite = infinite;
    this.focusMode = focusMode;
    this.emptyLeftAtStart = emptyLeftAtStart;
    this.length = 0;
    this.hasMore = false;
    this.focus = 0;
    this.cardNumbers = [];
    // focusMode 'edge': card number in the leftmost visible slot
    this._first = 0;
    // emptyLeftAtStart: becomes true once the view scrolled or focus wrapped left
    this._leftOpen = false;
  }

  get _isEdge() {
    return this.focusMode === 'edge';
  }

  get _lastStart() {
    return Math.max(0, this.length - this.endCount);
  }

  /** Bounded mode and the view has stopped at the last items. */
  get atEnd() {
    return !this.isInfinite && this.length > 0 && this.firstVisible >= this._lastStart;
  }

  get isInfinite() {
    return this.infinite && this.length > this.visibleCount && !this.hasMore;
  }

  /** Card number in the leftmost visible slot. */
  get firstVisible() {
    if (this._isEdge) {
      return this.isInfinite ? this._first : Math.min(Math.max(this._first, 0), this._lastStart);
    }
    if (this.isInfinite) return this.focus;
    return Math.min(Math.max(this.focus, 0), this._lastStart);
  }

  /** focusMode 'edge': scrolls the view just enough to keep the focused card visible. */
  _followFocus() {
    if (!this._isEdge) return;
    if (this.focus < this._first) this._first = this.focus;
    else if (this.focus > this._first + this.visibleCount - 1) {
      this._first = this.focus - this.visibleCount + 1;
    }
    if (!this.isInfinite) this._first = Math.min(Math.max(this._first, 0), this._lastStart);
  }

  /**
   * Sets the item count and starts again at card 0.
   * @returns {{ added: number[], removed: number[] }}
   */
  setLength(length, { hasMore = false } = {}) {
    this.length = Math.max(0, length | 0);
    this.hasMore = hasMore;
    this.focus = 0;
    this._first = 0;
    this._leftOpen = false;
    return this._applyRange();
  }

  /**
   * Changes the item count and/or hasMore while keeping focus (e.g. after more items were loaded).
   * @returns {{ added: number[], removed: number[] }}
   */
  update(length, { hasMore = false } = {}) {
    const wasInfinite = this.isInfinite;
    this.length = Math.max(0, length | 0);
    this.hasMore = hasMore;

    if (this.length === 0) {
      this.focus = 0;
    } else if (wasInfinite && !this.isInfinite) {
      // Back to bounded: the focused card number may be outside 0…length-1, use its item index
      const wrap = (n) => ((n % this.length) + this.length) % this.length;
      this._first = wrap(this._first);
      this.focus = wrap(this.focus);
    } else if (!this.isInfinite) {
      this.focus = Math.min(Math.max(this.focus, 0), this.length - 1);
    }
    this._followFocus();
    return this._applyRange();
  }

  /**
   * Moves focus by `step` (+1 right, -1 left).
   * @returns {{ added: number[], removed: number[] } | null} null when blocked
   */
  move(step) {
    if (this.length === 0 || step === 0) return null;

    if (!this.isInfinite) {
      const target = this.focus + step;
      if (target < 0 || target >= this.length) return null;
      this.focus = target;
      this._followFocus();
      return this._applyRange();
    }

    // Edge focus, or a rail whose left side is still empty: recompute (a dozen numbers at most)
    if (this._isEdge || this.cardNumbers.length !== this.visibleCount + 2 * this.bufferCount) {
      this.focus += step;
      this._followFocus();
      return this._applyRange();
    }

    // One step at a time keeps every move a single change at each end of the deque
    const changes = { added: [], removed: [] };
    const direction = Math.sign(step);
    for (let i = 0; i < Math.abs(step); i++) {
      this.focus += direction;
      if (direction > 0) {
        changes.removed.push(this.cardNumbers.shift());
        const added = this.cardNumbers[this.cardNumbers.length - 1] + 1;
        this.cardNumbers.push(added);
        changes.added.push(added);
      } else {
        changes.removed.push(this.cardNumbers.pop());
        const added = this.cardNumbers[0] - 1;
        this.cardNumbers.unshift(added);
        changes.added.push(added);
      }
    }
    return changes;
  }

  /**
   * Puts focus on a card number (clamped to the items in bounded mode).
   * @returns {{ added: number[], removed: number[] } | null} null when there are no items
   */
  focusOn(cardNumber) {
    if (this.length === 0) return null;
    this.focus = this.isInfinite ? cardNumber : Math.min(Math.max(cardNumber, 0), this.length - 1);
    // Edge focus: a card outside the view comes in at the left
    if (
      this._isEdge &&
      (this.focus < this._first || this.focus > this._first + this.visibleCount - 1)
    ) {
      this._first = this.focus;
    }
    this._followFocus();
    return this._applyRange();
  }

  /** Card numbers that should exist for the current focus, left to right. */
  _range() {
    if (this.length === 0) return [];

    let first = this.firstVisible - this.bufferCount;
    let last = this.firstVisible + this.visibleCount + this.bufferCount - 1;
    if (!this.isInfinite) {
      first = Math.max(first, 0);
      last = Math.min(last, this.length - 1);
    } else if (this.emptyLeftAtStart) {
      if (this.firstVisible !== 0 || this.focus < 0) this._leftOpen = true;
      if (!this._leftOpen) first = Math.max(first, 0);
    }
    return Array.from({ length: last - first + 1 }, (_, i) => first + i);
  }

  /** Replaces cardNumbers with the current range and reports the difference. */
  _applyRange() {
    const next = this._range();
    const nextSet = new Set(next);
    const currentSet = new Set(this.cardNumbers);
    const changes = {
      added: next.filter((n) => !currentSet.has(n)),
      removed: this.cardNumbers.filter((n) => !nextSet.has(n)),
    };
    this.cardNumbers = next;
    return changes;
  }
}

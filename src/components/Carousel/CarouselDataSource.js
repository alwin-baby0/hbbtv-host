/**
 * Circular access to the carousel's items.
 *
 * The carousel works with card numbers that can be any integer (…, -1, 0, 1, 2, …), so it can
 * scroll forever. Only the data source knows how many items there are; it maps a card number to
 * an item by wrapping it around the array. Lookups take constant time and nothing is copied.
 *
 * Whether the carousel wraps at all (infinite) or stops at both ends is decided by the card
 * window; in that case it only asks for card numbers 0…length-1.
 */
export default class CarouselDataSource {
  constructor(items = []) {
    this.setItems(items);
  }

  /**
   * Replaces the items. Anything that isn't an array is treated as no items.
   * The array is copied, so appendItems never changes the caller's array.
   */
  setItems(items) {
    this._items = Array.isArray(items) ? [...items] : [];
  }

  /**
   * Adds items to the end. Existing indexes don't change. Anything that isn't an array is ignored.
   * @returns {number} how many items were added
   */
  appendItems(items) {
    if (!Array.isArray(items)) return 0;
    this._items.push(...items);
    return items.length;
  }

  get items() {
    return this._items;
  }

  get length() {
    return this._items.length;
  }

  get isEmpty() {
    return this._items.length === 0;
  }

  /** Item index for a card number, wrapping in both directions. -1 when there are no items. */
  indexOf(cardNumber) {
    const { length } = this;
    if (length === 0) return -1;
    return ((cardNumber % length) + length) % length;
  }

  /** Item for a card number (any integer), or undefined when there are no items. */
  at(cardNumber) {
    return this._items[this.indexOf(cardNumber)];
  }
}

// The EPG grid's reuse decisions, without Lightning: which row slot shows which row, and which card
// of a slot shows which programme. EpgGrid applies the answers to its elements.

/**
 * Gives the rows first…last a slot each. Slots keep their row while it stays in range (nothing to
 * redraw); slots whose row left take the rows that entered, in row order.
 * @param {(number|null)[]} slotRows the row each slot shows (null: none)
 * @returns {{ slotRows: (number|null)[], changed: number[] }} the new rows per slot, and the slots
 *   whose row changed (given a new row, or emptied)
 */
export const assignRows = (slotRows, first, last) => {
  const next = slotRows.slice();
  const changed = [];
  const shown = new Set();

  for (let slot = 0; slot < next.length; slot++) {
    const row = next[slot];
    if (row == null) continue;
    if (row < first || row > last) {
      next[slot] = null;
      changed.push(slot);
    } else {
      shown.add(row);
    }
  }

  const free = [];
  for (let slot = 0; slot < next.length; slot++) if (next[slot] == null) free.push(slot);

  for (let row = first; row <= last; row++) {
    if (shown.has(row)) continue;
    const slot = free.shift();
    if (slot === undefined) break; // more rows than slots: can't happen with GridWindow.slotCount
    next[slot] = row;
    if (!changed.includes(slot)) changed.push(slot);
  }

  return { slotRows: next, changed };
};

/**
 * The grid's programme cards, kept with their programme as long as possible. Lightning frees a text
 * texture as soon as an element's text changes, so giving a card to another programme costs a new
 * text render and upload, and costs it again when the user comes back. So a card whose programme
 * leaves the window is only hidden (its texts stay uploaded); showing that programme again shows the
 * same card, with nothing to redraw. Only when `capacity` cards exist is the card hidden longest given
 * to a new programme. Cards are never destroyed.
 */
export class CardPool {
  /**
   * @param {() => any} create makes a new card
   * @param {number} [capacity] cards made before hidden ones are given to new programmes
   */
  constructor(create, capacity = 200) {
    this.create = create;
    this.capacity = capacity;
    this.active = new Map(); // key -> card, shown now
    this.hidden = new Map(); // key -> card, hidden; oldest first (Map keeps insertion order)
    this.size = 0;
  }

  /**
   * Shows exactly `keys`.
   * @returns {{ shown: { key, card, fresh: boolean }[], released: any[] }} shown in key order;
   *   `fresh`: the card was given to this key now (its content must be set; a card shown again for
   *   its own key isn't fresh). `released`: cards to hide.
   */
  show(keys) {
    const wanted = new Set(keys);
    const released = new Set();
    for (const [key, card] of this.active) {
      if (wanted.has(key)) continue;
      this.active.delete(key);
      this.hidden.set(key, card);
      released.add(card);
    }

    const shown = [];
    // Keys shown already or hidden with their texts first, so their cards aren't given away below
    const missing = [];
    for (const key of keys) {
      let card = this.active.get(key);
      if (!card && this.hidden.has(key)) {
        card = this.hidden.get(key);
        this.hidden.delete(key);
        this.active.set(key, card);
        released.delete(card);
      }
      if (card) shown.push({ key, card, fresh: false });
      else missing.push(key);
    }

    for (const key of missing) {
      let card;
      if (this.size < this.capacity || !this.hidden.size) {
        card = this.create();
        this.size++;
      } else {
        const [oldKey, oldCard] = this.hidden.entries().next().value;
        this.hidden.delete(oldKey);
        released.delete(oldCard);
        card = oldCard;
      }
      this.active.set(key, card);
      shown.push({ key, card, fresh: true });
    }

    // In key order
    const order = new Map(keys.map((key, i) => [key, i]));
    shown.sort((a, b) => order.get(a.key) - order.get(b.key));
    return { shown, released: [...released] };
  }

  /** The card shown for a key, or undefined */
  get(key) {
    return this.active.get(key);
  }

  /** Every card made */
  get all() {
    return [...this.active.values(), ...this.hidden.values()];
  }
}

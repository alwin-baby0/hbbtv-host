import { Lightning } from '@lightningjs/sdk';

/**
 * Card that builds its content from a template, so the carousel can show an app's own card
 * components: `cardConfig(item, index)` returns e.g. `{ type: PosterCard, w: 270, props: {...} }`.
 *
 * When the carousel reuses this card for another item, a template of the same `type` is patched onto
 * the existing child (an app card's `props` setter replaces what it shows); a different `type` (e.g.
 * a "view more" card at the end of a rail) replaces the child.
 *
 * Focus is passed to the child, so it keeps its own focus effect and its own Enter handling.
 */
export default class RailCard extends Lightning.Component {
  cardConfig = null;
  itemIndex = -1;

  set item(item) {
    this._item = item;
    if (this.attached) this._render();
  }

  get item() {
    return this._item;
  }

  get _child() {
    return this.childList.first;
  }

  _init() {
    this._render();
  }

  _render() {
    // The carousel may attach the card before giving it an item
    if (!this.cardConfig || this._item === undefined) return;
    const { type, ...template } = this.cardConfig(this._item, this.itemIndex) || {};
    if (!type) {
      this.childList.clear();
      return;
    }

    const child = this._child;
    if (child && child.constructor === type) {
      child.patch(template);
    } else {
      this.childList.clear();
      this.childList.add(this.stage.c({ type, ...template }));
      // The new child must take over focus if this card is focused
      this._refocus();
    }
  }

  // Lightning calls this on the hovered card; the carousel focuses it
  _handleHover() {
    this.fireAncestors('$carouselCardHovered', this);
  }

  // App cards may report their own hover to their container (wedotv cards fire
  // $handleItemHover(index) for a HorizontalContainer). Stopped here: above the carousel it would
  // reach the page's column, which would read the card's index as a row. The hover itself already
  // reaches the carousel through _handleHover above.
  $handleItemHover() {}

  _getFocused() {
    return this._child || this;
  }
}

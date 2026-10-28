import { Lightning } from '@lightningjs/sdk';
import SimpleButton from '../../components/Buttons/SimpleButton/SimpleButton';

/**
 * Row of account action buttons with left/right navigation between them.
 *
 * props.items: [{ label, callback, x?, fontSize? }]; each item becomes a SimpleButton, and `x` is
 * its horizontal position in the row.
 */
export default class AccountButtons extends Lightning.Component {
  _index = 0;
  _props = {
    parentState: 'AccountButtons',
    items: [],
  };

  // No `collision` of its own: MyAccount's flex column stretches this row to full width, so as a
  // pointer target it would sit on top of its buttons. Lightning still searches its children,
  // because they have `collision: true`.
  static _template() {
    return {};
  }

  get _buttons() {
    return this.children;
  }

  set props(props) {
    this._props = { ...this._props, ...props };
    const { items, parentState } = this._props;

    this.children = items.map(({ label, callback, x = 0, fontSize = 40 }) => ({
      type: SimpleButton,
      collision: true,
      x,
      h: 65,
      props: { parentState, label, fontSize, callback },
    }));
    this._index = Math.min(this._index, Math.max(this._buttons.length - 1, 0));
  }

  _handleLeft() {
    if (window.Didomi && window.didomiVisible) {
      return true;
    }
    if (this._index === 0) return false;

    this._index--;
    return true;
  }

  _handleRight() {
    if (window.Didomi && window.didomiVisible) {
      return true;
    }
    if (this._index === this._buttons.length - 1) return false;

    this._index++;
    return true;
  }

  // A button was hovered with the pointer: focus it here, then let MyAccount switch to this section.
  $handleStateHover(index) {
    this._index = index;
    // Move Lightning's focus too, so the previously focused button gets _unfocus().
    this._refocus();
    this.fireAncestors(
      '$handleStateHover',
      this.parent.children.indexOf(this),
      this._props.parentState
    );
  }

  _getFocused() {
    return this._buttons[this._index];
  }
}

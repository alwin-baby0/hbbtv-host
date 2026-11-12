import { Colors, Lightning } from '@lightningjs/sdk';
import colors from '../../../../reskin/colors.json';

// Button height (without the focus border) the default sizes are based on
const DEFAULT_HEIGHT = 65;

/**
 * Text button: transparent until focused, then filled with a focus border.
 * props: { label, callback, fontSize?, height? }. `height` (default 65) scales the focus border and
 * the horizontal padding along with it.
 */
export default class SimpleButton extends Lightning.Component {
  _props = {
    label: '',
    callback: () => { },
    height: DEFAULT_HEIGHT,
  };

  static _template() {
    return {
      FocusBorder: {
        collision: true,
        flex: { direction: 'row', alignItems: 'center' },
        flexItem: {
          marginBottom: 30,
          marginTop: 30,
          marginLeft: 50,
          marginRight: 50,
        },
        w: (w) => w + 16,
        h: 80,
        shader: { type: Lightning.shaders.RoundedRectangle, radius: 12 },
        Column: {
          flex: { direction: 'row', alignItems: 'center', justifyContent: 'center' },
          h: 65,
          w: (w) => w,
          x: 8,
          rect: true,
          shader: { type: Lightning.shaders.RoundedRectangle, radius: 12 },
          Text: {
            text: {
              color: Colors(colors.white).get(),
              fontFace: 'Montserrat-Bold',
              textAlign: 'center',
              verticalAlign: 'center',
            },
          },
        },
      },
    };
  }

  // Sizes derived from `height`; the defaults give 65 / 80 / 100 as before
  get _sizes() {
    const { height } = this._props;
    const padding = Math.round((height * 100) / DEFAULT_HEIGHT);
    return { height, borderHeight: height + 15, padding, borderPadding: padding + 16 };
  }

  _active() {
    setTimeout(() => {
      this.stage.once('frameStart', () => {
        const { padding, borderPadding } = this._sizes;
        this._FocusBorder.patch({
          w: this._Text.finalW + borderPadding,
          Column: {
            w: this._Text.finalW + padding,
          },
        });
      });
    });
  }

  get _Text() {
    return this.tag('Text');
  }

  get _FocusBorder() {
    return this.tag('FocusBorder');
  }

  set props(props) {
    const { items, ...rest } = props;
    this._props = { ...this._props, ...rest };
    const { label, fontSize } = this._props;
    const { height, borderHeight } = this._sizes;

    this._FocusBorder.patch({
      h: borderHeight,
      Column: {
        h: height,
        color: Colors(colors.unfocusedLanguage).alpha(0).get(),
        Text: {
          text: {
            text: label,
            fontSize,
          },
        },
      },
    });
  }

  async _handleEnter() {
    if (window.Didomi && window.didomiVisible) {
      return true;
    }

    const { callback } = this._props;
    callback();
  }

  _focus() {
    setTimeout(
      () =>
        this._FocusBorder.patch({
          texture: Lightning.Tools.getRoundRect(
            this._Text.finalW + this._sizes.borderPadding,
            this._sizes.borderHeight,
            12,
            4,
            Colors(colors.focus).get(),
            false
          ),
          Column: {
            color: Colors(colors.focus).get(),
          },
        }),
      200
    );
  }

  _unfocus() {
    setTimeout(() =>
      this._FocusBorder.patch({
        texture: Lightning.Tools.getRoundRect(
          this._Text.finalW + this._sizes.borderPadding,
          this._sizes.borderHeight,
          12,
          4,
          Colors(colors.background).alpha(0).get(),
          false
        ),
        Column: {
          color: Colors(colors.unfocusedLanguage).alpha(0).get(),
        },
      })
    );
  }

  _handleHover() {
    this._focus();
    this.fireAncestors(
      '$handleStateHover',
      this.parent.children.indexOf(this),
      this._props.parentState
    );
  }

  _handleClick() {
    const { callback } = this._props;
    callback();
  }
}

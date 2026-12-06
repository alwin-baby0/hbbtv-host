import { Colors, Lightning, Router } from '@lightningjs/sdk';
import { Key } from './components/Key';
import { Row } from '@lightningjs/ui-components';
import colors from '../../../../reskin/colors.json';
import { t } from '../../../utils';
import { TRANSLATIONS } from '../../../constants/globalConstants';
import { ANIMATIONS_ENABLED, animate } from '../../../utils/appUtils';

export default class Dialog extends Lightning.Component {
  static _template() {
    return {
      zIndex: 200,
      w: 1920,
      h: 1080,
      collision: true,
      rect: true,
      color: Colors(colors.background).get(),
      Background: {
        x: 610,
        y: 300,
        w: 700,
        h: 480,
        rtt: true,
        shader: { type: Lightning.shaders.RoundedRectangle, radius: 22 },
        Logo: {
          y: 50,
        },
        FastBlur: {
          w: 700,
          h: 480,
          zIndex: 9,
          type: Lightning.components.FastBlurComponent,
          amount: 3,
          content: {
            MirrorContent: { color: Colors('white').darker(0.4).get() },
          },
        },
      },
      Wrapper: {
        y: 260,
        h: 480,
        Labels: {
          w: 660,
          x: 1920 / 2,
          y: 220,
          mountX: 0.5,
          mountY: 1,
          flex: { direction: 'column' },
          Header: {
            mountX: 0.5,
            x: (w) => w / 2,
          },
          Message: {
            mountX: 0.5,
            x: (w) => w / 2,
            y: 25,
            color: Colors('#FAFAFA').alpha(1).get(),
            text: {
              text: this.bindProp('message'),
              wordWrap: true,
              fontSize: 38,
              textAlign: 'center',
            },
          },
        },
        Buttons: {
          collision: true,
          zIndex: 300,
          type: Row,
          y: 300,
          neverScroll: true,
          style: { itemSpacing: 50 },
          autoResize: true,
          signals: { onItemsRepositioned: true },
        },
      },
    };
  }

  _init() {
    this.transition('alpha').on('finish', () => {
      if (this.alpha === 0) {
        this.visible = false;
      }
    });
    this._Buttons.onAfterUpdate = this._handleButtonsOnAfterUpdate
  }

  get _Buttons() {
    return this.tag('Buttons');
  }

  _handleKey() {
    return true;
  }

  _handleEnter() {
    const index = this._Buttons.selectedIndex;
    const current = this._actions[index];
    if (!!(current && current.action && current.action.call && current.action.apply)) {
      current.action.call();
    }
  }

  set actions(val) {
    this._actions = val;
  }

  set message(val) {
    this._message = val;
  }

  $handleEnter() {
    this._handleEnter();
  }

  $setIndex(index) {
    this._Buttons.selectedIndex = index;
  }

  _handleHover() {
    return false;
  }

  $BtnClicked() {
    this._handleEnter();
  }

  _handleButtonsOnAfterUpdate = () => {
    const nnnn = this._Buttons.tag('Items')
    if (this._Buttons.x !== 1920 / 2 - nnnn.w / 2) {
      this._Buttons.x = 1920 / 2 - nnnn.w / 2
    }
  }

  open({ header = '', message = '', actions = [] }) {
    Router.focusWidget('Dialog');
    if (actions.length === 0) {
      actions.push({
        label: t(TRANSLATIONS.YES_EXIT),
        action: () => {
          this.close();
        },
      });
    }
    this._actions = actions;
    this.patch({
      header,
      message: message,
      Wrapper: {
        Buttons: {
          items: actions.map((action, index) => {
            return {
              type: Key,
              index: index,
              collision: true,
              data: { label: action.label },
              index,
              collision: true,
              zIndex: 200,
            };
          }),
        },
      },
    });
    this.visible = true;
    animate(this, 'alpha', 1);
    this._setState('Buttons');
  }

  close() {
    this._fadeOut();
    Router.focusPage();
  }

  // Fades the dialog out; it is hidden when the fade ends (the transition's finish handler in _init),
  // or right away when animations are off
  _fadeOut() {
    animate(this, 'alpha', 0);
    if (!ANIMATIONS_ENABLED) this.visible = false;
  }

  focus() {
    this._Buttons.selectedIndex = 1000;
    setTimeout(() => {
      this._Buttons.selectedIndex = 0;
      this._setState('Buttons');
    }, 10);
  }

  $handleBack() {
    this._fadeOut();
    Router.focusPage();
  }

  _handleBack() {
    this.$handleBack();
  }

  static _states() {
    return [
      class Buttons extends this {
        _getFocused() {
          return this._Buttons;
        }
      },
    ];
  }

  close() {
    this._fadeOut();
    Router.focusPage();
  }

  _getFocused() {
    return this._Buttons;
  }

  $setFocus(index) {
    this._Buttons.selectedIndex = index;
  }
}

// App-wide switches.
import { Lightning } from '@lightningjs/sdk';
import { Base } from '@lightningjs/ui-components';

import { getDeviceType } from './device';

// Animations: scrolling and sliding (page scroller, carousel rails, old horizontal and vertical
// containers, Live TV grid), focus effects (card scale and border, keyboard keys) and fades (images,
// dialog, hero background, player controls). Where they are off, these jump straight to their end
// state, which saves drawing on slow TVs. The endless loading spinners are not affected. New
// animations should use animate() so this switch covers them.

// Platforms with animations (APP_PLATFORM values from the platform's .env file; 'web' is the default
// without one). Left out on purpose: 'hbbTv' and 'ocilion'. A new platform gets no animations until
// it's added here.
const PLATFORMS_WITH_ANIMATIONS = [
  'web',
  'lg',
  'tizen',
  'hisense',
  'titan',
  'foxxum',
  'metrological',
  'netrange',
  'sunrise',
  'xperi',
];

/** true on the platforms in PLATFORMS_WITH_ANIMATIONS */
export const ANIMATIONS_ENABLED = PLATFORMS_WITH_ANIMATIONS.includes(getDeviceType());

/**
 * Sets an element's property, sliding to it when animations are on (Lightning's setSmooth) and
 * jumping straight to it when they are off. A null element is ignored.
 * @param {object} element a Lightning element
 * @param {string} property e.g. 'x', 'alpha', 'scale'
 * @param {number} value the end value
 * @param {object} [settings] setSmooth settings (duration, timingFunction), used only when animating
 */
export const animate = (element, property, value, settings) => {
  if (!element) return;
  if (ANIMATIONS_ENABLED) {
    element.setSmooth(property, value, settings);
  } else {
    element[property] = value;
  }
};

// Lightning UI-components (Row, Column, Input, ScrollWrapper: the Search keyboard, the dialog's buttons,
// the player's controls column, Help) slide on their own whenever their shouldSmooth is on, which it
// is by default. With animations off it always reads false, so they jump like the rest of the app.
if (!ANIMATIONS_ENABLED) {
  Object.defineProperty(Base.prototype, 'shouldSmooth', {
    configurable: true,
    get() {
      return false;
    },
    set(value) {
      this._shouldSmooth = value;
    },
  });
}

// Everything else that animates goes through Lightning's setSmooth: setSmooth itself, `element.smooth =`,
// patch({ smooth }) and template transitions (UI-components' ScrollWrapper and its slider on the Help
// page, for example). With animations off, setSmooth jumps to the end at once: the transition is reset
// to its target and drawn now, so its targetValue (which some components read back) stays right and
// its 'finish' event still fires on the next frame.
if (!ANIMATIONS_ENABLED) {
  Lightning.Element.prototype.setSmooth = function setSmoothWithoutAnimation(property, value, settings) {
    if (settings) this._setTransition(property, settings);
    const transition = this._getTransition(property);
    transition.reset(value, 1);
    transition._updateDrawValue();
    return transition;
  };
}

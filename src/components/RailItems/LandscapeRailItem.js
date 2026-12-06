import { Colors, Utils, Lightning } from '@lightningjs/sdk';
import { CARD_SIZES, IMG_PATH } from '../../constants/globalConstants';
import colors from '../../../reskin/colors.json';
import FocusableItem from '../FocusableItem/FocusableItem';
import Image from '../Image/Image';
import { animate } from '../../utils/appUtils';

export default class LandscapeRailItem extends FocusableItem {
  _props = {
    imageSrc: '',
    placeholderSrc: Utils.asset(IMG_PATH.LANDSCAPE_RAIL_PH_EMPTY),
    radius: 6,
    strokeWidth: 4,
    x: -2,
    y: -2,
    strokeColor: Colors(colors.focus).get(),
    callback: () => null,
  };
  static _template() {
    return {
      ...super._template(),
      color: Colors(colors.landscapeBackground).get(),
      rect: true,
      shader: {
        type: Lightning.shaders.RoundedRectangle,
        radius: 6,
      },
      w: CARD_SIZES.LANDSCAPE.width,
      h: CARD_SIZES.LANDSCAPE.container_height,
      Wrapper: {
        flex: { direction: 'column' },
        Border: {
          flex: { alignItems: 'center' },
          LandscapeImage: {
            type: Image,
          },
        },
        Title: {
          h: 60,
          flexItem: {
            marginTop: 15,
            marginLeft: 20,
            marginRight: 20,
          },
          text: {
            fontFace: 'Montserrat-Bold',
            fontSize: 24,
            lineHeight: 25,
            maxLines: 2,
            maxLinesSuffix: '...',
            wordWrapWidth: 400,
          },
        },
        Description: {
          w: 415,
          flexItem: {
            marginLeft: 20,
            marginRight: 20,
          },
          text: {
            fontFace: 'Montserrat-Regular',
            fontSize: 18,
            lineHeight: 25,
            wordWrapWidth: 385,
            maxLines: 4,
            maxLinesSuffix: '...',
            textColor: Colors('#cccccf').get(),
          },
        },
        Summary: {
          h: 30,
          w: 400,
          flexItem: {
            marginLeft: 20,
            marginRight: 20,
          },
          text: {
            fontFace: 'Montserrat-Regular',
            fontSize: 18,
            wordWrapWidth: 385,
            maxLines: 1,
            textColor: Colors('#868687').get(),
          },
        },
      },
    };
  }

  get _Wrapper() {
    return this.tag('Wrapper');
  }

  set props(props) {
    this._props = { ...this._props, ...props };
    const { imageSrc, radius, itemTitle, placeholderSrc, itemSummary, durationString, year } =
      this._props;

    const durYear = [durationString, year].join(`${durationString && year ? ' | ' : ''}`);

    this.setProps({
      width: CARD_SIZES.LANDSCAPE.width,
      height: CARD_SIZES.LANDSCAPE.container_height,
    });

    this._Wrapper.patch({
      Border: {
        LandscapeImage: {
          props: {
            width: CARD_SIZES.LANDSCAPE.image_width,
            height: CARD_SIZES.LANDSCAPE.image_height,
            imageSrc: imageSrc,
            placeholderSrc: placeholderSrc,
            radius: radius,
          },
        },
      },
      Title: {
        text: {
          text: itemTitle,
        },
      },
      Description: {
        text: {
          text: '',
        },
      },
      Summary: {
        text: {
          text: durYear,
        },
      },
    });
  }

  _focus() {
    super._focus();

    const { radius, strokeWidth, strokeColor, width, height, itemSummary } = this._props;
    this._FocusBorder.patch({
      texture: Lightning.Tools.getRoundRect(width, CARD_SIZES.LANDSCAPE.height, radius, strokeWidth + 1, strokeColor, false),
    });


    this._Wrapper.patch({
      Description: {
        text: {
          text: itemSummary || '',
        },
      },
    });
    animate(this, 'h', CARD_SIZES.LANDSCAPE.container_height)
  }

  _unfocus() {
    super._unfocus();
    this._Wrapper.patch({
      Description: {
        text: {
          text: '',
        },
      },
    });
    animate(this, 'h', CARD_SIZES.LANDSCAPE.container_height)
  }

  _handleEnter() {
    if (window.Didomi && window.didomiVisible) {
      return true;
    }
    this._play();
  }

  _handleClick() {
    this._play();
  }

  // Shows the app's request loader while the episode loads (the callback returns its request).
  // Presses while it's loading are ignored, so the episode isn't requested twice.
  _play() {
    if (this._isLoading) return;
    this._isLoading = true;
    this.fireAncestors('$setRequestLoaderVisibility', true);
    Promise.resolve(this._props.callback()).finally(() => {
      this._isLoading = false;
      this.fireAncestors('$setRequestLoaderVisibility', false);
    });
  }

  _handleHover() {
    const { index } = this._props;
    this.fireAncestors('$handleItemHover', index);
    super._focus();
  }
}

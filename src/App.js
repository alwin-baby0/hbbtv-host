import { Colors, Router, Utils, VideoPlayer, Lightning } from '@lightningjs/sdk';
import routes from './routes';
import Navbar from './components/widgets/Navbar/Navbar';
import LoadingScreenComponent from './components/LoadingScreenComponent/LoadinScreenComponent';
import Dialog from './components/widgets/Dialog/Dialog';
import { getDeviceType } from './utils/device';
import { DetailService, DidomiService, InactivityService, UserService } from './Services';
import { KEY_DELAYS_MS, ROUTES, TRANSLATIONS } from './constants/globalConstants';
import colors from '../reskin/colors.json';
import { Lifecycle, Metrics } from '@firebolt-js/sdk';
import { logout, t } from './utils';
import { unload } from './components/Player/HLS';
import FetchingService from './Services/FetchingService';

let wasOffline = false; // Variable to track previous internet status

export default class App extends Router.App {
  enteredApp = 0;
  settingsDidomi = false;
  _lastWheelAt = -Infinity; // when the last mouse wheel step was let through

  static _template() {
    return {
      ...super._template(),
      Pages: {
        collision: true,
        w: 1920,
        h: 1080,
      },
      Loading: {
        type: LoadingScreenComponent,
        rect: true,
        w: 1920,
        h: 1080,
        zIndex: 102,
        color: Colors('#1b1b23').get(),
        props: {
          xPos: 960,
          yPos: 540,
        },
      },
      RequestLoader: {
        type: LoadingScreenComponent,
        visible: false,
        rect: true,
        w: 1920,
        h: 1080,
        zIndex: 103,
        color: Colors('#000000').alpha(0.6).get(),
        props: {
          xPos: 960,
          yPos: 540,
        },
      },
      Background: {
        w: 1920,
        h: 1080,
        zIndex: -900,
        rect: true,
        color: Colors(colors.pageBackground).get(),
      },
      Widgets: {
        Menu: {
          zIndex: 3,
          type: Navbar,
        },
        Dialog: {
          visible: false,
          type: Dialog,
          zIndex: 101,
        },
      },
    };
  }

  get _Menu() {
    return this.tag('Widgets.Menu');
  }

  get _Background() {
    return this.tag('Background');
  }

  get _Dialog() {
    return this.tag('Dialog');
  }

  get _RequestLoader() {
    return this.tag('RequestLoader');
  }

  $setNavbarVisibility(isVisible) {
    this._Menu.setVisibility = isVisible;
  }

  _handleRedButton() {
    if (window.isRedButtonEnabled && !window.isRedButtonEnabled()) return true
    this.$appClose()
  }

  closeHbbTvApp() {
    try {
      if (window.disableRedButton) window.disableRedButton()
      if (window.showHbbtvLoader) window.showHbbtvLoader()
      const video = document.getElementById('lightning-video-player');
      if (video) {
        video.pause()
        unload(video)
        video.remove()
      }
      InactivityService.stop();
      this.application.closeApp();
      if (window.removeCanvasAndLightningScripts) window.removeCanvasAndLightningScripts()
      if (window.hideAppAndShowBroadcast) window.hideAppAndShowBroadcast()
    } catch (error) {
      console.log('### error', error);
    }
  }

  _setup() {
    this._limitWheel();
    Router.startRouter(
      {
        ...routes,
        afterEachRoute: () => {
          // after each route update nav bar
          this._Menu.Items._updateFocus();
          InactivityService.notifyRouteChanged();
        },
      },
      this
    );

    // The app went inactive (Firebolt): close the player if it is on screen. One listener for the
    // session; the Player added one per playback and never removed it, which kept every Player alive
    // and called back on all of them.
    Lifecycle.listen('inactive', () => {
      if (Router.getActiveHash() === ROUTES.PLAYER) Router.getActivePage()?._handleBack();
    }).catch(() => {});

    window.addEventListener('online', () => this.handleOnline());
    window.addEventListener('offline', () => this.handleOffline());

    this.checkNetworkStatusOnline(navigator.onLine);
    InactivityService.start();
  }

  async _init() {
    const analyticsAllowed = DidomiService.hasConsentForPurpose('analytics');

    if (analyticsAllowed) {
      this.startAnalytics();
    }

    DidomiService.onConsentChanged(() => {
      this.handleConsentUpdate();
    });
  }

  _captureKey(e) {
    if (Router.isNavigating()) {
      return true;
    }

    if (window.didomiVisible) {
      return true
    }

    InactivityService.reset();
    return false;
  }

  // The mouse wheel, everywhere: steps sooner than KEY_DELAYS_MS.WHEEL after the last one let through
  // are stopped before Lightning sees them (a window listener in the capture phase runs before
  // Lightning's own wheel listener). Lightning's _captureScroll can't be used for this: any element
  // that has it takes every wheel event, whatever it returns.
  _limitWheel() {
    this._wheelLimiter = (event) => {
      const now = Date.now();
      if (now - this._lastWheelAt < KEY_DELAYS_MS.WHEEL) {
        event.stopImmediatePropagation();
        return;
      }
      this._lastWheelAt = now;
    };
    window.addEventListener('wheel', this._wheelLimiter, { capture: true });
  }

  _captureEnter() {
    if (this.settingsDidomi) {
      return false;
    }

    if (this.enteredApp === 1) {
      window.didomiVisible = false;
      this.enteredApp = 0;
      return false;
    }

    if (window.didomiVisible && this.enteredApp === 0) {
      this.enteredApp = 1;
      return true;
    }

    return false;
  }

  $didomiVisible(didomiVisibility) {
    // didomiVisible = didomiVisibility;
  }

  $settingsDidomi(value) {
    this.settingsDidomi = value;
  }

  startAnalytics() {
    console.log('Analytics started');
  }

  async handleConsentUpdate() {
    FetchingService.refreshCtx()
    if (DidomiService.hasConsentForPurpose('analytics')) {
      this.startAnalytics();
    } else {
      console.log('Analytics disabled');
    }
  }

  async getMovie(id) {
    const movie = await DetailService.getMovie(id);
    if (movie) {
      Router.navigate(ROUTES.PLAYER, {
        videoUrl: movie.url,
        duration: movie.duration,
        videoId: id,
        ssai: movie.ssai,
      });
    }
  }

  $punchHole() {
    this.patch({
      Background: undefined,
    });
  }

  $unpunchHole() {
    this.patch({
      Background: {
        w: 1920,
        h: 1080,
        zIndex: -900,
        rect: true,
        color: Colors(colors.pageBackground).get(),
        shader: undefined,
      },
    });
  }

  $punchHoleTV(x, y, w, h, radius) {
    if (!x && x !== 0) {
      y = 152;
      x = 1071;
      w = 734;
      h = 409;
      radius = 20;
    }
    if (this._Background) {
      this._Background.shader = {
        type: Lightning.shaders.Hole,
        x: x,
        y: y,
        w: w,
        h: h,
        radius: radius,
      };
    } else {
      this.patch({
        Background: {
          w: 1920,
          h: 1080,
          zIndex: -900,
          rect: true,
          color: Colors(colors.pageBackground).get(),
          shader: {
            type: Lightning.shaders.Hole,
            x: x,
            y: y,
            w: w,
            h: h,
            radius: radius,
          },
        },
      });
    }
  }

  static getFonts() {
    return [
      // 300
      {
        family: 'Montserrat-Light',
        url: Utils.asset('fonts/Montserrat/Montserrat-Light.ttf'),
        descriptors: {},
      },
      // 400
      {
        family: 'Montserrat-Regular',
        url: Utils.asset('fonts/Montserrat/Montserrat-Regular.ttf'),
        descriptors: {},
      },
      // 500
      {
        family: 'Montserrat-Medium',
        url: Utils.asset('fonts/Montserrat/Montserrat-Medium.ttf'),
        descriptors: {},
      },
      // 600
      {
        family: 'Montserrat-SemiBold',
        url: Utils.asset('fonts/Montserrat/Montserrat-SemiBold.ttf'),
        descriptors: {},
      },
      // 700
      {
        family: 'Montserrat-Bold',
        url: Utils.asset('fonts/Montserrat/Montserrat-Bold.ttf'),
        descriptors: {},
      },
      // 800
      {
        family: 'Montserrat-ExtraBold',
        url: Utils.asset('fonts/Montserrat/Montserrat-ExtraBold.ttf'),
        descriptors: {},
      },
    ];
  }

  handleOnline() {
    if (wasOffline) {
      VideoPlayer.play();
      const networkDialog = this._Dialog;
      networkDialog.close();
      wasOffline = false;
    }
  }

  handleOffline() {
    VideoPlayer.pause();
    const networkDialog = this._Dialog;
    networkDialog.open({
      message: 'Problem with Network?',
      actions: [
        {
          label: 'Retry',
          action: () => {
            if (navigator.onLine) {
              networkDialog.close();
              wasOffline = true;
              this.handleOnline();
            }
          },
        },
        {
          label: 'Exit App',
          action: () => {
            this.application.closeApp();
          },
        },
      ],
    });
    wasOffline = true;
    const deviceType = getDeviceType();
    deviceType === 'metrological' &&
      Metrics.error(Metrics.ErrorType.NETWORK, 'Offline', 'Bad network connection', true);
  }

  checkNetworkStatusOnline(isOnline) {
    if (isOnline) {
      this.handleOnline();
    } else {
      this.handleOffline();
    }
  }

  $exitApp() {
    this.application.closeApp();
  }

  $deleteAccount(onConfirm) {
    const dialog = this._Dialog;
    dialog.open({
      message: t(TRANSLATIONS.DELETE_ACCOUNT_QUESTION),
      actions: [
        {
          label: t(TRANSLATIONS.CANCEL),
          action: () => {
            dialog.close();
          },
        },
        {
          label: t(TRANSLATIONS.DELETE_ACCOUNT),
          action: () => {
            onConfirm && onConfirm();
          },
        },
      ],
    });
  }

  /**
   * Full delete-account flow: confirm dialog, delete request (with the request loader), result
   * dialog, and logout after closing it when the deletion succeeded.
   */
  $requestAccountDeletion() {
    this.$deleteAccount(async () => {
      this.$setRequestLoaderVisibility(true);
      const response = await UserService.deleteAccount();
      this.$setRequestLoaderVisibility(false);
      this.$deleteAccountStatus(
        response?.data,
        response?.data?.success === true ? logout : undefined
      );
    });
  }

  $setRequestLoaderVisibility(isVisible) {
    this._RequestLoader.visible = isVisible;
  }

  /**
   * @param {{ success: boolean; message?: string } | undefined} data delete-account API response body
   * @param {() => void} [onClose] runs after the Close button is pressed
   */
  $deleteAccountStatus(data, onClose) {
    const dialog = this._Dialog;
    const success = data?.success === true;
    const close = () => {
      dialog.close();
      onClose && onClose();
    };
    dialog.open({
      message:
        data?.message ||
        t(success ? TRANSLATIONS.DELETE_ACCOUNT_SUCCESS : TRANSLATIONS.DELETE_ACCOUNT_FAILED),
      actions: [
        {
          label: t(TRANSLATIONS.CLOSE),
          action: close,
        },
      ],
    });
  }

  $appClose() {
    const dialog = this._Dialog;
    dialog.open({
      message: t(TRANSLATIONS.EXIT),
      actions: [
        {
          label: t(TRANSLATIONS.NO_RESUME),
          action: () => {
            dialog.close();
          },
        },
        {
          label: t(TRANSLATIONS.YES_EXIT),
          action: async () => {
            const device = getDeviceType();
            // Router navigation for "Yes, exit now"
            switch (device) {
              case 'metrological':
                await Lifecycle.close('userExit');
                Lifecycle.listen('unloading', async () => {
                  await Lifecycle.finished();
                });
                this.application.closeApp();
                break;
              case 'tizen':
                window.tizen.application.getCurrentApplication().exit();
                break;
              case 'hbbTv':
                this.closeHbbTvApp()
                break;
              default:
                window.close();
                break;
            }
          },
        },
      ],
    });
  }
}

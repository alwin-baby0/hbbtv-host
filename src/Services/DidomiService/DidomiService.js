// How long startup and pages wait for the Didomi SDK before going on without it
const DIDOMI_TIMEOUT_MS = 3000;

class DidomiService {
  constructor() {
    this.isReady = false;
    this.listeners = [];
    this.initPromise = null;
    this.arrivedLate = false;
  }

  /**
   * Waits until the Didomi SDK is ready, for at most DIDOMI_TIMEOUT_MS. Sets up the SDK only once:
   * every call returns the same promise.
   *
   * After a timeout `isReady` stays false. If the SDK arrives later it is still set up, and the
   * consent listeners are told once, so they can pick up the real consent.
   *
   * @returns {Promise<boolean>} Whether Didomi was ready in time.
   */
  init() {
    if (this.initPromise) return this.initPromise;

    this.initPromise = new Promise((resolve) => {
      let timedOut = false;
      const timeout = setTimeout(() => {
        timedOut = true;
        console.warn(`Didomi not ready after ${DIDOMI_TIMEOUT_MS} ms, continuing without it`);
        resolve(false);
      }, DIDOMI_TIMEOUT_MS);

      const onReady = () => {
        if (this.isReady) return;
        this.isReady = true;

        window.Didomi.on('consent.changed', () => {
          this.notifyListeners();
        });

        if (timedOut) {
          this.arrivedLate = true;
          this.notifyListeners();
          return;
        }
        clearTimeout(timeout);
        resolve(true);
      };

      if (window.Didomi && window.Didomi.on) {
        onReady();
      } else {
        // Didomi calls these once it has loaded, or straight away if it already has
        window.didomiOnReady = window.didomiOnReady || [];
        window.didomiOnReady.push(onReady);
      }
    });

    return this.initPromise;
  }

  hasConsentForPurpose(purposeId) {
    if (!this.isReady) return false;
    return window.Didomi.getUserConsentStatusForPurpose(purposeId);
  }

  showPreferences() {
    if (this.isReady) {
      window.Didomi.preferences.show();
    }
  }

  /**
   * Calls `callback` on every consent change. If Didomi arrived after the timeout, also calls it
   * once now: whatever was built before (e.g. the API ctx) used the consent stored last time.
   */
  onConsentChanged(callback) {
    this.listeners.push(callback);
    if (this.arrivedLate) callback();
  }

  notifyListeners() {
    this.listeners.forEach((cb) => cb());
  }
}

const didomiService = new DidomiService();

export { didomiService as DidomiService };

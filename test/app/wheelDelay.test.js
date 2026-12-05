import App from 'src/App.js';
import { KEY_DELAYS_MS } from 'src/constants/globalConstants';

// App's mouse wheel delay (KEY_DELAYS_MS.WHEEL): a wheel step within that time of the last one let through
// is stopped before Lightning sees it. Run on a stand-in for App.
describe('App wheel delay', () => {
  let now;
  beforeEach(() => {
    now = 100000;
    jest.spyOn(Date, 'now').mockImplementation(() => now);
  });
  afterEach(() => jest.restoreAllMocks());

  it('stops wheel steps within KEY_DELAYS_MS.WHEEL of the last one let through', () => {
    const app = Object.create(App.prototype);
    Object.defineProperty(app, '_lastWheelAt', { value: -Infinity, writable: true });
    const added = jest.spyOn(window, 'addEventListener');
    app._limitWheel();
    const [, limiter, options] = added.mock.calls.find(([type]) => type === 'wheel');
    expect(options).toEqual({ capture: true });
    const step = () => {
      const event = { stopImmediatePropagation: jest.fn() };
      limiter(event);
      return event.stopImmediatePropagation.mock.calls.length > 0;
    };
    expect(step()).toBe(false);
    now += KEY_DELAYS_MS.WHEEL - 1;
    expect(step()).toBe(true);
    now += 1;
    expect(step()).toBe(false);
    window.removeEventListener('wheel', limiter, { capture: true });
  });
});

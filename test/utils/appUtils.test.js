// The animation switch: on only for the platforms in PLATFORMS_WITH_ANIMATIONS (not HbbTV or Ocilion).
// It is worked out when the module loads, so each case loads a fresh copy for its platform.
const load = (platform) => {
  const saved = process.env.APP_PLATFORM;
  if (platform === undefined) delete process.env.APP_PLATFORM;
  else process.env.APP_PLATFORM = platform;
  let mod;
  jest.isolateModules(() => {
    mod = require('src/utils/appUtils.js');
  });
  if (saved === undefined) delete process.env.APP_PLATFORM;
  else process.env.APP_PLATFORM = saved;
  return mod;
};

describe('ANIMATIONS_ENABLED', () => {
  it('is off on HbbTV and Ocilion', () => {
    expect(load('hbbTv').ANIMATIONS_ENABLED).toBe(false);
    expect(load('ocilion').ANIMATIONS_ENABLED).toBe(false);
  });

  it('is on for the listed platforms (APP_PLATFORM values; LG is "lg") and on web, the default', () => {
    ['lg', 'tizen', 'hisense', 'titan', 'foxxum', 'metrological', 'netrange', 'sunrise', 'xperi', 'web'].forEach((p) =>
      expect(load(p).ANIMATIONS_ENABLED).toBe(true)
    );
    expect(load(undefined).ANIMATIONS_ENABLED).toBe(true);
  });

  it('is off for a platform that is not listed', () => {
    expect(load('somethingNew').ANIMATIONS_ENABLED).toBe(false);
  });
});

describe('animate', () => {
  it('slides with setSmooth where animations are on', () => {
    const { animate } = load('lg');
    const element = { setSmooth: jest.fn() };
    animate(element, 'x', 100, { duration: 0.2 });
    expect(element.setSmooth).toHaveBeenCalledWith('x', 100, { duration: 0.2 });
  });

  it('jumps straight to the value where animations are off', () => {
    const { animate } = load('hbbTv');
    const element = { setSmooth: jest.fn(), x: 0 };
    animate(element, 'x', 100);
    expect(element.x).toBe(100);
    expect(element.setSmooth).not.toHaveBeenCalled();
  });

  it('ignores a missing element', () => {
    const { animate } = load('lg');
    expect(() => animate(null, 'x', 1)).not.toThrow();
  });
});

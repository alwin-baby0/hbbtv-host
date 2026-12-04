// checkCMP (src/utils/index.js): the consent notice is checked once per launch. The real module is
// loaded fresh per test (the setup file mocks src/utils/index for everything else).
jest.unmock('src/utils/index');

const show = jest.fn();
let mockReady = true;

jest.mock('src/Services', () => ({
  AuthorizationService: { clearPollingInterval: jest.fn() },
  DidomiService: {
    init: jest.fn(async () => {}),
    get isReady() {
      return mockReady;
    },
  },
}));

// A fresh launch: the module (and its once-per-launch flag) loaded again
const launch = () => {
  let utils;
  jest.isolateModules(() => {
    utils = jest.requireActual('src/utils/index');
  });
  return utils;
};

const declined = { purposes: { analytics: { enabled: false } } };
const accepted = { purposes: { analytics: { enabled: true } } };

beforeEach(() => {
  show.mockClear();
  mockReady = true;
  localStorage.clear();
  window.Didomi = {
    getConfig: () => ({ notice: { daysBeforeShowingAgain: 30 } }),
    getCurrentUserStatus: async () => declined,
    notice: { show },
  };
});

it('declined: the notice shows once per launch, not on every page opened after', async () => {
  const { checkCMP } = launch();
  await checkCMP(); // Home
  await checkCMP(); // Movies
  await checkCMP(); // Series
  expect(show).toHaveBeenCalledTimes(1);

  const next = launch(); // the next launch shows it again
  await next.checkCMP();
  expect(show).toHaveBeenCalledTimes(2);
});

it('accepted: no notice', async () => {
  window.Didomi.getCurrentUserStatus = async () => accepted;
  const { checkCMP } = launch();
  await checkCMP();
  expect(show).not.toHaveBeenCalled();
});

it('the first page of a deep-linked launch shows it, even with Home already in the history', async () => {
  const { checkCMP } = launch();
  await checkCMP(); // the movie page (the splash put Home in the history)
  await checkCMP(); // Back to Home
  expect(show).toHaveBeenCalledTimes(1);
});

it('a launch right after a language switch counts as checked, even once pages removed the flag', async () => {
  localStorage.setItem('languageSwitched', 'true');
  const { checkCMP } = launch();
  localStorage.removeItem('languageSwitched'); // a page's _init at startup
  await checkCMP();
  await checkCMP();
  expect(show).not.toHaveBeenCalled();
});

it('Didomi not ready yet: the next page checks again', async () => {
  mockReady = false;
  const { checkCMP } = launch();
  await checkCMP();
  expect(show).not.toHaveBeenCalled();
  mockReady = true;
  await checkCMP();
  expect(show).toHaveBeenCalledTimes(1);
});

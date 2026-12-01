import en from 'src/static/translations/en.json';
import { LOCAL_STORAGE_KEYS } from 'src/constants/globalConstants';

const setTranslations = (translation) =>
  localStorage.setItem(LOCAL_STORAGE_KEYS.SETTINGS, JSON.stringify({ translation }));

// test-setup.js mocks src/utils/index for every test; this one tests the real t()
const { t } = jest.requireActual('src/utils/index');

describe('t', () => {
  afterEach(() => localStorage.clear());

  it("uses the settings' translation for a key", () => {
    setTranslations({ back: 'Zurück' });
    expect(t('back')).toBe('Zurück');
  });

  it('falls back to the bundled English text when the settings have none for a key', () => {
    setTranslations({});
    expect(t('back')).toBe(en.back);
    expect(t('back')).toBe('Back');
  });
});

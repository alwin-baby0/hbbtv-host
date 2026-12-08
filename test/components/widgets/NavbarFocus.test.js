import { Router } from '@lightningjs/sdk';
import SidebarItems from 'src/components/widgets/Navbar/NavbarItems/index.js';
import { LOCAL_STORAGE_KEYS } from 'src/constants/globalConstants';

// Focus coming to the menu lands on the page's own item. Run on a stand-in with the menu's own
// methods and a recorded row.
const menu = () => {
  const column = { Items: { children: [{}, {}, {}, {}, {}] }, focusOn: jest.fn() };
  const m = Object.create(SidebarItems.prototype);
  Object.defineProperty(m, '_Column', { value: column });
  Object.defineProperty(m, '_refocus', { value: jest.fn() });
  return m;
};

describe('menu focus', () => {
  beforeEach(() => {
    localStorage.setItem(
      LOCAL_STORAGE_KEYS.SETTINGS,
      JSON.stringify({ navigation: { showSports: false } })
    );
  });
  afterEach(() => jest.restoreAllMocks());

  it('focuses the item of the page on screen each time it gets focus', () => {
    const m = menu();
    jest.spyOn(Router, 'getActiveHash').mockReturnValue('vod/series');
    m._focus();
    expect(m._Column.focusOn).toHaveBeenLastCalledWith(2);
    jest.spyOn(Router, 'getActiveHash').mockReturnValue('live/99');
    m._focus();
    expect(m._Column.focusOn).toHaveBeenLastCalledWith(3);
    expect(m._refocus).toHaveBeenCalledTimes(2);
  });

  it('keeps the hovered item when the mouse brings focus', () => {
    const m = menu();
    jest.spyOn(Router, 'getActiveHash').mockReturnValue('home');
    m.$menuHovering(true);
    m._focus();
    m.$menuHovering(false);
    expect(m._Column.focusOn).not.toHaveBeenCalled();
  });
});

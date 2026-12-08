import Player from 'src/pages/Player/Player.js';

// Right in the controls: to the seek bar for a video, nowhere for live (it has no seek bar). Run
// on a stand-in with the Controls state's own handler.
const Controls = Player._states().find((State) => State.name === 'Controls');
const controls = ({ isLive, wasHidden = false }) => {
  const c = Object.create(Controls.prototype);
  Object.assign(c, { _props: { isLive }, _wasHidden: wasHidden, _setState: jest.fn() });
  return c;
};

describe('Player controls: Right', () => {
  it('live: never the seek bar, from the pause button or with the controls hidden', () => {
    const shown = controls({ isLive: true });
    expect(shown._handleRight()).toBe(true);
    expect(shown._setState).not.toHaveBeenCalled();

    const hidden = controls({ isLive: true, wasHidden: true });
    expect(hidden._handleRight()).toBe(true);
    expect(hidden._setState).not.toHaveBeenCalled();
    expect(hidden._wasHidden).toBe(false);
  });

  it('a video: the seek bar', () => {
    const shown = controls({ isLive: false });
    shown._handleRight();
    expect(shown._setState).toHaveBeenCalledWith('SeekBar');

    const hidden = controls({ isLive: false, wasHidden: true });
    hidden._handleRight();
    expect(hidden._setState).toHaveBeenCalledWith('SeekBar');
  });
});

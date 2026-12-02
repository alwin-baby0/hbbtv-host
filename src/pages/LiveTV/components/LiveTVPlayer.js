import { Lightning } from '@lightningjs/sdk';
import { VideoPlayer } from '@lightningjs/sdk';
import { loader, unloader, getPlayer } from '../../../components/Player/HLS';

export default class LiveTVPlayer extends Lightning.Component {
  static _template() {
    return {
      shader: { type: Lightning.shaders.RoundedRectangle, radius: 20 },
    };
  }

  _enable() {
    VideoPlayer.position(150, 1067);
    VideoPlayer.size(743, 415);
    VideoPlayer.consumer(this);
    VideoPlayer.loader(loader);
    VideoPlayer.unloader(unloader);
    VideoPlayer.loop(false);
  }

  _firstActive() {
    VideoPlayer.consumer(this);
  }

  async _active() {
    this.fireAncestors('$punchHoleTV');
    VideoPlayer.pause();
  }

  _updateChannel(src) {
    VideoPlayer.clear();
    VideoPlayer.close();

    this.fireAncestors('$punchHoleTV');
    VideoPlayer.consumer(this);
    VideoPlayer.open(src);
  }

  // True if this stream is already loaded and playing. With hls.js the <video> src is a blob: URL,
  // so the loaded source is read from the hls instance (null once the player is cleared/destroyed).
  // hls.js stores the url absolutised/normalised, so compare both forms; a miss just reloads.
  _isPlayingTheSameChannel(src) {
    if (!src || !VideoPlayer.playing) return false;
    const hls = getPlayer();
    const currentSrc = hls ? hls.url : VideoPlayer.src;
    if (!currentSrc) return false;
    if (currentSrc === src) return true;
    try {
      return currentSrc === new URL(src, window.location.href).href;
    } catch (e) {
      return false;
    }
  }
}

// The time ruler and the scroll indicator, without Lightning.

const HALF_HOUR = 30 * 60 * 1000;

/** Label times (every 30 minutes on the local clock) from `from` to `to`, both included when on a step */
export const labelTimes = (from, to, step = HALF_HOUR) => {
  const first = new Date(from);
  first.setSeconds(0, 0);
  const minutes = first.getMinutes();
  const stepMinutes = step / 60000;
  first.setMinutes(Math.ceil(minutes / stepMinutes) * stepMinutes);
  const times = [];
  for (let time = first.getTime(); time <= to; time += step) times.push(time);
  return times;
};

/** A label's text as today's ruler writes it: the hour without a leading zero ("9:30", "18:00") */
export const labelText = (time) => {
  const date = new Date(time);
  const minutes = date.getMinutes();
  return `${date.getHours()}:${minutes < 10 ? '0' : ''}${minutes}`;
};

/**
 * The scroll indicator's thumb x, as today's page computes it: how far the view's left edge is
 * through the loaded time range, over the track width, kept inside the track.
 * @param {number} viewX the view's left edge (grid x)
 * @param {number} startX the loaded range's start (grid x)
 * @param {number} endX the loaded range's end (grid x)
 */
export const thumbX = (viewX, startX, endX, trackW = 1615, thumbW = 180) => {
  if (!(endX > startX)) return 0;
  const fraction = (viewX - startX) / (endX - startX);
  return Math.min(Math.max(fraction * trackW, 0), trackW - thumbW);
};

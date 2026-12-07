// What text a programme card shows, without Lightning. Each text is a canvas render and a texture
// upload, the costliest thing per card on a TV, so cards carry as little text as they can:
// - the live card: its title and time, as today
// - any other card: only its title, in the middle of the card
// - a card with less room than minTextWidth (about 4 letters): no text
// On focus a card that isn't live moves its title up (moving an element doesn't redraw its text) and
// the grid's one focus time element shows its time, so no card keeps a time text of its own.

// 25 px inset on cards wider than 150 px, none on narrower ones (today's card)
export const PADDING = 25;
export const WIDE = 150;

// Title positions: today's (above the time) and the card's middle (95 px card, 20 px title ~30 px high)
export const TITLE_TOP_Y = 20;
export const TITLE_MIDDLE_Y = 33;

/**
 * @param {{ w: number, live: boolean, focused: boolean, minTextWidth: number }} card
 * @returns {{ title: boolean, titleY: number, time: boolean, padding: number, room: number }}
 *   title: the card shows its title (at titleY); time: the card shows its own time (live cards only);
 *   room: from the text's start to the card's right edge
 */
export const cardText = ({ w, live, focused, minTextWidth }) => {
  const padding = w > WIDE ? PADDING : 0;
  const room = w - padding;
  if (room < minTextWidth)
    return { title: false, titleY: TITLE_MIDDLE_Y, time: false, padding, room };
  return {
    title: true,
    titleY: live || focused ? TITLE_TOP_Y : TITLE_MIDDLE_Y,
    time: live,
    padding,
    room,
  };
};

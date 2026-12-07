import { cardText, PADDING, TITLE_MIDDLE_Y, TITLE_TOP_Y } from 'src/components/EpgGrid/cardText.js';

// Which texts a programme card shows: the live card its title and time, any other card only its
// title in the middle (up on focus, the time then comes from the grid's focus time), small cards none
const card = (w, { live = false, focused = false } = {}) =>
  cardText({ w, live, focused, minTextWidth: 50 });

describe('cardText', () => {
  it('the live card: title on top and its own time', () => {
    expect(card(400, { live: true })).toMatchObject({
      title: true,
      titleY: TITLE_TOP_Y,
      time: true,
    });
  });

  it('any other card: only the title, in the middle', () => {
    expect(card(400)).toMatchObject({ title: true, titleY: TITLE_MIDDLE_Y, time: false });
  });

  it('a focused card that is not live: the title moves up, still no time of its own', () => {
    expect(card(400, { focused: true })).toMatchObject({
      title: true,
      titleY: TITLE_TOP_Y,
      time: false,
    });
  });

  it('a card with less room than minTextWidth: no text, live or not', () => {
    expect(card(49)).toMatchObject({ title: false, time: false });
    expect(card(49, { live: true })).toMatchObject({ title: false, time: false });
    expect(card(50).title).toBe(true);
  });

  it('room counts from the text start: 25 px inset on cards wider than 150 px', () => {
    expect(card(400)).toMatchObject({ padding: PADDING, room: 400 - PADDING });
    expect(card(150)).toMatchObject({ padding: 0, room: 150 });
  });
});

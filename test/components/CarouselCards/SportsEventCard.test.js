// The card itself needs Lightning; only its badge text helper is tested here
jest.mock('@lightningjs/sdk', () => ({ Lightning: { Component: class {} } }));
jest.mock('src/components/Carousel/index.js', () => ({ FocusCard: class {} }));
import { eventDateTime } from 'src/components/CarouselCards/SportsEventCard.js';

describe('eventDateTime', () => {
  it('joins date and time like wedotv', () => {
    expect(eventDateTime({ date: '2008-01-20', time: '22:00' })).toBe('2008-01-20: 22:00');
  });

  it('is just the date without a time, or with a midnight placeholder time', () => {
    expect(eventDateTime({ date: '2008-01-20' })).toBe('2008-01-20');
    expect(eventDateTime({ date: '2008-01-20', time: '00:00:00' })).toBe('2008-01-20');
  });

  it('is empty without a date', () => {
    expect(eventDateTime({})).toBe('');
  });
});

import { constructCategoryRail, useCategoryCards } from 'src/pages/utils/carouselRails';
import { Category } from 'src/Models/Category';
import { CARD_TYPES, RAIL_TYPES } from 'src/constants/globalConstants';

// The VOD pages' categories as a carousel row of CategoryCards
const categories = (n) => ({
  railType: RAIL_TYPES.CATEGORY,
  cardType: CARD_TYPES.CATEGORY,
  items: Array.from(
    { length: n },
    (_, i) => new Category({ value: `g${i}`, localised: `Genre ${i}`, type: 'movies' })
  ),
});

describe('category cards row', () => {
  it('only for a category rail with items', () => {
    expect(useCategoryCards(categories(3))).toBe(true);
    expect(useCategoryCards(categories(0))).toBe(false);
    expect(useCategoryCards({ ...categories(3), railType: RAIL_TYPES.MOVIE })).toBe(false);
    expect(useCategoryCards(undefined)).toBe(false);
  });

  it('cards 320 wide, 140 high, no title, 45 px above the cards, a 245 px row', () => {
    const { props } = constructCategoryRail(categories(5), 0);
    expect(props).toMatchObject({
      cardWidth: 320,
      cardHeight: 140,
      gap: 30,
      railTitle: '',
      railHeight: 245,
      contentTop: 45,
    });
    const card = props.cardConfig(props.items[0], 0);
    expect(card).toMatchObject({ w: 320, h: 140, item: props.items[0] });
  });

  it('Enter opens the category, as its button did', () => {
    const rail = categories(2);
    const open = jest.spyOn(rail.items[1], 'navigateToLink').mockImplementation(() => {});
    const { props } = constructCategoryRail(rail, 0);
    props.meta.select(rail.items[1], 1);
    expect(open).toHaveBeenCalled();
  });
});

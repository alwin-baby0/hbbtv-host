import { constructRails } from '../../utils';
import { CONTENT_TYPE, ROUTES } from '../../../constants/globalConstants';
import { VodService } from '../../../Services';

export default async function (page, { vodType, cmpShown }) {
  VodService.vodType = vodType;

  await VodService.initialFetch();

  const stripes = VodService.vodStripes.map((stripe) => (stripe.value ? stripe.value : stripe));
  const vodStripes = constructRails(stripes, ROUTES.VOD);

  page.props = {
    items: Array.isArray(vodStripes)
      ? vodStripes.reduce((acc, rail) => {
          if (Array.isArray(rail)) {
            acc.push(...rail);
          } else {
            acc.push(rail);
          }
          return acc;
        }, [])
      : vodStripes,
    content: {
      contentType: CONTENT_TYPE.CATEGORIES,
      items: constructRails(VodService.contentStripes),
    },
    // The parsed category rail, for the category cards (CATEGORY_CARDS_ENABLED)
    categoryRail: VodService.contentStripes,
    vodType,
    fetchMoreStripes: (index) => VodService.fetchMoreStripes(index),
    hasMoreStripes: () => VodService.hasMoreStripes,
    sliderData: VodService.heroSectionItems,
    fetchMoreHeroStripes: () => VodService.fetchMoreItemsForHeroSection(),
    cmpShown,
  };
}

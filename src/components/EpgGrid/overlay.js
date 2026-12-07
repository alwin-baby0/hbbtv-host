// Where the focus overlay goes, without Lightning. The focused card normally just changes colour;
// the overlay (focus colour + its own title, time and live icon) is shown only when the card can't
// show its text: narrower than its text needs, starting left of the view, or with less of it in view
// than its text needs (a card running off the right edge, as Up / Down can land on).
//
// One rule covers today's two behaviours (the focused card that grows to fit its text, and the text
// that slides right into view): the overlay starts at the visible part of the card, is as wide as the
// text needs (at least the visible part), and is shifted left to stay inside the view, but never past
// its left edge. All in layer coordinates (the same x as the cards).

/** True if the focused card can't show its text by itself */
export const needsOverlay = ({ cardX, cardW, needW, viewLeft, viewWidth }) =>
  cardW < needW || cardX < viewLeft || viewLeft + viewWidth - cardX < needW;

/** The overlay's x and width */
export const overlayBox = ({ cardX, cardW, needW, viewLeft, viewWidth }) => {
  const viewRight = viewLeft + viewWidth;
  let x = Math.max(cardX, viewLeft);
  const visibleRight = Math.min(cardX + cardW, viewRight);
  const w = Math.min(Math.max(visibleRight - x, needW), viewWidth);
  if (x + w > viewRight) x = Math.max(viewLeft, viewRight - w);
  return { x, w };
};

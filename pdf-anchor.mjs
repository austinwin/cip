// Use the exact PDF.js PageViewport used for display, including page + user rotation.
// rect is the borderless page overlay's boundingClientRect in CSS pixels.
// Apply rotation in PDF.js. Do not rotate/skew the DOM surface with CSS.
function validate(rect, viewport) {
  if (![rect.left,rect.top,rect.width,rect.height,viewport.width,viewport.height].every(Number.isFinite)
      || Math.min(rect.width,rect.height,viewport.width,viewport.height) <= 0)
    throw new RangeError('Page has no usable display rectangle');
}
export function capturePoint({clientX,clientY}, rect, viewport) {
  validate(rect,viewport);
  const u=(clientX-rect.left)/rect.width, v=(clientY-rect.top)/rect.height;
  if (!(u>=-1e-12 && u<=1+1e-12 && v>=-1e-12 && v<=1+1e-12)) throw new RangeError('Click outside page');
  const limit=n=>Math.max(0,Math.min(1,n));
  return viewport.convertToPdfPoint(limit(u)*viewport.width,limit(v)*viewport.height);
}
// Coordinates in CSS pixels relative to the overlay origin (not window or canvas bitmap).
export function displayPoint([x,y],rect,viewport) {
  validate(rect,viewport);
  if (![x,y].every(Number.isFinite)) throw new RangeError('Invalid PDF point');
  const [u,v]=viewport.convertToViewportPoint(x,y);
  return [u*rect.width/viewport.width,v*rect.height/viewport.height];
}
// Capture all four corners. Redraw each corner independently after rotation.
export function captureBox(start,end,rect,viewport) {
  const {clientX:x,clientY:y}=start, {clientX:x2,clientY:y2}=end;
  if (x===x2 || y===y2) throw new RangeError('Empty box');
  return [[x,y],[x2,y],[x2,y2],[x,y2]].map(([clientX,clientY])=>
      capturePoint({clientX,clientY},rect,viewport));
}

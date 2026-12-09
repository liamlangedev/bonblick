import { locatePaper, prepareRegion } from "./paper.js";
import { parseReceipt } from "./receipt.js";

export const visitComplete = (values) =>
  Boolean(values.restaurant && values.date && values.time);

export async function readVisit(image, worker) {
  const paper = locatePaper(image);
  const headerHeight = Math.min(paper.h, paper.w * 1.1);
  const header = prepareRegion(image, { ...paper, h: headerHeight });
  await worker.setParameters({ tessedit_pageseg_mode: "6" });
  const read = async (region) =>
    parseReceipt((await worker.recognize(region)).data.text);
  const values = await read(header);
  const supplement = (other) => {
    for (const field of Object.keys(values))
      if (!values[field]) values[field] = other[field];
  };
  if (!visitComplete(values) && headerHeight < paper.h * 0.78) {
    // Long German receipts often repeat the local date and time on the card slip.
    const footer = prepareRegion(image, {
      ...paper,
      y: paper.y + paper.h * 0.78,
      h: paper.h * 0.22,
    });
    supplement(await read(footer));
  }
  if (!visitComplete(values)) {
    await worker.setParameters({ tessedit_pageseg_mode: "11" });
    supplement(
      await read(
        headerHeight === paper.h ? header : prepareRegion(image, paper),
      ),
    );
  }
  // Recover from an ambiguous light object or disconnected areas on folded paper.
  if (
    !visitComplete(values) &&
    (paper.w < image.naturalWidth || paper.h < image.naturalHeight)
  ) {
    const full = prepareRegion(image, {
      x: 0,
      y: 0,
      w: image.naturalWidth,
      h: image.naturalHeight,
    });
    supplement(await read(full));
  }
  return values;
}

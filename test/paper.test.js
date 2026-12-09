import test from "node:test";
import assert from "node:assert/strict";
import { paperBounds } from "../site/paper.js";

function frame(colorAt) {
  const width = 100,
    height = 140;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++)
      data.set(colorAt(x, y), (y * width + x) * 4);
  }
  return { data, width, height };
}
const wood = [185, 141, 102, 255],
  paper = [165, 168, 170, 255];
test("findet helles Papier vor farbigem Hintergrund", () => {
  assert.deepEqual(
    paperBounds(frame((x) => (x >= 33 && x < 67 ? paper : wood))),
    { x: 0.3, y: 0, w: 0.4, h: 1 },
  );
});
test("beschneidet das Bild nicht bei konkurrierenden Papierflächen oder vollem Bild", () => {
  assert.equal(paperBounds(frame(() => paper)), null);
  assert.equal(
    paperBounds(frame((x) => (x < 25 || x >= 75 ? paper : wood))),
    null,
  );
});

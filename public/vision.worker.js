// Vision worker (spec 001 §7.1): OpenCV.js off the main thread. Requests { id, op, ... }, replies { id, result | error }.
importScripts("opencv/opencv.js", "vision-core.js");

// cv is an Emscripten thenable that resolves to itself: drop `then` or awaiting it never ends
const ready = new Promise((resolve) =>
  self.cv.then((cv) => {
    delete cv.then;
    resolve(self.createVision(cv));
  }),
);

let photo = null; // RGBA Mat of the photo being scanned

const toImageData = (mat) => new ImageData(new Uint8ClampedArray(mat.data), mat.cols, mat.rows);

function release() {
  photo?.delete();
  photo = null;
}

// The card straightened and retouched, as ImageData
function card(vision, corners, width, height) {
  const straight = vision.warp(photo, corners, width, height);
  const enhanced = vision.enhance(straight);
  straight.delete();
  const out = toImageData(enhanced);
  enhanced.delete();
  return out;
}

const ops = {
  // The photo, already scaled down to 3000 px by the page; replies with the best single card
  load: async (vision, { image }) => {
    release();
    photo = cv.matFromImageData(image);
    return vision.detect(image);
  },
  detectAll: async (vision) => vision.detectAll(toImageData(photo)),
  card: async (vision, { corners, width, height }) => card(vision, corners, width, height),
  cards: async (vision, { list, width, height }) => list.map((corners) => card(vision, corners, width, height)),
  release: async () => release(),
};

self.onmessage = async ({ data: { id, op, ...args } }) => {
  try {
    const result = await ops[op](await ready, args);
    const transfer = [result]
      .flat()
      .filter((r) => r instanceof ImageData)
      .map((r) => r.data.buffer);
    self.postMessage({ id, result }, transfer);
  } catch (error) {
    self.postMessage({ id, error: String(error?.message ?? error) });
  }
};

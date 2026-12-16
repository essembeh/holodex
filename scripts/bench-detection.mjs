// Detection bench on real photos (spec 001 §7.5): node scripts/bench-detection.mjs captures/*.jpg
// Runs the app's vision-core as the worker does and draws the cards found in captures/results/.
// The photos stay out of git (copyright); ffmpeg (shell.nix) decodes them with their EXIF orientation.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, extname } from "node:path";

const MAX_PHOTO = 3000; // as scanner.js
const out = "captures/results";
const require = createRequire(import.meta.url);
globalThis.self = globalThis;
const cv = await new Promise((resolve) =>
  require("@techstark/opencv-js").then((m) => {
    delete m.then;
    resolve(m);
  }),
);
eval(readFileSync(new URL("../public/vision-core.js", import.meta.url), "utf8"));
const vision = self.createVision(cv);
mkdirSync(out, { recursive: true });

function decode(file) {
  const fit = `scale='if(gt(iw,ih),${MAX_PHOTO},-2)':'if(gt(iw,ih),-2,${MAX_PHOTO})',format=rgba`;
  const pam = execFileSync("ffmpeg", ["-v", "error", "-i", file, "-vf", fit, "-f", "image2pipe", "-c:v", "pam", "-"], {
    maxBuffer: 1 << 30,
  });
  const end = pam.indexOf("ENDHDR\n") + 7;
  const header = pam.subarray(0, end).toString();
  const width = Number(/WIDTH (\d+)/.exec(header)[1]);
  const height = Number(/HEIGHT (\d+)/.exec(header)[1]);
  return { data: new Uint8ClampedArray(pam.buffer, pam.byteOffset + end, width * height * 4), width, height };
}

// Images only: the glob also matches captures/results/
for (const file of process.argv.slice(2).filter((f) => /\.(jpe?g|png|heic|webp)$/i.test(f))) {
  const image = decode(file);
  const start = performance.now();
  const cards = vision.detectAll(image);
  const middle = vision.detect(image);
  const ms = Math.round(performance.now() - start);
  console.log(`${basename(file)}: ${cards.length} cards, middle card ${middle.found ? "found" : "missed"}, ${ms} ms`);

  const mat = cv.matFromImageData(image);
  const quad = (corners, colour, width) =>
    corners.forEach((a, k) => {
      const b = corners[(k + 1) % 4];
      cv.line(mat, new cv.Point(a.x, a.y), new cv.Point(b.x, b.y), colour, width);
    });
  cards.forEach((corners, i) => {
    quad(corners, [0, 220, 0, 255], 12);
    cv.putText(mat, String(i + 1), new cv.Point(corners[0].x + 20, corners[0].y + 90), 0, 3, [255, 0, 0, 255], 8);
  });
  if (middle.found) quad(middle.corners, [0, 120, 255, 255], 5);
  const result = `${out}/${basename(file, extname(file))}.jpg`;
  execFileSync(
    "ffmpeg",
    [
      "-v",
      "error",
      "-y",
      "-f",
      "rawvideo",
      "-pix_fmt",
      "rgba",
      "-s",
      `${image.width}x${image.height}`,
      "-i",
      "-",
    ].concat(["-vf", "scale=1000:-2", result]),
    { input: Buffer.from(mat.data) },
  );
  mat.delete();
}

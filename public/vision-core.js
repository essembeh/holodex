// Card and page detection, perspective correction and auto-retouch on OpenCV.js (spec 001 §7).
// Classic script shared by the worker and the Node test bench: defines self.createVision(cv).
self.createVision = (cv) => {
  const CARD_RATIO = 63 / 88;
  const DETECT_SIZE = 1000;
  const MIN_AREA = 0.15;
  const MIN_AREA_FAR = 0.03; // second choice, for a card photographed from afar
  const MIN_AREA_ALL = 0.01; // shapes looked at: a binder page holds cards of ~5 % each
  const EDGE_MARGIN = 0.01; // a corner closer to the edge of the photo: a card cut by the frame

  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  // [tl, tr, br, bl] from 4 points in any order
  function orderCorners(points) {
    const bySum = [...points].sort((a, b) => a.x + a.y - (b.x + b.y));
    const [tl, m1, m2, br] = bySum;
    const tr = m1.x - m1.y > m2.x - m2.y ? m1 : m2;
    const bl = tr === m1 ? m2 : m1;
    return [tl, tr, br, bl];
  }

  function quadSize([tl, tr, br, bl]) {
    return { w: (dist(tl, tr) + dist(bl, br)) / 2, h: (dist(tl, bl) + dist(tr, br)) / 2 };
  }

  function findQuads(binary, minArea) {
    const contours = new cv.MatVector();
    const hierarchy = new cv.Mat();
    cv.findContours(binary, contours, hierarchy, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE);
    const quads = [];
    for (let i = 0; i < contours.size(); i++) {
      const contour = contours.get(i);
      if (cv.contourArea(contour) >= minArea) {
        // The hull smooths the rounded corners and notches before the polygon fit
        const hull = new cv.Mat();
        const approx = new cv.Mat();
        cv.convexHull(contour, hull, false, true);
        cv.approxPolyDP(hull, approx, 0.02 * cv.arcLength(hull, true), true);
        if (approx.rows === 4) {
          const d = approx.data32S;
          const points = [0, 1, 2, 3].map((k) => ({ x: d[2 * k], y: d[2 * k + 1] }));
          quads.push({ corners: orderCorners(points), area: cv.contourArea(approx) });
        } else {
          // Glare, sleeve or worn corners: a hull that fills its rotated rectangle is taken as that rectangle
          const rect = cv.minAreaRect(hull);
          const area = rect.size.width * rect.size.height;
          if (area > 0 && cv.contourArea(hull) / area > 0.92)
            quads.push({ corners: orderCorners(cv.RotatedRect.points(rect)), area });
        }
        hull.delete();
        approx.delete();
      }
      contour.delete();
    }
    contours.delete();
    hierarchy.delete();
    return quads;
  }

  // A card seen in perspective: corners close to right angles and opposite sides close to parallel
  // (a quad merged with a reflection or a shadow is not, spec 001 §7.2)
  const COS_65 = Math.cos((65 * Math.PI) / 180);
  const COS_10 = Math.cos((10 * Math.PI) / 180);
  function squarish(corners) {
    const side = (i) => ({ x: corners[(i + 1) % 4].x - corners[i].x, y: corners[(i + 1) % 4].y - corners[i].y });
    const cos = (u, v) => (u.x * v.x + u.y * v.y) / (Math.hypot(u.x, u.y) * Math.hypot(v.x, v.y));
    const square = [0, 1, 2, 3].every((i) => Math.abs(cos(side(i), side((i + 1) % 4))) < COS_65);
    return square && Math.abs(cos(side(0), side(2))) > COS_10 && Math.abs(cos(side(1), side(3))) > COS_10;
  }

  // Loose enough for a photo taken at an angle; an art box inside a card is removed as a duplicate
  function cardLike({ corners }) {
    const { w, h } = quadSize(corners);
    return squarish(corners) && Math.abs(Math.min(w, h) / Math.max(w, h) - CARD_RATIO) < 0.1;
  }

  function score({ corners, area }) {
    if (!squarish(corners)) return 0;
    const { w, h } = quadSize(corners);
    const ratio = Math.min(w, h) / Math.max(w, h);
    return area * Math.max(0, 1 - Math.abs(ratio - CARD_RATIO) / 0.25);
  }

  function defaultCorners(width, height) {
    let h = height * 0.8;
    let w = h * CARD_RATIO;
    if (w > width * 0.8) [w, h] = [width * 0.8, (width * 0.8) / CARD_RATIO];
    const x = (width - w) / 2;
    const y = (height - h) / 2;
    return [
      { x, y },
      { x: x + w, y },
      { x: x + w, y: y + h },
      { x, y: y + h },
    ];
  }

  // Quadrilaterals of the photo, from several edge passes, in photo coordinates
  function candidates(imageData, minAreaShare) {
    const src = cv.matFromImageData(imageData);
    const scale = Math.min(1, DETECT_SIZE / Math.max(src.cols, src.rows));
    const small = new cv.Mat();
    cv.resize(src, small, new cv.Size(Math.round(src.cols * scale), Math.round(src.rows * scale)), 0, 0, cv.INTER_AREA);
    src.delete();
    const gray = new cv.Mat();
    cv.cvtColor(small, gray, cv.COLOR_RGBA2GRAY);
    cv.GaussianBlur(gray, gray, new cv.Size(5, 5), 0);
    const minArea = minAreaShare * gray.cols * gray.rows;
    const kernel = cv.Mat.ones(3, 3, cv.CV_8U);
    const binary = new cv.Mat();
    const quads = [];
    for (const [low, high] of [
      [50, 150],
      [20, 60],
    ]) {
      cv.Canny(gray, binary, low, high);
      cv.dilate(binary, binary, kernel);
      quads.push(...findQuads(binary, minArea));
    }
    // Saturation: a coloured card border on a white wall or under glass, reflections fade out
    const rgb = new cv.Mat();
    cv.cvtColor(small, rgb, cv.COLOR_RGBA2RGB);
    small.delete();
    const hsv = new cv.Mat();
    cv.cvtColor(rgb, hsv, cv.COLOR_RGB2HSV);
    rgb.delete();
    const channels = new cv.MatVector();
    cv.split(hsv, channels);
    hsv.delete();
    const saturation = channels.get(1);
    channels.delete();
    cv.GaussianBlur(saturation, saturation, new cv.Size(5, 5), 0);
    cv.Canny(saturation, binary, 30, 90);
    cv.dilate(binary, binary, kernel);
    quads.push(...findQuads(binary, minArea));
    saturation.delete();
    // Background of the same tone as the card border: Canny misses it, a local threshold may not
    cv.adaptiveThreshold(gray, binary, 255, cv.ADAPTIVE_THRESH_GAUSSIAN_C, cv.THRESH_BINARY_INV, 31, 5);
    cv.morphologyEx(binary, binary, cv.MORPH_CLOSE, kernel);
    quads.push(...findQuads(binary, minArea));
    kernel.delete();
    binary.delete();
    gray.delete();
    const k = 1 / scale;
    return quads.map(({ corners, area }) => ({
      corners: corners.map(({ x, y }) => ({ x: x * k, y: y * k })),
      area: area * k * k,
    }));
  }

  // Largest quadrilateral with a card-like ratio (spec 001 §7.2)
  // A page, a sheet or the photo itself holding cards is not a card. Count distinct inner shapes only: the
  // art box of a card, found by several passes, is one shape
  function withoutContainers(quads, all = quads) {
    const inner = all.filter(cardLike);
    return quads.filter((quad) => {
      const b = box(quad);
      const distinct = [];
      for (const o of inner)
        if (o.area < quad.area * 0.6 && inside(centre(o), b) && distinct.every((d) => overlap(d, o) < 0.5))
          distinct.push(o);
      return distinct.length < 2;
    });
  }

  // A card cut by the edge of the photo is not a card to file: every corner inside, with a margin (spec 001 §7.2)
  function whole(imageData) {
    const margin = EDGE_MARGIN * Math.min(imageData.width, imageData.height);
    const { width, height } = imageData;
    return ({ corners }) =>
      corners.every(({ x, y }) => x > margin && y > margin && x < width - margin && y < height - margin);
  }

  function detect(imageData) {
    // The card under the centre of the photo, else the nearest to it (spec 001 §7.2)
    const middle = { x: imageData.width / 2, y: imageData.height / 2 };
    const all = candidates(imageData, MIN_AREA_ALL).filter(whole(imageData));
    // The whole photo, the binder page or a frame can have a card's shape: not a card
    const shaped = withoutContainers(
      all.filter((quad) => score(quad) > 0),
      all,
    );
    const share = (quad) => quad.area / (imageData.width * imageData.height);
    const pick = (minShare) => {
      const cards = shaped.filter((quad) => share(quad) >= minShare);
      const under = cards.filter((quad) => inside(middle, box(quad)));
      if (under.length) return under.reduce((a, b) => (score(b) > score(a) ? b : a));
      const away = (quad) => dist(centre(quad), middle);
      return cards.reduce((a, b) => (a && away(a) <= away(b) ? a : b), null);
    };
    const best = pick(MIN_AREA) ?? pick(MIN_AREA_FAR);
    if (!best) return { found: false, corners: defaultCorners(imageData.width, imageData.height) };
    return { found: true, corners: best.corners };
  }

  function box({ corners }) {
    const xs = corners.map((c) => c.x);
    const ys = corners.map((c) => c.y);
    return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
  }
  const centre = (quad) => {
    const b = box(quad);
    return { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 };
  };
  const inside = (p, b) => p.x > b.x0 && p.x < b.x1 && p.y > b.y0 && p.y < b.y1;
  function overlap(a, b) {
    const p = box(a);
    const q = box(b);
    const w = Math.min(p.x1, q.x1) - Math.max(p.x0, q.x0);
    const h = Math.min(p.y1, q.y1) - Math.max(p.y0, q.y0);
    if (w <= 0 || h <= 0) return 0;
    const area = (r) => (r.x1 - r.x0) * (r.y1 - r.y0);
    return (w * h) / Math.min(area(p), area(q));
  }

  // Every card of the photo, aligned or not, in reading order (spec 001 §7.5)
  function detectAll(imageData) {
    const fits = candidates(imageData, MIN_AREA_ALL).filter(whole(imageData)).filter(cardLike);
    const notContainer = withoutContainers(fits);
    // Duplicates (passes, inner border of a card): keep the largest
    const kept = [];
    for (const quad of notContainer.sort((a, b) => b.area - a.area))
      if (kept.every((k) => overlap(k, quad) < 0.5)) kept.push(quad);
    if (!kept.length) return [];
    const areas = kept.map((q) => q.area).sort((a, b) => a - b);
    // Lower median: two cards merged into one shape must not become the reference
    const median = areas[Math.floor((areas.length - 1) / 2)];
    const cards = kept.filter((q) => q.area > median * 0.6 && q.area < median * 1.6);
    // Reading order: rows of centres closer than half a card height, then left to right
    const height = Math.sqrt(median / CARD_RATIO);
    const rows = [];
    for (const quad of cards.sort((a, b) => centre(a).y - centre(b).y)) {
      const row = rows.find((r) => Math.abs(centre(r[0]).y - centre(quad).y) < height / 2);
      if (row) row.push(quad);
      else rows.push([quad]);
    }
    return rows.flatMap((row) => row.sort((a, b) => centre(a).x - centre(b).x)).map((q) => q.corners);
  }

  // Every card wholly on the photo; none found by shape and ratio, the more tolerant single-card search
  // (a close-up in perspective). frame: where to place the corners by hand when nothing is found
  function detectCards(imageData) {
    let cards = detectAll(imageData);
    if (!cards.length) {
      const one = detect(imageData);
      if (one.found) cards = [one.corners];
    }
    return { cards, frame: defaultCorners(imageData.width, imageData.height) };
  }

  // Straightens the quadrilateral to a portrait rectangle of width × height (RGBA Mat)
  function warp(src, corners, width, height) {
    let [tl, tr, br, bl] = corners;
    const { w, h } = quadSize(corners);
    // A landscape quadrilateral is a card lying on its side: turn it upright, the user fixes 180°
    if (w > h) [tl, tr, br, bl] = [bl, tl, tr, br];
    const from = cv.matFromArray(4, 1, cv.CV_32FC2, [tl.x, tl.y, tr.x, tr.y, br.x, br.y, bl.x, bl.y]);
    const to = cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, width, 0, width, height, 0, height]);
    const matrix = cv.getPerspectiveTransform(from, to);
    const out = new cv.Mat();
    cv.warpPerspective(src, out, matrix, new cv.Size(width, height), cv.INTER_CUBIC, cv.BORDER_REPLICATE);
    from.delete();
    to.delete();
    matrix.delete();
    return out;
  }

  // Bounded grey-world white balance, CLAHE on the lightness, light unsharp mask (spec 001 §7.4)
  function enhance(rgba) {
    const rgb = new cv.Mat();
    cv.cvtColor(rgba, rgb, cv.COLOR_RGBA2RGB);
    const [r, g, b] = cv.mean(rgb);
    const grey = (r + g + b) / 3;
    const channels = new cv.MatVector();
    cv.split(rgb, channels);
    [r, g, b].forEach((mean, i) => {
      const gain = Math.min(1.1, Math.max(0.9, grey / Math.max(mean, 1)));
      const channel = channels.get(i);
      channel.convertTo(channel, -1, gain, 0);
      channels.set(i, channel);
      channel.delete();
    });
    cv.merge(channels, rgb);
    channels.delete();

    const lab = new cv.Mat();
    cv.cvtColor(rgb, lab, cv.COLOR_RGB2Lab);
    const labChannels = new cv.MatVector();
    cv.split(lab, labChannels);
    const lightness = labChannels.get(0);
    const clahe = new cv.CLAHE(1.5, new cv.Size(8, 8));
    clahe.apply(lightness, lightness);
    clahe.delete();
    labChannels.set(0, lightness);
    lightness.delete();
    cv.merge(labChannels, lab);
    labChannels.delete();
    cv.cvtColor(lab, rgb, cv.COLOR_Lab2RGB);
    lab.delete();

    const blurred = new cv.Mat();
    cv.GaussianBlur(rgb, blurred, new cv.Size(0, 0), 1.2);
    cv.addWeighted(rgb, 1.6, blurred, -0.6, 0, rgb);
    blurred.delete();

    const out = new cv.Mat();
    cv.cvtColor(rgb, out, cv.COLOR_RGB2RGBA);
    rgb.delete();
    return out;
  }

  return { detectCards, warp, enhance, orderCorners };
};

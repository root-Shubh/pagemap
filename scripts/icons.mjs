// Draws the icon (three connected boxes) with no image library.
import { writeFileSync } from "node:fs";
import { deflateSync, crc32 } from "node:zlib";

function png(size) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  const put = (x, y, [r, g, b]) => raw.set([r, g, b, 255], y * (size * 4 + 1) + 1 + x * 4);
  const rect = (x0, y0, x1, y1, colour) => {
    for (let y = Math.round(y0 * size); y < Math.round(y1 * size); y++)
      for (let x = Math.round(x0 * size); x < Math.round(x1 * size); x++) put(x, y, colour);
  };
  const white = [255, 255, 255];
  rect(0, 0, 1, 1, [37, 125, 224]);
  rect(0.34, 0.12, 0.66, 0.38, white);
  rect(0.47, 0.38, 0.53, 0.5, white);
  rect(0.24, 0.47, 0.76, 0.53, white);
  rect(0.24, 0.5, 0.3, 0.62, white);
  rect(0.7, 0.5, 0.76, 0.62, white);
  rect(0.12, 0.62, 0.42, 0.88, white);
  rect(0.58, 0.62, 0.88, 0.88, white);
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
for (const size of [16, 48, 128]) writeFileSync(`static/icons/${size}.png`, png(size));

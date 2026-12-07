'use strict';
const fs = require('node:fs');
const zlib = require('node:zlib');

const SRC = 'C:/Users/User/.deepai-code/userdata/attachments/9bd74762-0dcd-46a1-8085-6762b6b0a2d9-fabd3d45-58e6-4fc6-ab61-d86e51a41535.png';
const OUT = 'C:/pkl/website aspirasi/assets/logo.png';

function readPng(file) {
  const buf = fs.readFileSync(file);
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('Bukan PNG');
  let pos = 8;
  let width = 0, height = 0, bitDepth = 0, colorType = 0, interlace = 0;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === 'IDAT') {
      idat.push(data);
    } else if (type === 'IEND') break;
    pos += 12 + len;
  }
  if (bitDepth !== 8 || interlace !== 0 || (colorType !== 2 && colorType !== 6)) {
    throw new Error('Format PNG tidak didukung: ' + bitDepth + '/' + colorType + '/' + interlace);
  }
  const channels = colorType === 6 ? 4 : 3;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const pixels = Buffer.alloc(width * height * channels);
  let src = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[src++];
    const row = y * stride;
    const prev = (y - 1) * stride;
    for (let x = 0; x < stride; x++) {
      const value = raw[src++];
      const left = x >= channels ? pixels[row + x - channels] : 0;
      const up = y > 0 ? pixels[prev + x] : 0;
      const upLeft = (y > 0 && x >= channels) ? pixels[prev + x - channels] : 0;
      let out;
      if (filter === 0) out = value;
      else if (filter === 1) out = value + left;
      else if (filter === 2) out = value + up;
      else if (filter === 3) out = value + ((left + up) >> 1);
      else if (filter === 4) {
        const p = left + up - upLeft;
        const pa = Math.abs(p - left), pb = Math.abs(p - up), pc = Math.abs(p - upLeft);
        out = value + (pa <= pb && pa <= pc ? left : (pb <= pc ? up : upLeft));
      } else throw new Error('Filter PNG tidak dikenal: ' + filter);
      pixels[row + x] = out & 255;
    }
  }
  return { width, height, channels, pixels };
}

const img = readPng(SRC);
const { width, height, channels, pixels } = img;
const visited = new Uint8Array(width * height);
const queue = new Int32Array(width * height);
let head = 0, tail = 0;

function isWhite(x, y) {
  const i = (y * width + x) * channels;
  const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
  const min = Math.min(r, g, b), max = Math.max(r, g, b);
  return min >= 215 && (max - min) <= 14;
}
function push(x, y) {
  if (x < 0 || y < 0 || x >= width || y >= height) return;
  const idx = y * width + x;
  if (visited[idx]) return;
  if (!isWhite(x, y)) return;
  visited[idx] = 1;
  queue[tail++] = idx;
}
for (let x = 0; x < width; x++) { push(x, 0); push(x, height - 1); }
for (let y = 0; y < height; y++) { push(0, y); push(width - 1, y); }
while (head < tail) {
  const idx = queue[head++];
  const x = idx % width, y = (idx / width) | 0;
  push(x - 1, y); push(x + 1, y); push(x, y - 1); push(x, y + 1);
}

let minX = width, minY = height, maxX = -1, maxY = -1;
for (let y = 0; y < height; y++) {
  for (let x = 0; x < width; x++) {
    if (visited[y * width + x]) continue;
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
}
if (maxX < 0) throw new Error('Logo tidak terdeteksi');
const cw = maxX - minX + 1, ch = maxY - minY + 1;
const pad = Math.round(Math.max(cw, ch) * 0.045);
const size = Math.max(cw, ch) + pad * 2;
const ox = Math.floor((size - cw) / 2), oy = Math.floor((size - ch) / 2);

const out = Buffer.alloc(size * size * 4);
for (let y = 0; y < ch; y++) {
  for (let x = 0; x < cw; x++) {
    const sx = minX + x, sy = minY + y;
    const si = (sy * width + sx) * channels;
    const di = ((oy + y) * size + (ox + x)) * 4;
    out[di] = pixels[si];
    out[di + 1] = pixels[si + 1];
    out[di + 2] = pixels[si + 2];
    out[di + 3] = visited[sy * width + sx] ? 0 : 255;
  }
}

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  crcTable[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const name = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([name, data])), 0);
  return Buffer.concat([len, name, data, crc]);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
const scan = Buffer.alloc((size * 4 + 1) * size);
for (let y = 0; y < size; y++) {
  scan[y * (size * 4 + 1)] = 0;
  out.copy(scan, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
}
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', ihdr),
  chunk('IDAT', zlib.deflateSync(scan, { level: 9 })),
  chunk('IEND', Buffer.alloc(0))
]);
fs.writeFileSync(OUT, png);
console.log(JSON.stringify({ src: { width, height }, crop: { minX, minY, cw, ch }, size, bytes: png.length }));

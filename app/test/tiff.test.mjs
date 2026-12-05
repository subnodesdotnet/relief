import UTIF from "utif";
import { execSync } from "node:child_process";
import fs from "node:fs";

// Build real TIFFs with sips (macOS) so we test actual files, not our own encoder.
const outs = [];
execSync("sips -s format tiff /System/Library/CoreServices/DefaultDesktop.heic --out /tmp/t1.tiff --resampleWidth 64 >/dev/null 2>&1 || true");
if (fs.existsSync("/tmp/t1.tiff")) outs.push("/tmp/t1.tiff");

// Fallback: encode one with UTIF itself.
const w = 8, h = 6;
const rgba = new Uint8Array(w * h * 4);
for (let i = 0; i < w * h; i++) {
  rgba[i*4] = (i * 7) % 256; rgba[i*4+1] = (i * 13) % 256; rgba[i*4+2] = (i * 29) % 256; rgba[i*4+3] = 255;
}
fs.writeFileSync("/tmp/t2.tiff", Buffer.from(UTIF.encodeImage(rgba, w, h)));
outs.push("/tmp/t2.tiff");

let ok = 0, fail = 0;
for (const f of outs) {
  try {
    const buf = fs.readFileSync(f);
    const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    const ifds = UTIF.decode(ab);
    UTIF.decodeImage(ab, ifds[0], ifds);
    const out = UTIF.toRGBA8(ifds[0]);
    const okSize = out.length === ifds[0].width * ifds[0].height * 4;
    console.log(`  ${okSize ? "ok  " : "FAIL"} ${f}: ${ifds[0].width}x${ifds[0].height}, ${out.length} bytes RGBA, pages=${ifds.length}`);
    okSize ? ok++ : fail++;
  } catch (e) {
    console.log(`  FAIL ${f}: ${e.message}`);
    fail++;
  }
}
console.log(`\nTIFF decode: ${ok} ok, ${fail} failed`);
process.exit(fail ? 1 : 0);

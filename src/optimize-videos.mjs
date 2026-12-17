// Re-encodes uploaded videos in dist/ for fast web playback (runs in GitHub Actions after the build).
// - H.264, max 1920px wide, "fast start" (playback begins before the whole file is downloaded)
// - results are cached in .video-cache/ by file hash, so each video is only encoded once
// The originals in public/uploads stay untouched. Needs ffmpeg; skipped if it's not installed.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const CACHE = path.join(ROOT, '.video-cache');

try {
  execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
} catch {
  console.log('ffmpeg not found: videos are published as uploaded.');
  process.exit(0);
}

const videos = [];
const walk = (dir) => {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.mp4$/i.test(e.name)) videos.push(p);
  }
};
walk(path.join(DIST, 'uploads'));

// A file that is already web-ready (H.264, ≤1920px, modest bitrate, "fast start") is left alone,
// so re-encoding never costs quality.
function isWebReady(file) {
  try {
    const info = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=codec_name,width:format=bit_rate', '-of', 'json', file]));
    const v = info.streams?.[0] || {};
    if (v.codec_name !== 'h264' || v.width > 1920 || Number(info.format?.bit_rate) > 3_000_000) return false;
  } catch {
    return false;
  }
  // fast start = the index ("moov") comes before the media data ("mdat")
  const fd = fs.openSync(file, 'r');
  try {
    const head = Buffer.alloc(8);
    for (let pos = 0, size = fs.fstatSync(fd).size; pos + 8 <= size; ) {
      fs.readSync(fd, head, 0, 8, pos);
      const type = head.toString('latin1', 4, 8);
      if (type === 'moov') return true;
      if (type === 'mdat') return false;
      let len = head.readUInt32BE(0);
      if (len === 1) { const big = Buffer.alloc(8); fs.readSync(fd, big, 0, 8, pos + 8); len = Number(big.readBigUInt64BE()); }
      if (len < 8) return false;
      pos += len;
    }
  } finally {
    fs.closeSync(fd);
  }
  return false;
}

fs.mkdirSync(CACHE, { recursive: true });
for (const file of videos) {
  if (isWebReady(file)) {
    console.log(`${path.relative(DIST, file)}: already web-ready, kept as is`);
    continue;
  }
  const hash = crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex');
  const cached = path.join(CACHE, `${hash}.mp4`);
  const name = path.relative(DIST, file);
  if (!fs.existsSync(cached)) {
    console.log(`Encoding ${name}…`);
    const tmp = `${cached}.tmp.mp4`;
    execFileSync('ffmpeg', [
      '-y', '-loglevel', 'error', '-i', file,
      '-vf', "scale='min(1920,iw)':-2", '-c:v', 'libx264', '-preset', 'slow', '-crf', '23',
      '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-movflags', '+faststart',
      '-c:a', 'aac', '-b:a', '128k', tmp,
    ], { stdio: 'inherit' });
    // Keep whichever is smaller (but always prefer the fast-start version unless it's much bigger).
    if (fs.statSync(tmp).size < fs.statSync(file).size * 1.1) fs.renameSync(tmp, cached);
    else { fs.rmSync(tmp); fs.copyFileSync(file, cached); }
  }
  const before = fs.statSync(file).size;
  fs.copyFileSync(cached, file);
  console.log(`${name}: ${(before / 1e6).toFixed(1)} MB → ${(fs.statSync(file).size / 1e6).toFixed(1)} MB`);
}
console.log(`Optimized ${videos.length} video(s).`);

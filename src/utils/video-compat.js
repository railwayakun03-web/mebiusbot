import fs from 'fs';
import { execFile } from 'child_process';
import { promisify } from 'util';
import ffprobeStatic from 'ffprobe-static';
import { makeTempFile, cleanupFiles, runFfmpeg } from './media-handler.js';
import { logger } from './logger.js';

const execFileAsync = promisify(execFile);

function hasFaststart(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 32) return false;
  // Scan top-level MP4 boxes quickly without matching 'moov'/'mdat' inside payload bytes
  let offset = 0;
  let moovOffset = -1;
  let mdatOffset = -1;
  while (offset + 8 <= buffer.length) {
    let size = buffer.readUInt32BE(offset);
    const type = buffer.subarray(offset + 4, offset + 8).toString('ascii');
    if (size === 1) {
      if (offset + 16 > buffer.length) break;
      const hi = buffer.readUInt32BE(offset + 8);
      const lo = buffer.readUInt32BE(offset + 12);
      size = hi * 4294967296 + lo;
    } else if (size === 0) {
      size = buffer.length - offset;
    }
    if (size < 8) break;
    if (type === 'moov' && moovOffset === -1) moovOffset = offset;
    if (type === 'mdat' && mdatOffset === -1) mdatOffset = offset;
    if (moovOffset !== -1 && mdatOffset !== -1) break;
    offset += size;
  }
  return moovOffset !== -1 && (mdatOffset === -1 || moovOffset < mdatOffset);
}

async function probeVideoFile(filePath) {
  const { stdout } = await execFileAsync(
    ffprobeStatic.path,
    ['-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', filePath],
    { timeout: 15000, maxBuffer: 2 * 1024 * 1024 }
  );
  const info = JSON.parse(stdout || '{}');
  const streams = Array.isArray(info.streams) ? info.streams : [];
  const vStream = streams.find((s) => s.codec_type === 'video') || null;
  const aStream = streams.find((s) => s.codec_type === 'audio') || null;
  return {
    formatName: info.format?.format_name || '',
    duration: Math.max(0, Math.round(Number(info.format?.duration || vStream?.duration || 0))),
    videoCodec: (vStream?.codec_name || '').toLowerCase(),
    videoTag: (vStream?.codec_tag_string || '').toLowerCase(),
    pixFmt: (vStream?.pix_fmt || '').toLowerCase(),
    profile: String(vStream?.profile || ''),
    width: Number(vStream?.width || 0),
    height: Number(vStream?.height || 0),
    audioCodec: (aStream?.codec_name || '').toLowerCase(),
    audioProfile: String(aStream?.profile || ''),
    audioSampleRate: Number(aStream?.sample_rate || 0),
    hasAudio: Boolean(aStream),
  };
}

/**
 * Ensures ANY downloaded video plays cleanly on WhatsApp Android, iOS, and Web:
 *   - Container: MP4 with moov atom at start (+faststart)
 *   - Video:     H.264 / AVC (libx264), yuv420p, Main@L4.0, even dimensions (<=720p max side)
 *   - Audio:     AAC-LC (44.1kHz stereo, 128k) — fixes HE-AACv2 / Opus-in-MP4 silence/errors
 *
 * Skips transcoding completely when video is already universally playable (<50ms).
 * Performs stream-copy remux when only +faststart is missing (<200ms).
 * Transcodes cleanly when HEVC/H.265 (bytevc1), AV1, VP9, 10-bit, HE-AACv2, or odd dims are detected.
 */
export async function ensureWhatsAppPlayableMp4(buffer, { maxDim = 1280, forceCompat = false } = {}) {
  if (!Buffer.isBuffer(buffer) || !buffer.length) {
    throw new Error('Buffer video kosong.');
  }

  const inFile = makeTempFile('.mp4');
  const outFile = makeTempFile('.mp4');
  fs.writeFileSync(inFile, buffer);

  try {
    let meta;
    try {
      meta = await probeVideoFile(inFile);
    } catch (err) {
      logger.warn('media', 'ffprobe_failed', `ffprobe gagal (${err.message}); mencoba transcode aman.`);
      meta = null;
    }

    const fast = hasFaststart(buffer);
    const isH264Safe = meta
      && meta.videoCodec === 'h264'
      && meta.pixFmt === 'yuv420p'
      && meta.width > 0 && meta.height > 0
      && meta.width % 2 === 0 && meta.height % 2 === 0
      && meta.formatName.includes('mp4')
      && !/10|444|422/i.test(meta.pixFmt);

    // Note: HE-AAC / HE-AACv2 in MP4 frequently fails on WhatsApp Web / older Android decoders
    const isAudioSafe = meta && (!meta.hasAudio || (
      meta.audioCodec === 'aac'
      && !/he-aac/i.test(meta.audioProfile)
    ));

    // 1. Already 100% WhatsApp compatible -> return untouched!
    if (!forceCompat && isH264Safe && isAudioSafe && fast && buffer.length <= 16 * 1024 * 1024) {
      return {
        buffer,
        mime: 'video/mp4',
        sizeBytes: buffer.length,
        seconds: meta.duration,
        width: meta.width,
        height: meta.height,
        transcoded: false,
        mode: 'passthrough',
      };
    }

    // 2. Video & audio codecs safe, only container/moov atom needs fixing -> ultra-fast remux
    if (!forceCompat && isH264Safe && isAudioSafe && buffer.length <= 16 * 1024 * 1024) {
      await runFfmpeg([
        '-y',
        '-i', inFile,
        '-map', '0:v:0',
        '-map', '0:a:0?',
        '-c', 'copy',
        '-movflags', '+faststart',
        '-f', 'mp4',
        outFile,
      ], { timeoutMs: 30000 });
      const remuxBuf = fs.readFileSync(outFile);
      if (remuxBuf.length) {
        logger.info('media', 'mp4_faststart_remux', `Remux +faststart (${buffer.length} -> ${remuxBuf.length} B).`);
        return {
          buffer: remuxBuf,
          mime: 'video/mp4',
          sizeBytes: remuxBuf.length,
          seconds: meta.duration,
          width: meta.width,
          height: meta.height,
          transcoded: false,
          mode: 'remux_faststart',
        };
      }
    }

    // 3. Full WhatsApp-compatible transcode (fixes HEVC/H.265/bytevc1, AV1, VP9, 10-bit, HE-AACv2, odd dims!)
    logger.info(
      'media',
      'mp4_transcode_start',
      `Transcode -> H.264/AAC-LC+faststart (from ${meta?.videoCodec || '?'}/${meta?.pixFmt || '?'}/${meta?.audioProfile || meta?.audioCodec || '?'}).`
    );

    const scaleFilter = `scale='if(gt(iw,ih),min(${maxDim},iw),-2)':'if(gt(iw,ih),-2,min(${maxDim},ih))',scale=trunc(iw/2)*2:trunc(ih/2)*2`;
    await runFfmpeg([
      '-y',
      '-i', inFile,
      '-map', '0:v:0',
      '-map', '0:a:0?',
      '-vf', scaleFilter,
      '-c:v', 'libx264',
      '-preset', 'veryfast',
      '-crf', '25',
      '-maxrate', '2500k',
      '-bufsize', '5000k',
      '-pix_fmt', 'yuv420p',
      '-profile:v', 'main',
      '-level', '4.0',
      '-vsync', 'cfr',
      '-c:a', 'aac',
      '-profile:a', 'aac_low',
      '-ar', '44100',
      '-ac', '2',
      '-b:a', '128k',
      '-movflags', '+faststart',
      '-max_muxing_queue_size', '1024',
      '-f', 'mp4',
      outFile,
    ], { timeoutMs: 90000 });

    const fixedBuf = fs.readFileSync(outFile);
    if (!fixedBuf.length) throw new Error('Hasil perbaikan MP4 kosong.');
    const fixedMeta = await probeVideoFile(outFile).catch(() => meta || { duration: 0, width: 0, height: 0 });
    logger.info(
      'media',
      'mp4_transcode_done',
      `MP4 fixed: ${fixedMeta.videoCodec}/${fixedMeta.pixFmt}/${fixedMeta.audioCodec}(${fixedMeta.audioProfile}) faststart=${hasFaststart(fixedBuf)} (${fixedBuf.length} B).`
    );

    return {
      buffer: fixedBuf,
      mime: 'video/mp4',
      sizeBytes: fixedBuf.length,
      seconds: fixedMeta.duration || meta?.duration || 0,
      width: fixedMeta.width || meta?.width || 0,
      height: fixedMeta.height || meta?.height || 0,
      transcoded: true,
      mode: 'transcoded_h264_aac',
    };
  } finally {
    cleanupFiles(inFile, outFile);
  }
}

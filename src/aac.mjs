// Optional 15-second sharing copy. The editor always keeps a PCM path for
// exact audio exports, including browsers with no platform AAC-LC encoder.
import { replayRate } from './replay.mjs';
const audioPacket = 1024;
const limitDelay = 4096;
const aacConfig = {
  codec: 'mp4a.40.2',
  sampleRate: replayRate,
  numberOfChannels: 1,
  bitrate: 128000,
  aac: { format: 'aac' },
};

export async function canShareAudio() {
  try {
    return !!(
      globalThis.AudioData &&
      globalThis.AudioDecoder &&
      globalThis.AudioEncoder &&
      (await AudioEncoder.isConfigSupported(aacConfig)).supported
    );
  } catch {
    return false;
  }
}

// Compare the moving air at two scene changes and a short motor pass. A
// first difference puts more weight on the transients than on the bass.
// A single offset has to explain all three parts of the actual recording.
export function measurePriming(input, restored) {
  if (input.length !== 15 * replayRate || restored.length < input.length)
    throw Error('Incomplete AAC timeline.');
  const offsets = [];
  for (const start of [21504, 238080, 478080]) {
    const pattern = new Float32Array(600);
    let power = 0;
    for (let k = 0; k < pattern.length; k++) {
      const j = start + k * 5;
      const x = (input[j] - input[j - 2]) / 32768;
      pattern[k] = x;
      power += x * x;
    }
    if (power < 1e-7) throw Error('No AAC reference.');
    let best = 0,
      delay = 0;
    for (let at = 0; at <= limitDelay; at++) {
      let sum = 0,
        norm = 0;
      for (let k = 0; k < pattern.length; k++) {
        const j = start + at + k * 5;
        const y = restored[j] - restored[j - 2];
        sum += pattern[k] * y;
        norm += y * y;
      }
      const score = sum / Math.sqrt(norm * power);
      if (score > best) {
        best = score;
        delay = at;
      }
    }
    if (best < 0.54) throw Error('No reliable AAC correlation.');
    offsets.push(delay);
  }
  offsets.sort((a, b) => a - b);
  if (offsets[2] - offsets[0] > 2) throw Error('Inconsistent AAC delay.');
  return offsets[1];
}

async function readBack(config, packets) {
  const restored = new Float32Array(packets.length * audioPacket);
  let pos = 0,
    fault;
  const decoder = new AudioDecoder({
    error: (e) => {
      fault = e;
    },
    output: (frame) => {
      try {
        if (
          frame.sampleRate !== replayRate ||
          frame.numberOfChannels !== 1 ||
          frame.numberOfFrames !== audioPacket
        )
          throw Error('Unexpected AAC decoder frame.');
        frame.copyTo(restored.subarray(pos, pos + frame.numberOfFrames), {
          planeIndex: 0,
          format: 'f32-planar',
        });
        pos += frame.numberOfFrames;
      } catch (e) {
        fault = e;
      } finally {
        frame.close();
      }
    },
  });
  try {
    decoder.configure(config);
    for (const chunk of packets) {
      if (fault) throw fault;
      decoder.decode(chunk);
    }
    await decoder.flush();
    if (fault) throw fault;
    if (pos !== restored.length) throw Error('Incomplete AAC decode.');
    return restored;
  } finally {
    if (decoder.state !== 'closed') decoder.close();
  }
}

export async function encodeMix(pcm) {
  if (!(pcm instanceof Uint8Array) || pcm.byteLength !== 15 * replayRate * 2)
    throw Error('Expected a 15-second mono mix.');
  const input = new Int16Array(pcm.buffer, pcm.byteOffset, pcm.byteLength / 2);
  let config, fault;
  const packets = [];
  const encoder = new AudioEncoder({
    output: (chunk, metadata) => {
      if (metadata?.decoderConfig?.description) config ??= metadata.decoderConfig;
      packets.push(chunk);
    },
    error: (e) => {
      fault = e;
    },
  });
  try {
    encoder.configure(aacConfig);
    // Allow enough silence for delayed output even on encoders that do not
    // drain their final, partial packet. Unneeded packets are never muxed.
    for (let i = 0; i < input.length + limitDelay; i += audioPacket) {
      if (fault) throw fault;
      const data = new Int16Array(audioPacket);
      data.set(input.subarray(i, i + audioPacket));
      const frame = new AudioData({
        format: 's16',
        sampleRate: replayRate,
        numberOfChannels: 1,
        numberOfFrames: audioPacket,
        timestamp: Math.round((i * 1e6) / replayRate),
        data,
      });
      try {
        encoder.encode(frame);
      } finally {
        frame.close();
      }
    }
    await encoder.flush();
    if (fault) throw fault;
  } finally {
    if (encoder.state !== 'closed') encoder.close();
  }
  if (!config || config.sampleRate !== replayRate || config.numberOfChannels !== 1)
    throw Error('Missing AAC metadata.');
  const description = new Uint8Array(config.description);
  if (description.length !== 2 || description[0] !== 0x11 || description[1] !== 0x88)
    throw Error('Expected 48 kHz mono AAC-LC.');
  const restored = await readBack(config, packets);
  const delay = measurePriming(input, restored);
  const count = Math.ceil((input.length + delay) / audioPacket);
  if (packets.length < count) throw Error('Incomplete AAC data.');
  const chunks = packets.slice(0, count).map((c) => {
    const bytes = new Uint8Array(c.byteLength);
    c.copyTo(bytes);
    return bytes;
  });
  return { chunks, description, delay };
}

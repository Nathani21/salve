// Makes one MP3 per word in src/data/words.ts with Gemini TTS, into public/audio/.
//
// The free tier allows 10 TTS requests a day and 3 a minute, so each request reads a
// batch of words with pauses, then a short Latin sentence (word lists alone get no audio),
// and ffmpeg cuts the recording at the pauses. If the number of pieces isn't one per word
// plus one for the sentence, nothing from that batch is saved.
// Words that already have a file are skipped, so you can run this once a day until done.
//
//   node --env-file=.env scripts/make-audio.ts --dry-run       show the plan, no requests
//   node --env-file=.env scripts/make-audio.ts                 make missing audio
//   node --env-file=.env scripts/make-audio.ts --only amo,rex  remake these words
//   node --env-file=.env scripts/make-audio.ts --wav .audio-tmp/failed-salve.wav --gap 0.4
//                                       re-cut a saved recording of batch 1, no request
//
// Options: --prompt plain|spike  --voice Charon  --batch 10  --max-requests 9  --tries 3
//          --noise -40  --gap 0.6  --model <name>
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { parseArgs, promisify } from 'node:util';
import { WORDS } from '../src/data/words.ts';
import {
  PROMPT_STYLES,
  batchesOf,
  parseSilences,
  pcmSeconds,
  speechSpans,
  speechText,
  wordSpans,
  type PromptStyle,
} from '../src/lib/audio.ts';

const run = promisify(execFile);

const { values: opts } = parseArgs({
  options: {
    voice: { type: 'string', default: 'Charon' },
    model: { type: 'string', default: process.env.GEMINI_TTS_MODEL ?? 'gemini-2.5-flash-preview-tts' },
    batch: { type: 'string', default: '10' },
    'max-requests': { type: 'string', default: '9' },
    noise: { type: 'string', default: '-40' },
    gap: { type: 'string', default: '0.6' },
    tries: { type: 'string', default: '3' },
    prompt: { type: 'string', default: 'plain' },
    wav: { type: 'string' },
    only: { type: 'string' },
    'dry-run': { type: 'boolean', default: false },
  },
});

const OUT_DIR = 'public/audio';
const TMP_DIR = '.audio-tmp';
const MANIFEST = `${OUT_DIR}/manifest.json`;
const WAIT_MS = 21_000; // 3 requests a minute
const TRIES = Number(opts.tries); // preview TTS sometimes answers with no audio

interface ManifestEntry {
  text: string;
  voice: string;
  model: string;
  made: string;
}

const batchSize = Number(opts.batch);
const maxRequests = Number(opts['max-requests']);
if (!Number.isInteger(maxRequests) || maxRequests < 1) fail('--max-requests must be a whole number, 1 or more');
if (!Number.isInteger(TRIES) || TRIES < 1) fail('--tries must be a whole number, 1 or more');
if (!PROMPT_STYLES.includes(opts.prompt as PromptStyle)) fail(`--prompt must be one of: ${PROMPT_STYLES.join(', ')}`);
const promptStyle = opts.prompt as PromptStyle;
const onlyIds = opts.only ? new Set(opts.only.split(',').map((id) => id.trim())) : null;

if (onlyIds) {
  const unknown = [...onlyIds].filter((id) => !WORDS.some((w) => w.id === id));
  if (unknown.length > 0) fail(`Unknown id(s): ${unknown.join(', ')}`);
}

const todo = WORDS.filter((w) => (onlyIds ? onlyIds.has(w.id) : !existsSync(`${OUT_DIR}/${w.id}.mp3`)));
const batches = batchesOf(todo, batchSize).slice(0, maxRequests);

console.log(
  `${todo.length} word(s) need audio; ${batches.length} request(s) this run (voice ${opts.voice}, prompt ${promptStyle}).`,
);
batches.forEach((batch, i) => console.log(`  ${i + 1}. ${batch.map((w) => w.lemma).join(', ')}`));
if (opts['dry-run'] && batches[0]) {
  console.log(`\nText sent for batch 1:\n----\n${speechText(batches[0].map((w) => w.lemma), promptStyle)}\n----`);
}
if (opts['dry-run'] || batches.length === 0) process.exit(0);

// --wav: re-cut a saved recording of batch 1 (e.g. with another --gap) without a new request.
if (opts.wav && !existsSync(opts.wav)) fail(`No such file: ${opts.wav}`);
const KEY = process.env.GEMINI_API_KEY;
if (!KEY && !opts.wav) fail('GEMINI_API_KEY is missing. Put it in .env and run with --env-file=.env');

await mkdir(OUT_DIR, { recursive: true });
await mkdir(TMP_DIR, { recursive: true });
const manifest: Record<string, ManifestEntry> = existsSync(MANIFEST)
  ? JSON.parse(await readFile(MANIFEST, 'utf8'))
  : {};

let saved = 0;
if (opts.wav) {
  const batch = batches[0]!;
  const pcm = (await readFile(opts.wav)).subarray(44); // our own WAVs have a 44-byte header
  saved += await cutBatch(batch, pcm, `Re-cut of ${opts.wav}`);
} else {
  for (const [i, batch] of batches.entries()) {
    if (i > 0) await sleep(WAIT_MS);
    const label = `Batch ${i + 1}/${batches.length}`;
    try {
      const pcm = await speakWithRetries(speechText(batch.map((w) => w.lemma), promptStyle));
      saved += await cutBatch(batch, pcm, label);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`${label}: ${message}`);
      if (message.startsWith('Daily quota')) break;
    }
  }
}

if (saved > 0) {
  const sorted = Object.fromEntries(Object.entries(manifest).sort(([a], [b]) => a.localeCompare(b)));
  await writeFile(MANIFEST, `${JSON.stringify(sorted, null, 2)}\n`);
}
console.log(`Done: ${saved} file(s) saved. Listen to them before committing.`);

/** Cut one recording into a file per word; returns how many files were saved (0 if the count is off). */
async function cutBatch(batch: typeof WORDS[number][], pcm: Buffer, label: string): Promise<number> {
  const wav = `${TMP_DIR}/batch.wav`;
  await writeFile(wav, toWav(pcm));
  const seconds = pcmSeconds(pcm.length);
  const { stderr } = await run('ffmpeg', [
    '-hide_banner', '-nostats', '-i', wav,
    '-af', `silencedetect=noise=${opts.noise}dB:d=${opts.gap}`, '-f', 'null', '-',
  ]);
  const allSpans = speechSpans(parseSilences(stderr, seconds), seconds);
  const spans = wordSpans(allSpans, batch.length);

  if (!spans) {
    const keep = `${TMP_DIR}/failed-${batch[0]?.id}.wav`;
    if (!opts.wav) await copyFile(wav, keep);
    console.error(
      `${label}: heard ${allSpans.length} piece(s), expected ${batch.length + 1} ` +
        `(${batch.length} words + the closing sentence), so nothing was saved.\n` +
        `  Pieces (seconds): ${allSpans.map((s) => `${s.start}-${s.end}`).join(', ')}\n` +
        `  Listen to ${opts.wav ?? keep}, then re-cut it for free:\n` +
        `  node --env-file=.env scripts/make-audio.ts --wav ${opts.wav ?? keep} --gap 0.4`,
    );
    return 0;
  }

  for (const [j, word] of batch.entries()) {
    const span = spans[j]!;
    await run('ffmpeg', [
      '-y', '-hide_banner', '-loglevel', 'error', '-i', wav,
      '-ss', String(span.start), '-to', String(span.end),
      '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '32k', `${OUT_DIR}/${word.id}.mp3`,
    ]);
    manifest[word.id] = { text: word.lemma, voice: opts.voice, model: opts.model, made: new Date().toISOString() };
  }
  console.log(`${label}: saved ${batch.map((w) => w.id).join(', ')}`);
  return batch.length;
}

async function speakWithRetries(text: string): Promise<Buffer> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await speak(text);
    } catch (err) {
      // Preview TTS sometimes answers with no audio, or "tried to generate text" (400): both pass on retry.
      const retryable = err instanceof Error && (err.message.startsWith('No audio') || err.message.includes('generate text'));
      if (!retryable || attempt >= TRIES) throw err;
      console.error(`  ${(err as Error).message.slice(0, 60)}... retrying (${attempt}/${TRIES - 1})`);
      await sleep(WAIT_MS);
    }
  }
}

async function speak(text: string): Promise<Buffer> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${opts.model}:generateContent`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY! },
    body: JSON.stringify({
      contents: [{ parts: [{ text }] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: opts.voice } } },
      },
    }),
  });
  if (res.status === 429) throw new Error('Daily quota used up (429). Run again after 9 am Lagos time.');
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}: ${(await res.text()).slice(0, 300)}`);

  const json = await res.json();
  const part = json.candidates?.[0]?.content?.parts?.find((p: { inlineData?: unknown }) => p.inlineData);
  if (!part) {
    // Say why, so a failed request (each one costs 1 of 10 a day) teaches us something.
    const candidate = json.candidates?.[0];
    const reason = candidate?.finishReason ?? json.promptFeedback?.blockReason ?? 'unknown';
    const said = candidate?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join(' ').trim();
    throw new Error(`No audio in the response (finishReason: ${reason}${said ? `, text: "${said.slice(0, 120)}"` : ''})`);
  }
  return Buffer.from(part.inlineData.data, 'base64');
}

function toWav(pcm: Buffer, sampleRate = 24_000): Buffer {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}
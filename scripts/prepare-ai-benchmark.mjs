import { createWriteStream } from 'node:fs';
import { mkdir, readFile, rename, rm, stat } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const packs = JSON.parse(await readFile('src/core/ai/model-packs.json', 'utf8'));
packs.piper = {
  repo: 'rhasspy/piper-voices',
  revision: '58a8b9408e89ae616f72cdef2df05ebce43aa58d',
  pathPrefix: 'sq/sq_AL/edon/medium/',
  files: { 'sq_AL-edon-medium.onnx': 63221984, 'sq_AL-edon-medium.onnx.json': 6208 },
};
const ids = process.argv.slice(2);
if (!ids.length || ids.some((id) => !Object.hasOwn(packs, id))) {
  throw new Error('Choose speech, speechTiny, translation, or piper. This explicitly downloads the pinned public model files.');
}

await Promise.all(ids.map(async (id) => {
  const pack = packs[id];
  const started = performance.now();
  let downloaded = 0;
  let reused = 0;
  for (const [file, bytes] of Object.entries(pack.files)) {
    const target = id === 'piper' ? resolve('.taxidock-bench', 'piper-voice', file)
      : resolve('.taxidock-bench', 'models', id, pack.revision, file);
    if (await stat(target).then((result) => result.size === bytes, () => false)) {
      reused += bytes;
      continue;
    }
    await mkdir(dirname(target), { recursive: true });
    const url = `https://huggingface.co/${pack.repo}/resolve/${pack.revision}/${pack.pathPrefix ?? ''}${file}`;
    const response = await fetch(url, { signal: AbortSignal.timeout(180000) });
    if (!response.ok || !response.body) throw new Error(`${file} returned HTTP ${response.status}`);
    let received = 0;
    const limit = new Transform({
      transform(chunk, encoding, done) {
        received += chunk.length;
        done(received > bytes ? new Error('Model response exceeded pinned size.') : null, chunk);
      },
    });
    try {
      await pipeline(Readable.fromWeb(response.body), limit, createWriteStream(target + '.part'));
      if (received !== bytes) throw new Error(`Expected ${bytes} bytes for ${file}, received ${received}`);
      await rename(target + '.part', target);
      downloaded += received;
      console.log(`${id}/${file} ${received} bytes`);
    } finally {
      await rm(target + '.part', { force: true });
    }
  }
  console.log(JSON.stringify({ id, downloaded, reused, elapsedMs: Math.round(performance.now() - started) }));
}));

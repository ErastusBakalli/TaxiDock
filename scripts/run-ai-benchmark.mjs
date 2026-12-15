import { createReadStream } from 'node:fs';
import { mkdir, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { cpus, platform, release } from 'node:os';
import { extname, resolve, sep } from 'node:path';
import { spawnSync } from 'node:child_process';
import { chromium } from 'playwright';

const models = ['speech', 'speechTiny', 'translation'].filter((id) => process.argv.slice(2).includes(id));
const engine = process.argv.includes('webgpu') ? 'webgpu' : 'wasm';
const download = process.argv.includes('--upstream') ? 'upstream' : 'staged';
const quick = process.argv.includes('--quick');
const joint = process.argv.includes('--joint');
const piper = process.argv.includes('--piper');
if (!models.length) throw new Error('Choose speech, translation, or both. Add webgpu to compare engines.');
if (joint && (!models.includes('speech') || !models.includes('translation'))) {
  throw new Error('The joint test takes speech and translation.');
}
const headers = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
};
const types = new Map([
  ['.html', 'text/html'], ['.js', 'text/javascript'], ['.mjs', 'text/javascript'], ['.css', 'text/css'],
  ['.wasm', 'application/wasm'], ['.json', 'application/json'], ['.wav', 'audio/wav'],
  ['.png', 'image/png'], ['.jpg', 'image/jpeg'], ['.webmanifest', 'application/manifest+json'],
]);
const server = createServer(async (request, response) => {
  const pathname = new URL(request.url, 'http://localhost').pathname;
  const local = pathname.startsWith('/__benchmark_assets__/');
  const root = resolve(local ? '.taxidock-bench' : '.taxidock-bench/dist');
  const relative = local ? pathname.slice('/__benchmark_assets__/'.length) : pathname.slice(1);
  const path = resolve(root, relative.endsWith('/') ? relative + 'index.html' : relative);
  if (!path.startsWith(root + sep) || (local && !/^(models|audio|audio-piper)\//.test(relative))) {
    response.writeHead(404).end();
    return;
  }
  try {
    const info = await stat(path);
    if (!info.isFile()) throw new Error();
    response.writeHead(200, { ...headers, 'Content-Length': info.size, 'Content-Type': types.get(extname(path)) ?? 'application/octet-stream' });
    createReadStream(path).on('error', () => response.destroy()).pipe(response);
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const origin = 'http://127.0.0.1:' + server.address().port;
const report = { engine, download, quick, joint, piper, platform: platform() + ' ' + release(), cpu: cpus()[0]?.model, models, stages: {}, rows: [], requestsAfterOffline: [] };
let browser;
try {
  const options = process.env.TAXIDOCK_TEST_BROWSER === 'msedge' ? { channel: 'msedge' } : {};
  browser = await chromium.launch(options);
  const session = await browser.newBrowserCDPSession();
  async function rss() {
    if (platform() !== 'win32') return null;
    const processes = await session.send('SystemInfo.getProcessInfo');
    const ids = processes.processInfo.map((p) => p.id).filter(Number.isInteger);
    const result = spawnSync('powershell.exe', ['-NoProfile', '-Command',
      `(Get-Process -Id ${ids.join(',')} -ErrorAction SilentlyContinue | Measure-Object WorkingSet64 -Sum).Sum`],
      { encoding: 'utf8', windowsHide: true });
    return Number(result.stdout?.trim()) || null;
  }
  const context = await browser.newContext();
  const page = await context.newPage();
  page.on('pageerror', (error) => console.error('Browser error:', error.message));
  await page.goto(origin + '/benchmark/');
  await page.waitForFunction(() => window.taxidockBenchmark);
  console.log('Installing', models.join(', '), 'from', download, 'assets');
  report.setup = await page.evaluate(([models, download]) => window.taxidockBenchmark.prepare(models, download), [models, download]);
  if (models.some((id) => id !== 'translation')) await page.evaluate((piper) => window.taxidockBenchmark.loadSamples(piper), piper);
  const cases = await page.evaluate(() => window.taxidockBenchmark.cases);
  await context.setOffline(true);
  page.on('request', (request) => {
    if (!request.url().startsWith(origin)) report.requestsAfterOffline.push(request.url());
  });
  report.offline = await page.evaluate(() => !navigator.onLine);
  report.baselineRssBytes = await rss();
  if (joint) {
    console.log('Initializing the joint conversation worker on', engine);
    const initMs = await page.evaluate((engine) => window.taxidockBenchmark.loadBoth(engine), engine);
    report.stages.joint = { initMs, browserRssBytes: await rss() };
    report.rows.push(await page.evaluate(() => window.taxidockBenchmark.conversationTurn()));
    report.stages.joint.afterInferenceRssBytes = await rss();
    await page.evaluate(() => window.taxidockBenchmark.stop());
  }
  for (const id of joint ? [] : models) {
    try {
      console.log('Initializing', id, 'on', engine, 'offline');
      const initMs = await page.evaluate(([engine, id]) => window.taxidockBenchmark.load(engine, id), [engine, id]);
      report.stages[id] = { initMs, browserRssBytes: await rss() };
      const speech = id !== 'translation';
      const availableCases = speech ? cases.speech.filter((item) => !piper || item.language === 'sq') : cases.translations;
      const modelCases = quick ? availableCases.slice(0, 1) : availableCases;
      for (const [index, item] of modelCases.entries()) {
        const options = speech ? [item.language, undefined] : [undefined];
        for (const force of options) {
          try {
            const result = await page.evaluate(([kind, index, sampleId, force]) => kind !== 'translation'
              ? window.taxidockBenchmark.speech(sampleId, force)
              : window.taxidockBenchmark.translate(index), [id, index, item.id, force]);
            report.rows.push({ kind: id, ...result });
            console.log(id, speech ? item.id + ' ' + (force ?? 'auto') : item.from + '→' + item.to, result.ms, 'ms');
          } catch (error) {
            report.rows.push({ kind: id, index, sample: item.id, forced: force, error: error.message.split('\n')[0] });
          }
        }
      }
      report.stages[id].afterInferenceRssBytes = await rss();
    } catch (error) {
      report.stages[id] = { error: error.message.split('\n')[0] };
      console.error(report.stages[id].error);
    } finally {
      await page.evaluate(() => window.taxidockBenchmark.stop());
    }
  }
} finally {
  await browser?.close();
  await new Promise((done) => server.close(done));
  const path = '.taxidock-bench/report-' + engine + '-' + models.join('-') + (joint ? '-joint' : '') + (piper ? '-piper' : '') + '.json';
  await mkdir('.taxidock-bench', { recursive: true });
  await writeFile(path, JSON.stringify(report, null, 2));
  console.log(path);
}
if (Object.values(report.stages).some((stage) => stage.error)) process.exitCode = 1;

// PNG-lagen → KTX2 (Basis ETC1S, met mipmaps) in 1024 en 512. Gebruik: node bak/ktx.mjs <werkmap> [filter]
// ETC1S blijft op de videokaart gecomprimeerd (4-8 bits per pixel): een kwart tot een achtste van PNG/JPG.
import { readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { cpus } from 'node:os';
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
const uitMap = fileURLToPath(new URL('../public/bak/tex/', import.meta.url));

const ruw = (pad, n, h) => execFileSync('ffmpeg', ['-v', 'error', '-i', pad, '-vf', `scale=${n}:${h}:flags=lanczos`, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1 << 28 });

if (isMainThread) {
  const [werk, filter = ''] = process.argv.slice(2);
  mkdirSync(uitMap, { recursive: true });
  // Hoge en lage reeks per map: materialen, bladkaarten en kruid, impostors (8 x 8 aanzichten), wolken.
  const taken = [['tex/lagen', /./, [1024, 512]], ['bomen-uit', /-blad-/, [1024, 512]], ['bomen-uit', /-imp-/, [2048, 1024]], ['lagen2', /kruid/, [1024, 512]], ['lagen2', /wolken/, [2048, 1024]], /* ondergroei, alleen op Ultra: één maat */ ['natuur-uit', /-k\./, [1024], 'nat-'], ['natuur-uit', /-n\./, [512], 'nat-']]
    .flatMap(([map, re, maten, voor = '']) => readdirSync(`${werk}/${map}`).filter(f => f.endsWith('.png') && re.test(f) && !/^(struik|jongespar)/.test(f) && new RegExp(filter).test(voor + f)).flatMap(f => maten.map((n, i) => ({ pad: `${werk}/${map}/${f}`, naam: voor + f.replace('.png', ''), n, uit: i ? 'laag' : 'hoog', hoog: re.source === 'wolken' ? n / 4 : n }))));
  const t0 = Date.now(); let i = 0, som = { hoog: 0, laag: 0 };
  await Promise.all(Array.from({ length: Math.min(4, cpus().length) }, () => new Promise((ok, fout) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: 1 });
    const volgende = () => { const t = taken[i++]; if (!t) { w.terminate(); ok(); } else w.postMessage(t); };
    w.on('message', m => { som[m.uit] += m.bytes; volgende(); }); w.on('error', fout); volgende();
  })));
  console.log(`klaar in ${((Date.now() - t0) / 1000).toFixed(0)} s; hoog: ${(som.hoog / 1e6).toFixed(2)} MB, laag: ${(som.laag / 1e6).toFixed(2)} MB`);
} else {
  const { encodeToKTX2 } = await import('ktx2-encoder');
  parentPort.on('message', async t => {
    const nor = t.naam.endsWith('-n') || t.naam === 'wolken';
    const data = new Uint8Array(ruw(t.pad, t.n, t.hoog));
    /* Alle lagen van één reeks moeten hetzelfde formaat krijgen. Zonder doorzichtigheid kiest een iPhone (ETC2) een ander dan ermee. */ if (/^nat-.*-k$/.test(t.naam) && !data.some((v, i) => i % 4 === 3 && v < 255)) data[3] = 254;
    const uit = await encodeToKTX2(data, {
      isUASTC: false, generateMipmap: true, qualityLevel: nor ? 150 : 170, compressionLevel: 2,
      isPerceptual: !nor, isSetKTX2SRGBTransferFunc: !nor, isKTX2File: true, needSupercompression: false,
      imageDecoder: async () => ({ width: t.n, height: t.hoog, data }),
    });
    writeFileSync(`${uitMap}${t.naam}-${t.uit}.ktx2`, uit);
    parentPort.postMessage({ uit: t.uit, bytes: uit.length });
  });
}

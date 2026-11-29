// 断点续传下载器：把大文件切成小块、失败重试。
// 注意：这台网络对 Range: bytes=0-... 会超时，所以第 0 块用普通 GET 截取。
// 用法：node tools/fetch-chunked.mjs <url> <out> [chunkKB] [totalBytes]
import fs from 'node:fs';
import https from 'node:https';

const url = process.argv[2];
const out = process.argv[3];
const chunkSize = (Number(process.argv[4]) || 256) * 1024;
const total = Number(process.argv[5] || 0);

const ctrlFile = `${out}.parts.json`;
const parts = new Set(fs.existsSync(ctrlFile) ? JSON.parse(fs.readFileSync(ctrlFile, 'utf8')) : []);
const saveParts = () => fs.writeFileSync(ctrlFile, JSON.stringify([...parts]));

/** 第 0 块：不带头部 Range 直接读，凑够就断开 */
function fetchHead(bytes) {
  return new Promise((resolve) => {
    const req = https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, timeout: 20000 }, (res) => {
      const bufs = [];
      let n = 0;
      res.on('data', (c) => {
        bufs.push(c);
        n += c.length;
        if (n >= bytes) {
          req.destroy();
          resolve({ ok: true, buf: Buffer.concat(bufs).subarray(0, bytes) });
        }
      });
      res.on('end', () => {
        const buf = Buffer.concat(bufs).subarray(0, bytes);
        resolve(buf.length === bytes ? { ok: true, buf } : { ok: false, err: `short ${buf.length}` });
      });
      res.on('error', (e) => {
        const buf = Buffer.concat(bufs).subarray(0, bytes);
        resolve(buf.length === bytes ? { ok: true, buf } : { ok: false, err: e.message });
      });
    });
    req.on('timeout', () => {
      req.destroy();
      resolve({ ok: false, err: 'timeout' });
    });
    req.on('error', (e) => resolve({ ok: false, err: e.message }));
  });
}

function fetchRange(from, to) {
  return new Promise((resolve) => {
    const req = https.get(
      url,
      { headers: { 'User-Agent': 'Mozilla/5.0', Range: `bytes=${from}-${to}` }, timeout: 20000 },
      (res) => {
        if (res.statusCode !== 206) {
          res.resume();
          return resolve({ ok: false, err: `http ${res.statusCode}` });
        }
        const bufs = [];
        res.on('data', (c) => bufs.push(c));
        res.on('end', () => {
          const buf = Buffer.concat(bufs);
          const expect = to - from + 1;
          resolve(buf.length === expect ? { ok: true, buf } : { ok: false, err: `short ${buf.length}/${expect}` });
        });
        res.on('error', (e) => resolve({ ok: false, err: e.message }));
      },
    );
    req.on('timeout', () => {
      req.destroy();
      resolve({ ok: false, err: 'timeout' });
    });
    req.on('error', (e) => resolve({ ok: false, err: e.message }));
  });
}

async function withRetry(fn, tries = 6) {
  for (let i = 0; i < tries; i++) {
    const r = await fn();
    if (r.ok) return r;
    await new Promise((res) => setTimeout(res, 700 + i * 500));
  }
  return { ok: false, err: 'give up' };
}

const fd = fs.openSync(out, 'a+');
let done = 0;
let failed = 0;
const totalChunks = Math.ceil(total / chunkSize);
const t0 = Date.now();

for (let i = 0; i < totalChunks; i++) {
  if (parts.has(i)) {
    done++;
    continue;
  }
  const from = i * chunkSize;
  const to = Math.min(from + chunkSize - 1, total - 1);
  const size = to - from + 1;
  const r = i === 0 ? await withRetry(() => fetchHead(size)) : await withRetry(() => fetchRange(from, to));
  if (!r.ok) {
    failed++;
    console.error(`chunk ${i} 失败: ${r.err}`);
    continue;
  }
  fs.writeSync(fd, r.buf, 0, r.buf.length, from);
  parts.add(i);
  done++;
  if (done % 20 === 0) {
    saveParts();
    console.log(`进度 ${((done / totalChunks) * 100).toFixed(1)}% (${done}/${totalChunks}，失败 ${failed}，${((Date.now() - t0) / 1000).toFixed(0)}s)`);
  }
}
saveParts();
fs.closeSync(fd);
console.log(`完成：${done}/${totalChunks} 块，失败 ${failed}`);
if (failed === 0) console.log('文件大小', fs.statSync(out).size);

import fs from 'node:fs';

const f = 'deploy/start-forever.ps1';
let s = fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '');

const anchor = "'--no-autoupdate' `";
const replacement = "'--no-autoupdate', '--metrics', '127.0.0.1:0' `";
if (!s.includes(anchor)) {
  console.error('anchor missing');
  process.exit(1);
}
s = s.replace(anchor, replacement);
fs.writeFileSync(f, Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(s, 'utf8')]));
console.log('已给 cloudflared 加上随机 metrics 端口');

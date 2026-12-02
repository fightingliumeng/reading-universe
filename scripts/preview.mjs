import { createServer } from 'node:http';
import { open } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';

const port = Number(process.argv[2] ?? 8765);
if (!Number.isInteger(port) || port < 0 || port > 65535) {
  console.error('端口必须是 0–65535 之间的整数。');
  process.exit(1);
}

const reports = new Map([
  ['/personal', new URL('../output/personal/index.html', import.meta.url)],
  ['/demo', new URL('../output/demo/index.html', import.meta.url)],
]);

function message(response, code, text) {
  response.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8' });
  response.end(text);
}

const server = createServer(async (request, response) => {
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  response.setHeader('Referrer-Policy', 'no-referrer');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('X-Frame-Options', 'DENY');

  const host = request.headers.host;
  const localPort = server.address().port;
  if (host !== '127.0.0.1:' + localPort && host !== 'localhost:' + localPort) {
    return message(response, 403, '此预览仅供本机访问。');
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.setHeader('Allow', 'GET, HEAD');
    return message(response, 405, '仅支持 GET 和 HEAD。');
  }
  const route = request.url.split('?')[0];
  if (route === '/') {
    response.writeHead(302, { Location: '/personal' });
    response.end();
    return;
  }
  const report = reports.get(route);
  if (!report) return message(response, 404, '预览地址为 /personal 或 /demo。');

  let file;
  try {
    file = await open(report, 'r');
    const stats = await file.stat();
    response.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Length': stats.size,
    });
    if (request.method === 'HEAD') response.end();
    else await pipeline(file.createReadStream(), response);
  } catch (error) {
    if (response.headersSent) response.destroy();
    else if (error.code === 'ENOENT') message(response, 404, '报告尚未生成，请先运行 demo 或 sync。');
    else message(response, 500, '暂时无法读取本地报告。');
  } finally {
    await file?.close().catch(() => {});
  }
});

server.on('error', error => {
  console.error(error.code === 'EADDRINUSE' ? '端口已占用，可以指定其他端口，如 node scripts/preview.mjs 8766。' : '无法启动本地预览。');
  process.exitCode = 1;
});

server.listen(port, '127.0.0.1', () => {
  const base = 'http://127.0.0.1:' + server.address().port;
  console.log('真实报告  ' + base + '/personal');
  console.log('模拟报告  ' + base + '/demo');
});

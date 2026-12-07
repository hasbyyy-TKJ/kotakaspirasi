#!/usr/bin/env node
/* Minimal static server for Aspirasi Siswa SMK WIRASABA (zero dependencies). */
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || '127.0.0.1';
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8'
};

function candidateFor(urlPath) {
  let pathname;
  try { pathname = decodeURIComponent(urlPath.split('?')[0]); }
  catch (_err) { return null; }
  if (pathname === '/' || pathname === '') pathname = '/index.html';
  if (pathname.indexOf('\0') !== -1) return null;
  const resolved = path.resolve(ROOT, '.' + pathname);
  if (resolved !== ROOT && !resolved.startsWith(ROOT + path.sep)) return null;
  return resolved;
}

function sendFile(request, response, filePath) {
  fs.stat(filePath, (statError, stat) => {
    if (statError || !stat.isFile()) return sendIndex(request, response, 404);
    const ext = path.extname(filePath).toLowerCase();
    const headers = {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': stat.size,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Cache-Control': ext === '.html' || ext === '.webmanifest' ? 'no-cache' : 'public, max-age=3600'
    };
    response.writeHead(200, headers);
    if (request.method === 'HEAD') { response.end(); return; }
    const stream = fs.createReadStream(filePath);
    stream.on('error', () => { if (!response.headersSent) response.writeHead(500); response.end(); });
    stream.pipe(response);
  });
}

function sendIndex(request, response, status) {
  const filePath = path.join(ROOT, 'index.html');
  fs.readFile(filePath, (error, content) => {
    if (error) { response.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }); response.end('index.html tidak ditemukan.'); return; }
    response.writeHead(status || 200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Length': content.length,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-cache'
    });
    response.end(request.method === 'HEAD' ? undefined : content);
  });
}

const server = http.createServer((request, response) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Metode tidak diizinkan.');
    return;
  }
  if (request.url === '/healthz') {
    response.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
    response.end('ok');
    return;
  }
  const filePath = candidateFor(request.url || '/');
  if (!filePath) { response.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' }); response.end('Alamat tidak valid.'); return; }
  fs.stat(filePath, (error, stat) => {
    if (!error && stat.isFile()) { sendFile(request, response, filePath); return; }
    if (path.extname(filePath)) { response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); response.end('Halaman tidak ditemukan.'); return; }
    sendIndex(request, response, 200);
  });
});

server.listen(PORT, HOST, () => {
  console.log('Aspirasi Siswa SMK WIRASABA siap di http://' + HOST + ':' + PORT);
});

const fs = require('fs');
const path = require('path');

const FRIEND_TITLE = 'Положи ложечку мёда в мой горшочек 🍯';
const FRIEND_DESC =
  'Друг зовёт наполнить горшочек на Медовый Спас. За 3, 7 и 10 ложек — подарки от FitStars.';

function esc(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;');
}

function setById(html, id, attr, value) {
  const re = new RegExp(`(${attr}=")[^"]*("(?:[^>]*\\s)?id="${id}")`);
  if (re.test(html)) return html.replace(re, `$1${esc(value)}$2`);
  const re2 = new RegExp(`(id="${id}"[^>]*${attr}=")[^"]*(")`);
  return html.replace(re2, `$1${esc(value)}$2`);
}

module.exports = (req, res) => {
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'medoviy-spas.vercel.app';
  const proto = req.headers['x-forwarded-proto'] || 'https';
  const origin = `${proto}://${host}`;
  const qs = req.url && req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
  const pageUrl = `${origin}/${qs}`;
  const image = `${origin}/og-friend.png`;

  let html = fs.readFileSync(path.join(process.cwd(), 'index.html'), 'utf8');
  html = setById(html, 'canonical', 'href', `${origin}/`);
  html = setById(html, 'ogUrl', 'content', pageUrl);
  html = setById(html, 'ogTitle', 'content', FRIEND_TITLE);
  html = setById(html, 'ogDesc', 'content', FRIEND_DESC);
  html = setById(html, 'ogImage', 'content', image);
  html = setById(html, 'twTitle', 'content', FRIEND_TITLE);
  html = setById(html, 'twDesc', 'content', FRIEND_DESC);
  html = setById(html, 'twImage', 'content', image);

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
  res.status(200).send(html);
};

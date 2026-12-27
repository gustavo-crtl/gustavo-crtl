// Updates the "Latest posts" block in README.md from the blog's RSS feed.
// Any problem with the feed stops the script and leaves README.md as it was.
import { readFileSync, writeFileSync } from 'node:fs';

const FEED = 'https://gustavojuvencio.com/en/rss.xml';
const LIMIT = 3;
const README = new URL('../README.md', import.meta.url);

const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (s) => s
  .replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/, '$1')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&(amp|lt|gt|quot|apos);/g, (_, e) => entities[e])
  .trim();
const field = (item, tag) => decode(item.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`))?.[1] ?? '');

const res = await fetch(FEED, { signal: AbortSignal.timeout(20_000) });
if (!res.ok) throw new Error(`Feed answered ${res.status}`);
const xml = await res.text();

const posts = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)]
  .map(([, item]) => ({
    title: field(item, 'title').replace(/([\\[\]<>*_`])/g, '\\$1'),
    link: field(item, 'link'),
    date: new Date(field(item, 'pubDate')),
  }))
  .filter((p) => p.title && p.link.startsWith('https://gustavojuvencio.com/') && !Number.isNaN(p.date.valueOf()))
  .sort((a, b) => b.date - a.date)
  .slice(0, LIMIT);
if (!posts.length) throw new Error('No posts found in the feed');

const list = posts.map((p) => `- [${p.title}](${p.link}) · ${p.date.toISOString().slice(0, 10)}`).join('\n');
const readme = readFileSync(README, 'utf8');
const block = /(<!-- posts:start -->)[\s\S]*?(<!-- posts:end -->)/;
if (!block.test(readme)) throw new Error('Markers not found in README.md');
const next = readme.replace(block, (_, start, end) => `${start}\n${list}\n${end}`);
if (next !== readme) writeFileSync(README, next);
console.log(next === readme ? 'No change' : `Updated:\n${list}`);

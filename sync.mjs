import { mkdir, writeFile } from 'node:fs/promises';

const source = 'https://www.stjamesacademy.co.uk';
const formatter = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/London', dateStyle: 'short', timeStyle: 'medium',
});
const escape = value => value.replaceAll('\\', '\\\\').replace(/\r?\n/g, '\\n')
  .replaceAll(',', '\\,').replaceAll(';', '\\;');

function utc(local) {
  const baseline = Date.parse(local.replace(' ', 'T') + 'Z');
  let time = baseline;
  for (let i = 0; i < 3; i++) {
    time += baseline - Date.parse(formatter.format(time).replace(' ', 'T') + 'Z');
  }
  return new Date(time).toISOString().replace(/[-:]|\.\d{3}/g, '');
}

function nextDay(date) {
  return new Date(Date.parse(date + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10);
}

function fold(line) {
  const parts = [''];
  let bytes = 0;
  for (const character of line) {
    const size = Buffer.byteLength(character);
    if (bytes + size > 75) {
      parts.push(' ');
      bytes = 1;
    }
    parts[parts.length - 1] += character;
    bytes += size;
  }
  return parts.join('\r\n');
}

function groups(tag) {
  if (tag === '') return 1;
  if (tag === 'customstaff') return 0;
  const match = tag.match(/^(?:custom([0-3])|multi_([0-3](?:_[0-3])*))$/);
  if (!match) throw new Error('Unknown school calendar category: ' + tag);
  const mask = (match[1] ?? match[2]).split('_').reduce((bits, index) => bits | (2 << index), 0);
  return mask === 30 ? 31 : mask;
}

export function parse(html, cutoff) {
  const match = html.match(/eventSources:\s*\[\s*\{\s*events:\s*(\[(?:\s*\{.*?\}\s*,?)*\s*\])/s);
  if (!match) throw new Error('School calendar data was not found.');
  const events = JSON.parse(match[1]);
  if (!events.length) throw new Error('School calendar unexpectedly returned no records.');
  const unique = new Map();
  const dateTime = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;
  for (const event of events) {
    const { title, url, start, end, className } = event;
    const id = typeof url === 'string' && url.match(/^\/event\/[^/]+\/(\d+)$/)?.[1];
    if (!id || typeof title !== 'string' || !dateTime.test(start) || (end != null && !dateTime.test(end))) {
      throw new Error('Unexpected school calendar event format.');
    }
    if ((end ?? start) < cutoff) continue;
    const mask = groups(className);
    const previous = unique.get(id);
    unique.set(id, { ...event, id, mask: mask | (previous?.mask ?? 0) });
  }
  return [...unique.values()].sort((a, b) => a.start.localeCompare(b.start));
}

export function calendar(events, mask, stamp) {
  const name = 'St James School Calendar';
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//School Calendar//St James//EN',
    'CALSCALE:GREGORIAN', 'X-WR-CALNAME:' + name, 'X-WR-TIMEZONE:Europe/London'];
  for (const { id, title, start, end, url, mask: eventMask } of events) {
    if (!(mask & eventMask)) continue;
    const allDay = start.endsWith('00:00:00') && (!end || /(?:00:00:00|23:59:59)$/.test(end));
    const date = start.slice(0, 10);
    const lastDate = end?.slice(0, 10) ?? date;
    lines.push('BEGIN:VEVENT', 'UID:' + id + '@stjamesacademy.co.uk', 'DTSTAMP:' + stamp,
      'SUMMARY:' + escape(title), 'URL:' + source + url);
    if (allDay) {
      const exclusive = end?.endsWith('00:00:00') && lastDate > date ? lastDate : nextDay(lastDate);
      lines.push('DTSTART;VALUE=DATE:' + date.replaceAll('-', ''),
        'DTEND;VALUE=DATE:' + exclusive.replaceAll('-', ''));
    } else {
      lines.push('DTSTART:' + utc(start));
      if (end && end > start) lines.push('DTEND:' + utc(end));
    }
    lines.push('END:VEVENT');
  }
  return lines.map(fold).concat('END:VCALENDAR', '').join('\r\n');
}

export async function sync(html) {
  const now = new Date();
  const cutoff = new Date(now.getTime() - 120 * 86400000).toISOString().slice(0, 10);
  const events = parse(html, cutoff);
  const stamp = now.toISOString().replace(/[-:]|\.\d{3}/g, '');
  await mkdir('public/feeds', { recursive: true });
  for (let mask = 1; mask < 32; mask++) {
    await writeFile('public/feeds/' + mask + '.ics', calendar(events, mask, stamp));
  }
  console.log('Generated 31 feeds from ' + events.length + ' recent or upcoming events.');
}

if (import.meta.main) {
  const response = await fetch(source + '/events', { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error('School website returned HTTP ' + response.status);
  await sync(await response.text());
}

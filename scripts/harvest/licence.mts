import { readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { Licence } from '../../cli/catalog/card.mts';

export const permissive = new Set<string>([Licence.MIT, Licence.APACHE]);

const normalize = (text: string) => text.trim().replace(/\s+/gu, ' ');
const apache = normalize(
  readFileSync(new URL('../../docs/Apache-2.0.txt', import.meta.url), 'utf8'),
);
const mit = normalize(readFileSync(new URL('../../LICENSE', import.meta.url), 'utf8'));
const grant = mit.slice(mit.indexOf('Permission is hereby granted'));

export function classify(text: string): string | null {
  const body = normalize(text);
  if (body === apache) return Licence.APACHE;
  if (!body.startsWith('MIT')) return null;
  // Only the copyright year and holder vary. Reject extra lines in this
  // field as well as changes before, within or after the permission grant.
  const prefix = text
    .trim()
    .match(
      /^MIT\s+License\s+Copyright[ \t]+(?:\(c\)[ \t]+)?\d{4}(?:-\d{4})?[ \t]+([^\r\n]+?)\s+Permission is hereby granted/u,
    );
  const holder = prefix?.[1] ?? '';
  if (
    !/^[\p{L}\p{N}][\p{L}\p{N} .,'&_-]{0,119}$/u.test(holder) ||
    /\b(?:only|restrict\w*|non-?commercial|redistribut\w*|evaluation|condition\w*|except|prohibit\w*)\b/i.test(
      holder,
    )
  ) {
    return Licence.CUSTOM;
  }
  return body.slice(body.indexOf('Permission is hereby granted')) === grant
    ? Licence.MIT
    : Licence.CUSTOM;
}

export function licenceFile(path: string) {
  return /^(?:licen[cs]e|copying)(?:\.[\w.-]+)?$/i.test(path);
}

export function directoryLicences(entries: { path: string }[], read: (path: string) => string) {
  const licences = new Map<string, string | null>();
  for (const { path } of entries) {
    if (!licenceFile(posix.basename(path))) continue;
    const folder = posix.dirname(path);
    licences.set(folder, licences.has(folder) ? null : classify(read(path)));
  }
  return (path: string) => {
    let folder = posix.dirname(path);
    while (folder !== '.' && !licences.has(folder)) folder = posix.dirname(folder);
    return licences.get(folder) ?? null;
  };
}

export function fileLicence(body: string, fallback: string | null) {
  const tags = [...body.matchAll(/SPDX-License-Identifier:[ \t]*([^\r\n]*)/g)];
  if (tags.length === 0) return fallback;
  return tags.length === 1 && tags[0][1].trim() === fallback ? fallback : Licence.CUSTOM;
}

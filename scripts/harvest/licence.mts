/**
 * Decides which licence covers a harvested file, and whether that licence permits copying.
 * @module
 */

import { readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { Licence } from '../../cli/catalog/card.mts';

const PERMISSIVE = new Set<string>([Licence.MIT, Licence.APACHE]);

const GRANT_START = 'Permission is hereby granted';
const mitHeader =
  /^MIT\s+License\s+Copyright[ \t]+(?:\(c\)[ \t]+)?\d{4}(?:-\d{4})?[ \t]+([^\r\n]+?)\s+Permission is hereby granted/u;
const plainHolder = /^[\p{L}\p{N}][\p{L}\p{N} .,'&_-]{0,119}$/u;
const restriction =
  /\b(?:only|restrict\w*|non-?commercial|redistribut\w*|evaluation|condition\w*|except|prohibit\w*)\b/i;

const apache = normalize(
  readFileSync(new URL('../../docs/Apache-2.0.txt', import.meta.url), 'utf8'),
);
const mit = normalize(readFileSync(new URL('../../LICENSE', import.meta.url), 'utf8'));
const mitGrant = mit.slice(mit.indexOf(GRANT_START));

export function isPermissive(licence: string | null): boolean {
  return licence !== null && PERMISSIVE.has(licence);
}

export function classify(text: string): Licence | null {
  const body = normalize(text);
  if (body === apache) return Licence.APACHE;
  if (!body.startsWith('MIT')) return null;

  // Only the copyright year and holder vary. Reject extra lines in this
  // field as well as changes before, within or after the permission grant.
  const holder = mitHeader.exec(text.trim())?.[1] ?? '';
  if (!plainHolder.test(holder) || restriction.test(holder)) return Licence.CUSTOM;

  const grant = body.slice(body.indexOf(GRANT_START));
  return grant === mitGrant ? Licence.MIT : Licence.CUSTOM;
}

function normalize(text: string) {
  return text.trim().replace(/\s+/gu, ' ');
}

export function isLicenceFile(name: string): boolean {
  return /^(?:licen[cs]e|copying)(?:\.[\w.-]+)?$/i.test(name);
}

export function directoryLicences<Entry extends { path: string }>(
  entries: Entry[],
  read: (entry: Entry) => string,
) {
  const licences = new Map<string, Licence | null>();
  for (const entry of entries) {
    if (!isLicenceFile(posix.basename(entry.path))) continue;
    const folder = posix.dirname(entry.path);
    licences.set(folder, licences.has(folder) ? null : classify(read(entry)));
  }

  return (path: string) => {
    let folder = posix.dirname(path);
    while (folder !== '.' && !licences.has(folder)) {
      folder = posix.dirname(folder);
    }
    return licences.get(folder) ?? null;
  };
}

export function fileLicence(body: string, fallback: string | null) {
  const tags = [...body.matchAll(/SPDX-License-Identifier:[ \t]*([^\r\n]*)/g)];
  if (tags.length === 0) return fallback;
  return tags.length === 1 && tags[0][1].trim() === fallback ? fallback : Licence.CUSTOM;
}

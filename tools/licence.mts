export const permissive = new Set(["MIT", "Apache-2.0", "ISC", "BSD-2-Clause", "BSD-3-Clause", "Unlicense", "CC0-1.0"]);

export function classify(text: string): string | null {
  const body = text.trim().replace(/\s+/g, " ");
  if (/^Apache License Version 2\.0, January 2004/.test(body)) return "Apache-2.0";
  if (/^MIT License Copyright /.test(body) && body.includes("Permission is hereby granted") &&
      body.endsWith("SOFTWARE.")) return "MIT";
  if (body.startsWith("MIT")) return "custom";
  if (body.startsWith("GNU GENERAL PUBLIC LICENSE Version 3")) return "GPL-3.0";
  if (body.startsWith("GNU AFFERO GENERAL PUBLIC LICENSE Version 3")) return "AGPL-3.0";
  if (body.startsWith("GNU LESSER GENERAL PUBLIC LICENSE Version 2.1")) return "LGPL-2.1";
  return null;
}

export function licenceFile(path: string) {
  return /^(?:licen[cs]e|copying)(?:\.[\w.-]+)?$/i.test(path);
}

export function fileLicence(body: string, fallback: string | null) {
  const tags = [...body.matchAll(/SPDX-License-Identifier:\s*([^\n]+)/g)];
  if (!tags.length) return fallback;
  const licence = tags[0][1].trim();
  return tags.length === 1 && /^[\w.+-]+$/.test(licence) ? licence : "custom";
}

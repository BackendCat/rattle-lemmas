/**
 * Renders the architecture diagrams to light and dark SVGs, or checks that the committed SVGs
 * are up to date.
 *
 * Every `docs/architecture/diagrams/<view>.puml` becomes `img/light/<view>.svg` and
 * `img/dark/<view>.svg` beside it. Files that start with `_` are includes.
 *
 * Needs Java 11 or newer on `PATH`. The PlantUML jar and the DejaVu Sans fonts are pinned by
 * version and SHA-256 and cached outside Git, in `$RATTLE_LEMMAS_PLANTUML_CACHE` or
 * `~/.cache/rattle-lemmas-plantuml`. Layout uses Smetana, the Graphviz port inside the jar, and
 * the pinned fonts, so the SVGs depend on the pins only and `--check` is exact on any machine.
 * `npm run ci` leaves this check out, because it has to run without Java.
 *
 * - Without a flag it downloads what is not cached and writes the SVGs. Behind a proxy, set
 *   `NODE_USE_ENV_PROXY=1` beside `HTTPS_PROXY`.
 * - `--check` writes and downloads nothing. It fails when a committed SVG differs from its
 *   source, is missing, or has no source.
 *
 * Exits with 1 when an SVG is out of date or a diagram does not render, and with 2 on an unknown
 * argument or an unusable toolchain.
 *
 * @example
 * ```sh
 * npm run docs:diagrams
 * npm run check:diagrams
 * ```
 * @module
 */

import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { ROOT } from '../../cli/paths.mts';

/** A new release can change every SVG. */
const PLANTUML_VERSION = '1.2026.10';
const PLANTUML_SHA256 = 'e9bc9e6b2eb715e8c0c929f3dcb5fc1923be13f37599b09c293c66d354e88686';

/** The fonts whose metrics the layout is measured with. */
const DEJAVU_VERSION = '2.37.3';
const DEJAVU_SHA256: Readonly<Record<string, string>> = {
  'DejaVuSans.ttf': '7da195a74c55bef988d0d48f9508bd5d849425c1770dba5d7bfc6ce9ed848954',
  'DejaVuSans-Bold.ttf': 'e6476c1b80502924294eed40894c5b18e06c181444ca953e5334262df9c27724',
  'DejaVuSans-Oblique.ttf': '4af75fa16ee6d3ad43e1ecec41862c24954af26a55c6bb1ebb27bd486a50f5f4',
  'DejaVuSans-BoldOblique.ttf': 'eb436dca0c2594b73d8b603b892e374fdfd8d885d25ffb4f18df4c4c0b49e50f',
};

const DOWNLOAD_TIMEOUT_MS = 120_000;

/** Rendered themes; each has its own directory under `img/`. */
const Theme = { LIGHT: 'light', DARK: 'dark' } as const;
type Theme = (typeof Theme)[keyof typeof Theme];

/** PlantUML flags of each theme; `THEME=dark` selects the dark colors in `_style.puml`. */
const THEME_FLAGS: Readonly<Record<Theme, readonly string[]>> = {
  [Theme.LIGHT]: [],
  [Theme.DARK]: ['-darkmode', '-DTHEME=dark'],
};

/**
 * Environment variables that Java reads as extra options. They are removed before rendering,
 * because `_JAVA_OPTIONS` can scale fonts and shift the layout.
 */
const JAVA_OPTION_VARIABLES = ['_JAVA_OPTIONS', 'JAVA_TOOL_OPTIONS', 'JDK_JAVA_OPTIONS'];

const RENDERED_FONT = `font-family="'DejaVu Sans'"`;

/** Viewers without DejaVu Sans fall back to Verdana, whose widths are the closest. */
const FONT_WITH_FALLBACK = `font-family="'DejaVu Sans', Verdana, sans-serif"`;

const USAGE = 'Usage: tsx scripts/docs/diagrams.mts [--check]';
const RENDER_COMMAND = 'npm run docs:diagrams';

interface Toolchain {
  jar: string;
  fontDirectory: string;
}

/** Rendered SVG text by path relative to the diagrams directory (`img/<theme>/<view>.svg`). */
type SvgSet = ReadonlyMap<string, string>;

const run = promisify(execFile);

/** The `.puml` sources. The SVGs go to `img/` below them. */
const diagramsDirectory = join(ROOT, 'docs/architecture/diagrams');

const cacheDirectory =
  process.env.RATTLE_LEMMAS_PLANTUML_CACHE ?? join(homedir(), '.cache/rattle-lemmas-plantuml');

const toolchain: Toolchain = {
  jar: join(cacheDirectory, `plantuml-${PLANTUML_VERSION}.jar`),
  fontDirectory: join(cacheDirectory, `dejavu-${DEJAVU_VERSION}`),
};

const args = process.argv.slice(2);
const unknownArgs = args.filter((arg) => arg !== '--check');
if (unknownArgs.length > 0) {
  process.stderr.write(`Unknown argument: ${unknownArgs.join(' ')}\n${USAGE}\n`);
  process.exit(2);
}

const checkOnly = args.includes('--check');

/** Diagram names: the `.puml` files that are not includes, sorted. */
const views = readdirSync(diagramsDirectory)
  .filter((name) => name.endsWith('.puml') && !name.startsWith('_'))
  .map((name) => name.slice(0, -'.puml'.length))
  .sort();

await assertJava().catch(exitWith(2));
if (checkOnly) {
  assertCached();
} else {
  await downloadToolchain().catch(exitWith(2));
}

const rendered = await renderAll().catch(exitWith(1));

if (checkOnly) {
  const problems = compareWithCommitted(rendered);
  if (problems.length > 0) {
    process.stderr.write(`${problems.join('\n')}\nRun ${RENDER_COMMAND} and commit the SVGs.\n`);
    process.exit(1);
  }
  process.stdout.write(`${views.length} diagrams up to date, light and dark.\n`);
} else {
  for (const [path, svg] of rendered) {
    const file = join(diagramsDirectory, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, svg);
  }
  process.stdout.write(`Rendered ${views.length} diagrams, light and dark.\n`);
}

async function assertJava(): Promise<void> {
  await run('java', ['-version']).catch((error: unknown) => {
    throw new Error('java does not run: PlantUML needs Java 11 or newer on PATH', {
      cause: error,
    });
  });
}

function pinnedFiles(): { url: string; sha256: string; path: string }[] {
  return [
    {
      url: `https://github.com/plantuml/plantuml/releases/download/v${PLANTUML_VERSION}/plantuml-${PLANTUML_VERSION}.jar`,
      sha256: PLANTUML_SHA256,
      path: toolchain.jar,
    },
    ...Object.entries(DEJAVU_SHA256).map(([name, sha256]) => ({
      url: `https://cdn.jsdelivr.net/npm/dejavu-fonts-ttf@${DEJAVU_VERSION}/ttf/${name}`,
      sha256,
      path: join(toolchain.fontDirectory, name),
    })),
  ];
}

function isCached(file: { sha256: string; path: string }): boolean {
  return existsSync(file.path) && sha256Of(readFileSync(file.path)) === file.sha256;
}

/** Exits with code 2, naming the files and the command that fetches them, unless all are cached. */
function assertCached(): void {
  const missing = pinnedFiles().filter((file) => !isCached(file));
  if (missing.length === 0) return;
  exitWith(2)(
    new Error(
      `PlantUML ${PLANTUML_VERSION} and DejaVu ${DEJAVU_VERSION} are not cached in ${cacheDirectory} ` +
        `(missing or changed: ${missing.map((file) => file.path).join(', ')}). ` +
        `Run ${RENDER_COMMAND} once to download them.`,
    ),
  );
}

/**
 * Downloads every pinned file missing from the cache. Each file is checked against its pin
 * and written under a `.part` name first, so that an interrupted download never looks cached.
 */
async function downloadToolchain(): Promise<void> {
  await Promise.all(
    pinnedFiles()
      .filter((file) => !isCached(file))
      .map(async ({ url, sha256, path }) => {
        const response = await fetch(url, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) });
        if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);

        const bytes = new Uint8Array(await response.arrayBuffer());
        const actual = sha256Of(bytes);
        if (actual !== sha256) {
          throw new Error(`${url}: SHA-256 is ${actual}, the pin says ${sha256}`);
        }

        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(`${path}.part`, bytes);
        renameSync(`${path}.part`, path);
      }),
  );
}

function sha256Of(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

/**
 * Renders every view in both themes in a temporary directory and returns the SVGs,
 * with the font attribute replaced by {@link FONT_WITH_FALLBACK}.
 */
async function renderAll(): Promise<SvgSet> {
  const workDirectory = mkdtempSync(join(tmpdir(), 'rattle-lemmas-diagrams-'));
  try {
    const themes = Object.values(Theme);
    await Promise.all(themes.map((theme) => renderTheme(theme, join(workDirectory, theme))));
    return new Map(
      themes.flatMap((theme) =>
        views.map((view): [string, string] => {
          const output = join(workDirectory, theme, `${view}.svg`);
          if (!existsSync(output)) {
            throw new Error(`${view}.puml produced no SVG: its @startuml name must be "${view}"`);
          }
          const svg = readFileSync(output, 'utf8').replaceAll(RENDERED_FONT, FONT_WITH_FALLBACK);
          return [`img/${theme}/${view}.svg`, svg];
        }),
      ),
    );
  } finally {
    rmSync(workDirectory, { recursive: true, force: true });
  }
}

/**
 * Renders every view in one theme into a directory, with {@link JAVA_OPTION_VARIABLES} removed
 * from the environment.
 */
async function renderTheme(theme: Theme, outputDirectory: string): Promise<void> {
  const environment = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !JAVA_OPTION_VARIABLES.includes(name)),
  );
  // On Linux Java can reuse a cached system face even with a pinned font path.
  // Give each process a fresh font cache and expose only the four checked faces.
  if (process.platform === 'linux') {
    mkdirSync(outputDirectory);
    environment.FONTCONFIG_FILE = join(outputDirectory, 'fonts.conf');
    const escapePath = (path: string) =>
      resolve(path).replaceAll('&', '&amp;').replaceAll('<', '&lt;');
    writeFileSync(
      environment.FONTCONFIG_FILE,
      `<fontconfig><dir>${escapePath(toolchain.fontDirectory)}</dir>` +
        `<cachedir>${escapePath(outputDirectory)}</cachedir></fontconfig>`,
    );
  }
  const javaArgs = [
    `-Duser.home=${outputDirectory}`,
    '-Djava.awt.headless=true',
    '-Dfile.encoding=UTF-8',
    `-Dsun.java2d.fontpath=${toolchain.fontDirectory}`,
    '-jar',
    toolchain.jar,
    '-tsvg',
    '-nometadata',
    '-failfast2',
    ...THEME_FLAGS[theme],
    '-o',
    outputDirectory,
    ...views.map((view) => join(diagramsDirectory, `${view}.puml`)),
  ];
  try {
    await run('java', javaArgs, { env: environment });
  } catch (error) {
    const { stdout = '', stderr = '' } = error as { stdout?: string; stderr?: string };
    throw new Error(`PlantUML failed on the ${theme} theme:\n${stdout}${stderr}`.trim(), {
      cause: error,
    });
  }
}

/**
 * Returns the problems of the committed SVGs: stale, missing, or with no `.puml` that renders them.
 */
function compareWithCommitted(rendered: SvgSet): string[] {
  const stale = [...rendered].flatMap(([path, svg]) => {
    const file = join(diagramsDirectory, path);
    if (!existsSync(file)) return [`${path}: missing`];
    return readFileSync(file, 'utf8') === svg ? [] : [`${path}: differs from its .puml`];
  });
  const orphans = Object.values(Theme).flatMap((theme) => {
    const directory = join(diagramsDirectory, 'img', theme);
    if (!existsSync(directory)) return [];
    return readdirSync(directory)
      .filter((name) => name.endsWith('.svg') && !rendered.has(`img/${theme}/${name}`))
      .map((name) => `img/${theme}/${name}: no .puml renders it`);
  });
  return [...stale, ...orphans];
}

function exitWith(code: number): (error: unknown) => never {
  return (error) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(code);
  };
}

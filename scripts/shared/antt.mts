/**
 * Runs the pinned AnTT checker and decides what its reports establish.
 * @module
 */

import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CHECKOUT, ROOT } from '../../cli/paths.mts';

/** The checker built in the pinned checkout. */
export const ANTT = join(CHECKOUT, 'antt/target/release/antt');

const STD = join(CHECKOUT, 'antt/lib');

/** The mounts of a project outside the checkout that uses the standard library. */
export const STANDARD_MOUNTS = { std: STD, native: join(STD, 'native') };

export const REPORT_BUFFER = 128 << 20;

export const Verdict = { ACCEPTED: 'accepted', WITH_AXIOMS: 'accepted:with-axioms' } as const;

export interface Report {
  verdict: string;
  exit_status: number;
  trust: { assumed: string[]; on_trust_by_module: unknown[] };
  sums: { not_admitted: number; files_that_are_no_modules: number; libraries_unchecked: number };
  modules: ReportModule[];
  declared: Record<string, string[]>;
}

export interface ReportModule {
  name: string;
  verdict: string;
  kernel_checked: boolean;
  counts: { axioms: number; with_holes: number; admitted_by_signature: number };
  leads_to: string[];
  rests_on?: string[];
  declaration_reports: ReportDeclaration[];
}

interface ReportDeclaration {
  name: string;
  status: string;
  errors: ReportError[];
}

interface ReportError {
  /** Set for an import that names something its module does not have. */
  import_refused?: { module: string; name: string };
}

export function requireAccepted(report: Report) {
  const { sums, trust } = report;
  if (
    report.verdict !== Verdict.ACCEPTED ||
    report.exit_status !== 0 ||
    sums.not_admitted !== 0 ||
    sums.files_that_are_no_modules !== 0 ||
    sums.libraries_unchecked !== 0 ||
    trust.assumed.length > 0 ||
    trust.on_trust_by_module.length > 0 ||
    report.modules.length === 0
  ) {
    throw new Error('AnTT report did not establish acceptance');
  }

  for (const { name, kernel_checked, counts } of report.modules) {
    if (
      !kernel_checked ||
      counts.axioms !== 0 ||
      counts.with_holes !== 0 ||
      counts.admitted_by_signature !== 0
    ) {
      throw new Error(`Unchecked module, axiom or hole in ${name}`);
    }
  }

  return report.declared;
}

/** Whether a module is proved, possibly from axioms, which the caller has to judge. */
export function isSound({ verdict, kernel_checked, counts }: ReportModule): boolean {
  return (
    isAccepted(verdict) &&
    kernel_checked &&
    counts.with_holes === 0 &&
    counts.admitted_by_signature === 0
  );
}

export function isAccepted(verdict: string): boolean {
  return verdict === Verdict.ACCEPTED || verdict === Verdict.WITH_AXIOMS;
}

/** Reports on a project. Exit codes 1 and 2 mean refused modules, which the report lists. */
export function runReport(cwd: string, ...options: string[]) {
  const { error, status, stdout, stderr } = spawnSync(ANTT, ['report', ...options, 'src'], {
    cwd,
    encoding: 'utf8',
    maxBuffer: REPORT_BUFFER,
  });
  if (error || !stdout || ![0, 1, 2].includes(status ?? -1)) {
    throw error ?? new Error(`AnTT report failed in ${cwd}: ${stderr}`);
  }

  const report: Report = JSON.parse(stdout);
  return { report, status, stderr };
}

export function checkLibrary(cwd = ROOT) {
  check(cwd);
  const json = execFileSync(ANTT, ['report', '--declared', '--no-cache', 'src'], {
    cwd,
    encoding: 'utf8',
    maxBuffer: REPORT_BUFFER,
  });
  const report: Report = JSON.parse(json);
  const declarations = requireAccepted(report);
  console.log('antt report:', report.verdict, 'with no holes or axioms');
  return declarations;
}

/** A successful project check alone does not establish public visibility. */
export function checkImports(imports: string[], library = ROOT) {
  const directory = mkdtempSync(join(tmpdir(), 'rattle-lemmas-'));
  try {
    const project = {
      name: 'consumer',
      mounts: { rattle_lemmas: library },
      'native-extensions': ['nat'],
    };
    writeFileSync(join(directory, 'antt-project.json'), JSON.stringify(project));
    mkdirSync(join(directory, 'src'));
    writeFileSync(join(directory, 'src/Lib.antt'), `${imports.join('\n')}\n`);
    check(directory);
  } finally {
    rmSync(directory, { recursive: true });
  }
}

function check(cwd: string) {
  execFileSync(ANTT, ['check', '--no-cache', 'src'], {
    cwd,
    stdio: ['ignore', 'inherit', 'inherit'],
  });
}

import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CHECKOUT, ROOT } from '../../cli/paths.mts';

interface Report {
  verdict: string;
  exit_status: number;
  trust: { assumed: unknown[]; on_trust_by_module: unknown[] };
  sums: { not_admitted: number; files_that_are_no_modules: number; libraries_unchecked: number };
  modules: {
    name: string;
    kernel_checked: boolean;
    counts: { axioms: number; with_holes: number; admitted_by_signature: number };
  }[];
  declared: Record<string, string[]>;
}

export function requireAccepted(report: Report) {
  const { sums, trust } = report;
  if (
    report.verdict !== 'accepted' ||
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

const antt = join(CHECKOUT, 'antt/target/release/antt');

function check(cwd: string) {
  execFileSync(antt, ['check', '--no-cache', 'src'], {
    cwd,
    stdio: ['ignore', 'inherit', 'inherit'],
  });
}

export function checkLibrary(cwd = ROOT) {
  check(cwd);
  const json = execFileSync(antt, ['report', '--declared', '--no-cache', 'src'], {
    cwd,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  });
  const report: Report = JSON.parse(json);
  const declarations = requireAccepted(report);
  console.log('antt report:', report.verdict, 'with no holes or axioms');
  return declarations;
}

// A successful project check alone does not establish public visibility.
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

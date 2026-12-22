import { checkDocs } from "./doc-commands.mts";
import assert from "node:assert/strict";
import { exec } from "node:child_process";
import { once } from "node:events";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { checkout, readJson } from "./paths.mts";

type Run = (command: string, status?: number) => Promise<string>;

// Only the two plain-text replies supply directions. No JSON CLI, index,
// setup defaults, or additional AnTT input is available to this reader.
async function follow(cwd: string, run: Run, query: string, expect: RegExp, status: number | "miss" = 0) {
  const reply = await run("npx -y rattle-lemmas " + query, status === "miss" ? 1 : status);
  if (status === "miss") {
    assert.match(reply, expect);
    assert.doesNotMatch(reply, /rattle-lemmas find|npx |antt check/);
    return;
  }
  const find = status ? await run(capture(reply, /npx -y rattle-lemmas find .*$/m)) : reply;
  const show = await run(capture(find, /^(?:Project settings|Related proof): (.+)$/m, 1));
  assert.match(reply + find + show, expect);
  if (find.includes("Needs module parameters")) assert.doesNotMatch(find, /^mod /m);
  const check = capture(find, /antt check.*$/m);
  assert.equal(check, "antt check src");
  const steps = capture(show, /\n\n((?:npm install .*?\n)?git clone .+?(?:\nnpx .+)?)\nMerge into /, 1);
  for (const command of steps.split("\n")) await run(command);
  const merge = show.match(/^Merge into (\S+)\n(\{[\s\S]*?^\})/m);
  assert.ok(merge, show);
  const files = [...show.matchAll(/^(?:Save|Or save) as (\S+) in project (\S+)\n([\s\S]*?)\n\n(?=Needs |Or save |npm |git )/gm)];
  assert.ok(files.length, show);
  for (const [, path, name, text] of files) {
    const file = join(cwd, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text + "\n");
    writeFileSync(join(cwd, merge[1]), JSON.stringify({ name, ...JSON.parse(merge[2]) }));
    await run(check);
  }
}

function capture(text: string, pattern: RegExp, group = 0) {
  const match = text.match(pattern);
  assert.ok(match, text);
  return match[group];
}

const cases = [
  ["find family.17", /Needs module parameters .*[\s\S]*Witness .*apenugon\/rattle-seeds.*#L326/],
  ["find solver_examples.Casts.nat-sub", /from solver.Field use CharZero/],
  ["find tactic.order", /tactic\.order +tactic/],
  ["find native.List.length-reverse", /from native.List use length-reverse/],
  ["find did_open", /Needs Rattle.std.types from a Rattle crate/],
  ["find pow-rem", /from rattle_lemmas.Nat use pow-rem/],
  ["find family.167", /Checked application[\s\S]*bit_and-two-pow-sub-one 4 x/],
  ["find family.70", /Premises or types differ[\s\S]*tactic\.eight +tactic/],
  ["show rattle_lemmas.Bits.fewer_zeros", /mod-two-pow_of_le/, 2],
  ["find --as uses native.List.drop-drop", /npx -y rattle-lemmas find --as name -- native.List.drop-drop/, 1],
  ["find '(a b : Nat) -> b < a -> a < b'", /Nothing in the index/, "miss"],
] as const;

// Provide only the prerequisites and local mirrors of the two transports.
// npm can install the unpublished version, and git clones the actual pin.
export async function literalConsumers(installed: string, archive: string) {
  const bytes = readFileSync(join(installed, archive));
  const pkg = readJson<{ name: string; version: string }>(join(installed, "node_modules/rattle-lemmas/package.json"));
  const home = mkdtempSync(join(tmpdir(), "literal-"));
  const server = createServer((req, res) => {
    if (req.url === "/" + archive) return res.end(bytes);
    if (req.url !== "/" + pkg.name) return res.writeHead(404).end();
    const dist = { tarball: "http://" + req.headers.host + "/" + archive };
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ name: pkg.name, versions: { [pkg.version]: { ...pkg, dist } }, "dist-tags": { latest: pkg.version } }));
  });
  try {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    writeFileSync(join(home, ".npmrc"), "registry=http://127.0.0.1:" + address.port + "/\naudit=false\nfund=false\n");
    writeFileSync(join(home, ".gitconfig"), '[url "' + pathToFileURL(realpathSync(checkout)).href +
      '"]\n  insteadOf = https://github.com/anthropics/rattle.git\n');
    const ordinary = process.env.PATH!.split(delimiter).filter(path => !path.endsWith("node_modules/.bin"));
    const env = { HOME: home, TMPDIR: tmpdir(), PATH: [join(checkout, "antt/target/release"), ...ordinary].join(delimiter) };
    async function project<T>(check: (cwd: string, run: Run) => Promise<T>) {
      const cwd = mkdtempSync(join(home, "project-"));
      try {
        cpSync(installed, cwd, { recursive: true, verbatimSymlinks: true });
        const run: Run = (command, status = 0) => new Promise((resolve, reject) => {
          exec(command, { cwd, env }, (error, stdout, stderr) => {
            if ((error ? error.code : 0) !== status) reject(new Error(command + "\n" + stdout + stderr));
            else resolve(status === 2 ? stderr : stdout);
          });
        });
        await run("! command -v rattle-lemmas");
        return await check(cwd, run);
      } finally {
        rmSync(cwd, { recursive: true, force: true });
      }
    }
    const docs = await project((cwd, run) => checkDocs(cwd, env, run));
    for (const [query, expect, status] of cases) {
      await project((cwd, run) => follow(cwd, run, query, expect, status));
      console.log("Followed printed directions:", query);
    }
    return docs;
  } finally {
    server.close();
    rmSync(home, { recursive: true, force: true });
  }
}

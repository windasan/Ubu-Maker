import ts from 'typescript';
import assert from 'node:assert/strict';
import path from 'node:path';

// Prove that frontend checks consume the shared server contract and reject typos
// and credential fields, instead of just running tsc over unchecked JavaScript.
const config = ts.readConfigFile('tsconfig.frontend.json', ts.sys.readFile);
const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, process.cwd());
const filename = path.resolve('tests/frontend-contract.fixture.ts');
const source = `import type {Member} from '../types/frontend';
  declare const member: Member;
  member.capss;
  member.password;
  member.email;
  member.organization.divison;`;
const host = ts.createCompilerHost(parsed.options);
const original = host.getSourceFile.bind(host);
host.getSourceFile = (name, ...args) =>
  path.resolve(name) === filename
    ? ts.createSourceFile(name, source, ts.ScriptTarget.ES2022, true)
    : original(name, ...args);
const program = ts.createProgram([filename], parsed.options, host);
const diagnostics = ts.getPreEmitDiagnostics(program);
assert.equal(diagnostics.length, 4, ts.formatDiagnosticsWithColorAndContext(diagnostics, host));
assert(diagnostics.every(diagnostic => [2339, 2551].includes(diagnostic.code)));
console.log(
  'PASS browser member contract detects misspelled fields and excludes stored credentials',
);

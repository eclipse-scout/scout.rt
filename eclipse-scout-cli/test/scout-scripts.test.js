/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * AI Disclosure: This file was partially AI-generated.
 * The AI-generated portions are made available under CC0-1.0
 * and not subject to the project's licence.
 *
 * SPDX-License-Identifier: EPL-2.0 and CC0-1.0
 */
const {describe, it} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawnSync} = require('node:child_process');

const SCOUT_SCRIPTS = path.join(__dirname, '..', 'bin', 'scout-scripts.js');

describe('scout-scripts', () => {
  it('fails for an unknown script', () => {
    const result = spawnSync(process.execPath, [SCOUT_SCRIPTS, 'unknown-script'], {encoding: 'utf-8'});
    assert.equal(result.status, 1);
    assert.match(result.stdout, /Unknown script "unknown-script"/);
  });

  it('builds with a webpack config file exporting a config object', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scout-scripts-'));
    try {
      fs.writeFileSync(path.join(dir, 'index.js'), 'console.log("built");');
      fs.writeFileSync(path.join(dir, 'webpack.config.js'), 'module.exports = {entry: \'./index.js\', output: {path: __dirname + \'/out\', filename: \'bundle.js\'}};');
      const result = spawnSync(process.execPath, [SCOUT_SCRIPTS, 'build:dev'], {cwd: dir, encoding: 'utf-8'});
      assert.equal(result.status, 0, result.stderr);
      assert.ok(fs.existsSync(path.join(dir, 'out', 'bundle.js')));
    } finally {
      fs.rmSync(dir, {recursive: true, force: true});
    }
  });

  it('passes the typeCheck argument only to the default run if multiple builds are run', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scout-scripts-'));
    try {
      fs.writeFileSync(path.join(dir, 'webpack.config.js'), 'module.exports = (env, args) => { console.log(`typeCheck of ${args.run}: ${args.typeCheck}`); process.exit(args.run === \'testing\' ? 3 : 0); };');
      const result = spawnSync(process.execPath, [SCOUT_SCRIPTS, 'build:dev', '--run', 'default', 'testing', '--typeCheck', 'true', '--type-check=true', '--progress', 'false'], {cwd: dir, encoding: 'utf-8'});
      assert.equal(result.status, 3);
      assert.match(result.stdout, /typeCheck of default: true/);
      assert.match(result.stdout, /typeCheck of testing: undefined/);
      assert.match(result.stdout, /Starting testing build with args --progress false/);
    } finally {
      fs.rmSync(dir, {recursive: true, force: true});
    }
  });

  it('runs each build once if the runs are given with an equals sign', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scout-scripts-'));
    try {
      fs.writeFileSync(path.join(dir, 'webpack.config.js'), 'module.exports = (env, args) => { console.log(`build ${args.run}`); process.exit(0); };');
      const result = spawnSync(process.execPath, [SCOUT_SCRIPTS, 'build:dev', '--run=first', 'second', '--type-check', 'true'], {cwd: dir, encoding: 'utf-8', timeout: 60000});
      assert.equal(result.status, 0, result.stderr);
      assert.deepEqual(result.stdout.match(/^build \S+$/gm), ['build first', 'build second']);
      assert.match(result.stdout, /Starting second build with args --type-check true/, 'without a default run, all runs get the typeCheck argument');
    } finally {
      fs.rmSync(dir, {recursive: true, force: true});
    }
  });

  it('stops with the exit code of a failed build if multiple builds are run', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scout-scripts-'));
    try {
      fs.writeFileSync(path.join(dir, 'webpack.config.js'), 'module.exports = () => process.exit(7);');
      const result = spawnSync(process.execPath, [SCOUT_SCRIPTS, 'build:dev', '--run', 'first', 'second'], {cwd: dir, encoding: 'utf-8'});
      assert.equal(result.status, 7);
      assert.match(result.stdout, /Starting first build/);
      assert.doesNotMatch(result.stdout, /Starting second build/);
      assert.match(result.stderr, /first build failed with exit code 7/);
      assert.doesNotMatch(result.stderr, / {4}at /, 'no stack trace is printed');
    } finally {
      fs.rmSync(dir, {recursive: true, force: true});
    }
  });
});

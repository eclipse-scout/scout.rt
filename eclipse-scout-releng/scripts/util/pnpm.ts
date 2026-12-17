/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */

import {execFile, fork as forkNode} from 'node:child_process';
import {once} from 'node:events';
import path from 'node:path';
import process from 'node:process';
import {createInterface} from 'node:readline';
import type {Readable, Writable} from 'node:stream';
import {promisify, stripVTControlCharacters} from 'node:util';
import files from './files.ts';

/**
 * Warnings of pnpm that are not written to the console.
 */
const IGNORED_WARNINGS: readonly RegExp[] = [
  // pnpm-workspace.yaml of a project of the workspace
  /The settings in .*pnpm-workspace\.yaml do not apply, because .* is a project of this workspace\./
];

/**
 * Error code of pnpm, e.g. `ERR_PNPM_MODULES_BREAKING_CHANGE`.
 */
const ERROR_CODE_REGEX = /\bERR_PNPM_[A-Z0-9_]+/g;

/**
 * Error thrown if a forked pnpm process fails.
 */
export class PnpmError extends Error {
  /**
   * Error codes written by pnpm to stderr (see {@link ERROR_CODE_REGEX}).
   */
  readonly codes: ReadonlySet<string>;

  constructor(message: string, codes: ReadonlySet<string>) {
    super(message);
    this.name = 'PnpmError';
    this.codes = codes;
  }
}

/**
 * Forks a pnpm process in the given directory with the given arguments. The stdout and stderr output of pnpm is written to the console without the {@link IGNORED_WARNINGS}.
 * If the console supports colors, the output of pnpm is colored too.
 * @returns A promise to wait for the forked process to finish. It is rejected with a {@link PnpmError} if pnpm fails.
 */
async function fork(workingDir: string, ...args: readonly string[]): Promise<void> {
  const colorArgs = process.stdout.isTTY && process.stdout.hasColors() ? ['--color'] : [];
  const childProcess = forkNode(await findPnpm(), [...args, ...colorArgs], {
    cwd: workingDir,
    stdio: ['inherit', 'pipe', 'pipe', 'ipc']
  });
  const errorCodes = new Set<string>();
  const outputWritten = Promise.all([
    writeNotIgnoredLines(childProcess.stdout, process.stdout),
    writeNotIgnoredLines(childProcess.stderr, process.stderr, line => collectErrorCodes(line, errorCodes))
  ]);
  const [code, signal] = await once(childProcess, 'exit') as [number, NodeJS.Signals];
  await outputWritten;
  if (code !== 0) {
    const signalText = signal ? `, signal ${signal}` : '';
    throw new PnpmError(`Child exited with code ${code}${signalText}`, errorCodes);
  }
}

/**
 * Adds the error codes contained in the given output line of pnpm to the given set. ANSI escape codes are ignored.
 */
function collectErrorCodes(line: string, errorCodes: Set<string>) {
  for (const [errorCode] of stripVTControlCharacters(line).matchAll(ERROR_CODE_REGEX)) {
    errorCodes.add(errorCode);
  }
}

/**
 * Structure of output of `pnpm list --recursive --json`.
 * See https://github.com/pnpm/pnpm/blob/main/pnpm/crates/cli/src/cli_args/list/render/structured.rs
 */
export type PnpmListOutput = PnpmProject[];

/** A workspace project (package.json) of the pnpm workspace. */
export interface PnpmProject {
  /** Absent if the manifest declares no name. */
  name?: string;
  /** Absent if the manifest declares no version. */
  version?: string;
  /** Absolute path of the project directory. */
  path: string;
  private: boolean;
  dependencies?: PnpmDependencyMap;
  devDependencies?: PnpmDependencyMap;
  optionalDependencies?: PnpmDependencyMap;
  /** Packages present in node_modules but not declared in package.json. */
  unsavedDependencies?: PnpmDependencyMap;
}

/** Dependencies keyed by alias (the name under which the dependent declares the package). */
export type PnpmDependencyMap = Record<string, PnpmDependency>;

export interface PnpmDependency {
  /** Real package name. Differs from the map key for `npm:` aliases. */
  from: string;
  /** Semver version (e.g. `26.2.1`) or a link (e.g. `link:scout.rt/eclipse-scout-eslint`). */
  version: string;
  /** Tarball URL. Absent for `link:` versions. */
  resolved?: string;
  /** Absolute path of the installed package. */
  path: string;
  /** Transitive dependencies. Absent if the package has none or is deduped. */
  dependencies?: PnpmDependencyMap;
  /** `true` if the subtree was already listed elsewhere and is omitted here. */
  deduped?: true;
  /** Number of dependencies omitted due to deduplication. Only present if `deduped`. */
  dedupedDependenciesCount?: number;
}

/**
 * Runs `pnpm list --recursive --json --depth=Infinity` in the given directory. The stderr output of pnpm is written to the console without the {@link IGNORED_WARNINGS}.
 * @returns the parsed output.
 */
async function list(workingDir: string): Promise<PnpmListOutput> {
  const {stdout, stderr} = await promisify(execFile)(process.execPath, [await findPnpm(), 'list', '-r', '--json', '--depth=Infinity'], {
    cwd: workingDir,
    maxBuffer: Infinity
  });
  const notIgnoredStderr = removeIgnoredLines(stderr);
  if (notIgnoredStderr.trim()) {
    process.stderr.write(notIgnoredStderr);
  }
  return JSON.parse(stdout) as PnpmListOutput;
}

/**
 * @returns `true` if the given output line of pnpm contains one of the {@link IGNORED_WARNINGS}. ANSI escape codes are ignored.
 */
function isIgnoredLine(line: string): boolean {
  const text = stripVTControlCharacters(line);
  return IGNORED_WARNINGS.some(warning => warning.test(text));
}

/**
 * @returns the given output of pnpm without the lines containing one of the {@link IGNORED_WARNINGS}.
 */
function removeIgnoredLines(output: string): string {
  return output
    .split('\n')
    .filter(line => !isIgnoredLine(line))
    .join('\n');
}

/**
 * Writes all lines of the given input to the given output, except the lines containing one of the {@link IGNORED_WARNINGS}.
 * @param onLine called for every line of the input, including the ignored ones.
 * @returns A promise to wait for the input to end.
 */
async function writeNotIgnoredLines(input: Readable, output: Writable, onLine?: (line: string) => void): Promise<void> {
  for await (const line of createInterface({input, crlfDelay: Infinity})) {
    onLine?.(line);
    if (!isIgnoredLine(line)) {
      output.write(`${line}\n`);
    }
  }
}

/**
 * @returns The location of the `pnpm.mjs` of the running Node.js installation. Throws an error if no `pnpm.mjs` was found.
 */
async function findPnpm(): Promise<string> {
  const candidates = [
    '../../lib/node_modules/pnpm/bin/pnpm.mjs', // e.g. Linux
    '../node_modules/pnpm/bin/pnpm.mjs' // e.g. Windows
  ];

  // find first candidate that exists
  for (const candidate of candidates) {
    const absolutePath = path.resolve(process.execPath, candidate);
    if (await files.exists(absolutePath)) {
      return absolutePath;
    }
  }

  // pnpm.mjs not found -> throw error
  throw new Error(`Cannot find 'pnpm.mjs' in node installation '${process.execPath}'.`);
}

export default {fork, list, findPnpm, isIgnoredLine, removeIgnoredLines, collectErrorCodes};

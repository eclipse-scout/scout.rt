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
const {ConsoleReporter} = require('jasmine-browser-runner');

const ansi = {
  green: '\x1B[32m',
  red: '\x1B[31m',
  yellow: '\x1B[33m',
  none: '\x1B[0m'
};

const statusLabels = {
  passed: {label: 'PASS', color: 'green'},
  failed: {label: 'FAIL', color: 'red'},
  pending: {label: 'SKIP', color: 'yellow'}
};

/**
 * Console reporter printing a line with status, full name and duration for each executed spec instead of a progress dot.
 * Failure details and the summary are printed by the Jasmine {@link ConsoleReporter}.
 */
module.exports = class SpecListConsoleReporter extends ConsoleReporter {

  constructor(stdout = process.stdout) {
    super({stdout});
    this._stdout = stdout;
    this._colors = !!stdout.isTTY && !process.env.NO_COLOR;
    this._muted = false;
    this._newlinesToSkip = 0;
    this.configure({
      print: (...args) => {
        const text = args.join('');
        if (this._newlinesToSkip > 0 && text === '\n') {
          this._newlinesToSkip--;
          return;
        }
        if (!this._muted) {
          stdout.write(text);
        }
      }
    });
  }

  jasmineDone(result) {
    // the first two newlines terminate the line of progress dots and add an empty line, the specs are already printed on separate lines
    this._newlinesToSkip = 2;
    super.jasmineDone(result);
  }

  specDone(result) {
    const status = statusLabels[result.status];
    if (status) {
      const label = this._colors ? ansi[status.color] + status.label + ansi.none : status.label;
      this._stdout.write(`${label} ${result.fullName} (${result.duration || 0} ms)\n`);
    }
    // updates the counts and collects the failures, its progress dot is suppressed
    this._muted = true;
    try {
      super.specDone(result);
    } finally {
      this._muted = false;
    }
  }
};

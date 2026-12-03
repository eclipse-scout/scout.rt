/*
 * Copyright (c) 2010, 2025 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */

import {ObjectFactory, System, systems} from '../../index';

export class SystemsMock {
  /**
   * Replaces the default {@link System} with {@link SpecSystem}.
   */
  static register() {
    systems._systemsMap.clear();
    ObjectFactory.get().register(System, () => new SpecSystem());
  }

  /**
   * Unregisters the {@link SpecSystem} so the default {@link System} will be active.
   */
  static unregister() {
    systems._systemsMap.clear();
    ObjectFactory.get().unregister(System);
  }
}

/**
 * A spec system that does not support cancellation.
 */
export class SpecSystem extends System {

  override cancellable = false;
}

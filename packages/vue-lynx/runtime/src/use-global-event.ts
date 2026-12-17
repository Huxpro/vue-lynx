// Copyright 2026 Xuan Huang (huxpro). All rights reserved.
// Licensed under the Apache License Version 2.0 that can be found in the
// LICENSE file in the root directory of this source tree.

import { bindPage } from '@lynx-js/lynx-runtime/bts';
import { onScopeDispose } from '@vue/runtime-core';

import { isIfrMainThread } from './ifr-env.js';
import type { GlobalEventHandler } from './lynx-global.js';

/**
 * Registers a listener on Lynx's global event emitter for the current scope.
 */
export function useGlobalEvent(
  eventName: string,
  handler: GlobalEventHandler,
): void {
  // Global events are a background-thread capability; the IFR main-thread
  // first-screen render has no page binding to subscribe on.
  if (isIfrMainThread()) return;

  // The runtime deduplicates identical (name, listener) pairs, so two scopes
  // sharing one handler function would share one subscription — and the first
  // scope to stop would unsubscribe both.  A per-call wrapper keeps every
  // useGlobalEvent() registration independent.
  const listener = (...args: unknown[]): void => handler(...args);

  let stop: (() => void) | undefined;
  try {
    stop = bindPage().onGlobalEvent(eventName, listener);
  } catch (error) {
    // No page / GlobalEventEmitter (e.g. unit tests without a Lynx host):
    // degrade to a no-op, as before.
    if (__DEV__) {
      console.warn(
        `[vue-lynx] useGlobalEvent("${eventName}") is unavailable in this environment:`,
        error,
      );
    }
    return;
  }
  onScopeDispose(stop);
}

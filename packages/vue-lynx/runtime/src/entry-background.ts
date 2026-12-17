// Copyright 2026 Xuan Huang (huxpro). All rights reserved.
// Licensed under the Apache License Version 2.0 that can be found in the
// LICENSE file in the root directory of this source tree.

/**
 * Background Thread bootstrap entry.
 *
 * Injected by vue-lynx/plugin as the first import of every
 * background bundle.  Binds this bundle to its Lynx page through
 * `@lynx-js/lynx-runtime/bts` and sets up event routing so that
 * native-dispatched events reach our Vue handlers.
 */

import { bindPage } from '@lynx-js/lynx-runtime/bts';

import { publishEvent } from './event-registry.js';
import { onLifecycleEvent } from './global-events.js';

// `lynxCoreInject` is injected by RuntimeWrapperWebpackPlugin as a parameter
// of the outer __init_card_bundle__ function – it is available as a bare
// identifier inside every module that runs in the AMD callback.
// eslint-disable-next-line no-var
declare var lynxCoreInject:
  | {
    tt?: {
      OnLifecycleEvent?: (event: [string, unknown]) => void;
      [key: string]: unknown;
    };
  }
  | null
  | undefined;

// Bind synchronously during bootstrap: this captures the page (App instance)
// that is currently loading, so later asynchronous work stays attached to it
// even when several pages share one background context (LynxGroup).
//
// Native events are delivered as (sign, data) for page events and
// (componentId, sign, data) for component events; the runtime normalises both
// into one handler.  Signs are globally unique, so componentId is not needed.
bindPage().setEventHandler((sign, data) => publishEvent(sign, data));

// Fallback kept from before the lynx-runtime migration: some older Lynx SDKs
// call globalThis.publishEvent directly instead of going through the App.
(globalThis as Record<string, unknown>)['publishEvent'] = publishEvent;

// Main-thread → background lifecycle events (`__OnLifecycleEvent`) are not
// covered by @lynx-js/lynx-runtime, so that single slot stays hand-wired.
if (typeof lynxCoreInject !== 'undefined' && lynxCoreInject?.tt) {
  const tt = lynxCoreInject.tt;
  const prevOnLifecycleEvent = tt.OnLifecycleEvent;

  tt.OnLifecycleEvent = (event: [string, unknown]) => {
    onLifecycleEvent(event);
    prevOnLifecycleEvent?.(event);
  };
}

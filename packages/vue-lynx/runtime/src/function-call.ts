// Copyright 2026 Xuan Huang (huxpro). All rights reserved.
// Licensed under the Apache License Version 2.0 that can be found in the
// LICENSE file in the root directory of this source tree.

/**
 * Function-call return value resolver for runOnMainThread.
 *
 * When the Background Thread dispatches a worklet call via
 * 'Lynx.Worklet.runWorkletCtx', the Main Thread executes the worklet and
 * sends the return value back via 'Lynx.Worklet.FunctionCallRet'.
 * This module listens for that event and resolves the corresponding Promise.
 */

import type { Unsubscribe } from '@lynx-js/lynx-runtime';
import { bindPage } from '@lynx-js/lynx-runtime/bts';

import type { RunWorkletCtxRetData } from './worklet-types.js';

const FUNCTION_CALL_RET = 'Lynx.Worklet.FunctionCallRet';

let resolveMap: Map<number, (value: unknown) => void> | undefined;
let nextResolveId = 1;
let stopListening: Unsubscribe | undefined;

function initReturnValueListener(): void {
  resolveMap = new Map();
  stopListening = bindPage().onMessage<string>(
    FUNCTION_CALL_RET,
    onFunctionCallRet,
  );
}

function onFunctionCallRet(raw: string): void {
  const data = JSON.parse(raw) as RunWorkletCtxRetData;
  const resolve = resolveMap!.get(data.resolveId);
  if (resolve) {
    resolveMap!.delete(data.resolveId);
    resolve(data.returnValue);
  }
}

/**
 * Register a resolve callback and return its unique ID.
 * The ID is sent to the Main Thread so it can match the return value.
 */
export function onFunctionCall(resolve: (value: unknown) => void): number {
  if (!resolveMap) {
    initReturnValueListener();
  }
  const id = nextResolveId++;
  resolveMap!.set(id, resolve);
  return id;
}

/** Reset module state — for testing only. */
export function resetFunctionCallState(): void {
  stopListening?.();
  stopListening = undefined;
  resolveMap = undefined;
  nextResolveId = 1;
}

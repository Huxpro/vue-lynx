import { effectScope } from '@vue/runtime-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onLifecycleEvent } from '../../../vue-lynx/runtime/src/global-events.js';
import { useGlobalEvent } from '../../../vue-lynx/runtime/src/use-global-event.js';

describe('global events', () => {
  it('routes globalEventFromLepus to GlobalEventEmitter', () => {
    const trigger = vi.fn();
    const prevLynx = (globalThis as any).lynx;

    (globalThis as any).lynx = {
      getJSModule: vi.fn((name: string) => {
        if (name === 'GlobalEventEmitter') {
          return { trigger };
        }

        return undefined;
      }),
    };

    try {
      onLifecycleEvent([
        'globalEventFromLepus',
        ['keyboardstatuschanged', [{ height: 300 }]],
      ]);

      expect(trigger).toHaveBeenCalledWith('keyboardstatuschanged', [
        { height: 300 },
      ]);
    } finally {
      (globalThis as any).lynx = prevLynx;
    }
  });

  it('ignores other lifecycle events', () => {
    const trigger = vi.fn();
    const prevLynx = (globalThis as any).lynx;

    (globalThis as any).lynx = {
      getJSModule: vi.fn(() => ({ trigger })),
    };

    try {
      expect(() => {
        onLifecycleEvent(['updatePage', { data: true }]);
      }).not.toThrow();
      expect(trigger).not.toHaveBeenCalled();
    } finally {
      (globalThis as any).lynx = prevLynx;
    }
  });
});

describe('entry-background lifecycle wrapper', () => {
  let prevLynx: unknown;
  let prevLynxCoreInject: unknown;

  beforeEach(() => {
    prevLynx = (globalThis as any).lynx;
    prevLynxCoreInject = (globalThis as any).lynxCoreInject;
    vi.resetModules();
  });

  afterEach(() => {
    (globalThis as any).lynx = prevLynx;
    (globalThis as any).lynxCoreInject = prevLynxCoreInject;
  });

  it('preserves the existing tt.OnLifecycleEvent handler when installing the wrapper', async () => {
    const trigger = vi.fn();
    const prevOnLifecycleEvent = vi.fn();
    const tt: {
      OnLifecycleEvent?: (event: [string, unknown]) => void;
      publishEvent?: unknown;
      publicComponentEvent?: unknown;
    } = {
      OnLifecycleEvent: prevOnLifecycleEvent,
    };
    (globalThis as any).lynx = {
      // bindPage() resolves the page's App through lynx.getApp().
      getApp: () => tt,
      getJSModule: (name: string) =>
        name === 'GlobalEventEmitter' ? { trigger } : undefined,
    };
    (globalThis as any).lynxCoreInject = { tt };

    await import('../../../vue-lynx/runtime/src/entry-background.js');

    // The runtime claimed both event entries on the App.
    expect(tt.publishEvent).toBeTypeOf('function');
    expect(tt.publicComponentEvent).toBeTypeOf('function');

    // The wrapper replaced the original handler.
    expect(tt.OnLifecycleEvent).not.toBe(prevOnLifecycleEvent);

    const event: [string, unknown] = [
      'globalEventFromLepus',
      ['keyboardstatuschanged', [{ height: 300 }]],
    ];
    tt.OnLifecycleEvent?.(event);

    // Our routing still runs...
    expect(trigger).toHaveBeenCalledWith('keyboardstatuschanged', [
      { height: 300 },
    ]);
    // ...and the previously-registered handler is preserved.
    expect(prevOnLifecycleEvent).toHaveBeenCalledWith(event);
  });

  it('routes page and component events from the App to registered handlers', async () => {
    const tt: Record<string, any> = {};
    (globalThis as any).lynx = { getApp: () => tt };
    (globalThis as any).lynxCoreInject = { tt };

    await import('../../../vue-lynx/runtime/src/entry-background.js');
    const { register, unregister } = await import(
      '../../../vue-lynx/runtime/src/event-registry.js'
    );

    const handler = vi.fn();
    const sign = register(handler);
    try {
      tt.publishEvent(sign, { type: 'tap' });
      expect(handler).toHaveBeenLastCalledWith({ type: 'tap' });

      tt.publicComponentEvent('cid-1', sign, { type: 'longpress' });
      expect(handler).toHaveBeenLastCalledWith({ type: 'longpress' });
      expect(handler).toHaveBeenCalledTimes(2);
    } finally {
      unregister(sign);
    }
  });
});

describe('useGlobalEvent', () => {
  let prevLynx: unknown;

  beforeEach(() => {
    prevLynx = (globalThis as any).lynx;
  });

  afterEach(() => {
    (globalThis as any).lynx = prevLynx;
  });

  /** Minimal stand-in for lynx-core's GlobalEventEmitter. */
  function createEmitter() {
    const listeners = new Map<string, Array<(...args: unknown[]) => void>>();
    return {
      addListener: vi.fn((name: string, fn: (...args: unknown[]) => void) => {
        listeners.set(name, [...(listeners.get(name) ?? []), fn]);
      }),
      removeListener: vi.fn(
        (name: string, fn: (...args: unknown[]) => void) => {
          listeners.set(
            name,
            (listeners.get(name) ?? []).filter((l) => l !== fn),
          );
        },
      ),
      emit(name: string, ...args: unknown[]) {
        for (const fn of [...(listeners.get(name) ?? [])]) fn(...args);
      },
    };
  }

  function installPage(emitter: unknown) {
    const tt = {};
    (globalThis as any).lynx = {
      getApp: () => tt,
      getJSModule: (name: string) =>
        name === 'GlobalEventEmitter' ? emitter : undefined,
    };
  }

  it('subscribes on call and unsubscribes when the scope is disposed', () => {
    const emitter = createEmitter();
    installPage(emitter);

    const handler = vi.fn();
    const scope = effectScope();
    scope.run(() => {
      useGlobalEvent('keyboardstatuschanged', handler);
    });

    // Subscribed immediately on the page's GlobalEventEmitter.
    expect(emitter.addListener).toHaveBeenCalledTimes(1);
    expect(emitter.addListener.mock.calls[0]![0]).toBe('keyboardstatuschanged');
    expect(emitter.removeListener).not.toHaveBeenCalled();

    emitter.emit('keyboardstatuschanged', 'on', 300);
    expect(handler).toHaveBeenCalledWith('on', 300);

    // Disposing the scope detaches from the emitter.
    scope.stop();
    expect(emitter.removeListener).toHaveBeenCalledTimes(1);
    emitter.emit('keyboardstatuschanged', 'off', 0);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('keeps scopes that share one handler function independent', () => {
    const emitter = createEmitter();
    installPage(emitter);

    const handler = vi.fn();
    const scopeA = effectScope();
    const scopeB = effectScope();
    scopeA.run(() => useGlobalEvent('exposure', handler));
    scopeB.run(() => useGlobalEvent('exposure', handler));

    emitter.emit('exposure', 1);
    expect(handler).toHaveBeenCalledTimes(2);

    // Stopping one scope must not unsubscribe the other.
    scopeA.stop();
    emitter.emit('exposure', 2);
    expect(handler).toHaveBeenCalledTimes(3);

    scopeB.stop();
    emitter.emit('exposure', 3);
    expect(handler).toHaveBeenCalledTimes(3);
  });

  it('does not throw when GlobalEventEmitter is unavailable', () => {
    const tt = {};
    (globalThis as any).lynx = { getApp: () => tt, getJSModule: () => undefined };
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const scope = effectScope();
    expect(() => {
      scope.run(() => {
        useGlobalEvent('keyboardstatuschanged', vi.fn());
      });
      scope.stop();
    }).not.toThrow();
    warn.mockRestore();
  });

  it('does not throw when no page can be resolved', () => {
    (globalThis as any).lynx = undefined;
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const scope = effectScope();
    expect(() => {
      scope.run(() => {
        useGlobalEvent('keyboardstatuschanged', vi.fn());
      });
      scope.stop();
    }).not.toThrow();
    warn.mockRestore();
  });
});

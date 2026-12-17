---
"vue-lynx": patch
---

Move host integration onto `@lynx-js/lynx-runtime`, the DSL-neutral Lynx host runtime that ReactLynx is built on. The main thread now registers through `@lynx-js/lynx-runtime/mts` (`onRenderPage`, `setDataProcessor`, `flushElementTree`, `sendMessage`/`onMessage`) instead of assigning `globalThis.renderPage` / `updatePage` / `updateGlobalProps` / `processData` by hand, and the background thread binds its page with `bindPage()` from `@lynx-js/lynx-runtime/bts` for native events, `useGlobalEvent`, `runOnMainThread` and `runOnBackground`. Behavior is unchanged; the ops transport (`callLepusMethod('vuePatchUpdate')`) is untouched.

If you maintain a custom test setup on `@lynx-js/testing-environment` older than 0.3.4, expose `lynx.getApp()` on the background thread before loading `vue-lynx/entry-background` — see the updated testing-library guide.

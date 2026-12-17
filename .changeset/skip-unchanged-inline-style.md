---
"vue-lynx": patch
---

Stop re-sending an inline `style` that did not change. Templates recreate `:style="{...}"` objects on every render, so each re-render pushed a full `SET_STYLE` op even when nothing differed — which also overwrote styles applied in between by a main-thread function (for example `setStyleProperty` from a `runOnMainThread` call, as in the `cross-thread-calls` example where the box never changed colour).

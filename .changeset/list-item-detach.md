---
"vue-lynx": patch
---

Only detach a `<list>` item from its list when the native list had actually attached it. Items the list never requested through `componentAtIndex` were still passed to `__RemoveElement`, removing a child from a parent it was never in.

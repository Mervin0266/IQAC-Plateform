---
trigger: always_on
description: IQAC frontend performance and regression verification.
---

# Performance and Quality Requirements

- Profile before optimizing.
- Optimize frontend rendering selectively.
- Avoid duplicate requests.
- Use lazy loading where appropriate.
- Preserve existing data freshness.
- Use virtualization only when compatible.
- Preserve existing API behaviour.
- Test all affected user workflows.
- Verify responsive behaviour.
- Inspect browser console errors.
- Verify layout and scrolling.
- Run the existing build, lint, type-check and test commands.
- Never report untested functionality as verified.
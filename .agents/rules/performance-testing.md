---
trigger: always_on
description: IQAC frontend performance, accessibility and regression testing.
---

# IQAC Performance and Testing

1. Profile before optimizing.
2. Optimize frontend performance only.
3. Do not change backend processing.
4. Avoid unnecessary React re-renders.
5. Use memoization selectively.
6. Use route-level lazy loading where appropriate.
7. Lazy-load expensive charts when safe.
8. Prevent duplicate frontend requests.
9. Preserve data freshness and existing API semantics.
10. Use virtualization only after verifying compatibility.
11. Avoid layout shifts.
12. Test loading and empty states.
13. Test all affected functional workflows.
14. Test desktop, tablet and mobile.
15. Verify keyboard accessibility.
16. Verify text contrast.
17. Inspect browser console errors.
18. Inspect layout overlap and scrolling.
19. Run existing project build and test commands.
20. Never claim a feature is verified without testing it.
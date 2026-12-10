
---
trigger: always_on
---

# Verification Requirements

After each implementation phase:

1. Run the relevant lint command.
2. Run the relevant TypeScript check.
3. Run targeted tests.
4. Run the production build at appropriate milestones.
5. Open affected pages in the browser.
6. Verify desktop and smaller-screen layouts.
7. Verify filters, navigation, buttons, dialogs and forms.
8. Inspect browser console errors.
9. Inspect the Git diff.

Never hide failing tests or suppress errors to make the build pass.
Record pre-existing failures separately from newly introduced failures.

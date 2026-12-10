
---
name: react-frontend-engineering
description: Safely implement and refactor React and TypeScript frontend components, layouts, hooks and styles in the existing IQAC Platform without changing business logic or API contracts.
---

# React Frontend Engineering

1. Inspect existing React, TypeScript, routing and styling conventions.
2. Identify reusable components before creating new ones.
3. Preserve props, event handlers and data contracts.
4. Keep API and business logic unchanged.
5. Prefer composition over large conditional components.
6. Avoid unnecessary state and effects.
7. Preserve loading, empty and error states.
8. Avoid unstable keys and avoidable re-renders.
9. Keep TypeScript types accurate.
10. Follow existing lint and test conventions.

Before replacing a component, identify all its consumers.
Before changing a shared component, inspect every affected consumer.
Do not perform unrelated refactoring.

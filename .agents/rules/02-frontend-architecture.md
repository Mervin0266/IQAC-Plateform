
---
trigger: always_on
---

# Frontend Architecture

- Follow the project's existing React and TypeScript conventions.
- Follow the existing React Router architecture.
- Reuse existing hooks, contexts, services and components.
- Do not duplicate components that already solve the same problem.
- Keep presentation components separate from data/business logic.
- Avoid unnecessary useEffect, global state and prop drilling.
- Preserve existing loading, error and empty states.
- Preserve existing API contracts and query behaviour.
- Keep changes scoped to the requested UI work.

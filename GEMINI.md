# IQAC Platform – Additional Development Context

## 1. Institutional Identity

CHRIST (Deemed to be University).

All institutional-facing interfaces must maintain a professional university identity.

## 2. Domain Terminology

Use existing application terminology consistently.

Important application areas include:

- Institutional Dashboard
- Academic and Faculty
- Faculty Management
- Publications
- Patents and Copyrights
- Research and Innovation
- Consultancy
- Sponsored Projects
- Placements
- Accreditation
- Report Builder

Inspect existing code before introducing or renaming terminology.

## 3. UI Consistency

The application should have one universal design language.

Different modules may have different layouts based on their purpose, but shared elements must remain consistent.

Examples:

- Listing pages use consistent table and filter patterns.
- Single-entry forms use consistent field and validation patterns.
- Bulk uploads use consistent upload and preview patterns.
- Analytics use consistent chart containers and classification colours.
- Report-generation pages use consistent configuration and preview patterns.

## 4. User Experience

Prioritize:
- Easy data entry.
- Clear file-upload workflows.
- Readable tables.
- Visible form actions.
- Clear validation messages.
- Appropriate loading states.
- Responsive layouts.
- Minimal visual clutter.

Do not add decorative content that does not help users complete their tasks.

## 5. Data Integrity

Existing institutional records and workflows must be preserved.

Never introduce mock records into production workflows.

## 6. Development Communication

Before substantial implementation:

- Explain the proposed approach.
- Identify affected modules.
- Identify possible regressions.
- Distinguish confirmed facts from assumptions.

After implementation:

- Summarize actual changes.
- Report test results.
- Identify unresolved issues.
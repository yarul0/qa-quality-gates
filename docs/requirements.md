# Requirements & Test Case Catalog

Traceability matrix source of truth. Every spec under `tests/` must declare `// REQ:` and `// TC:` anchors matching IDs below (enforced by `npm run lint:anchors`).

## Authentication & Authorization

- **REQ-AUTH-01**: Users authenticate with valid email/password credentials and receive a clear inline error on invalid credentials.
  - `TC-101`: Valid admin login redirects to dashboard and displays role badge.
  - `TC-102`: Invalid password displays inline alert and keeps user on `/login`.
- **REQ-AUTH-02**: Role-based access control restricts task mutations to `admin` while allowing read-only access for `viewer`.
  - `TC-103`: Viewer session renders task list without create, status-transition, or delete controls.

## Release Task Management (UI)

- **REQ-TASKS-01**: Admins can create release tasks with valid titles (3–100 chars) and receive boundary validation feedback outside the allowed range.
  - `TC-104`: Admin creates a new task and sees it rendered in the list.
  - `TC-105`: Boundary value validation rejects titles shorter than 3 characters or longer than 100 characters.
- **REQ-TASKS-02**: Users can filter tasks by status, priority, and keyword search.
  - `TC-106`: Status, priority, and text search filters narrow visible tasks accurately.
- **REQ-TASKS-03**: Admins can transition task lifecycle (`todo` -> `in_progress` -> `done`) with persistence across page reload.
  - `TC-107`: Transitioning a task to `in_progress` and `done` persists after reload.
- **REQ-TASKS-04**: Admins can delete tasks from the portal.
  - `TC-108`: Deleting a task removes it from the UI and backend state.

## REST API Contracts & Resilience

- **REQ-API-01**: Health, OpenAPI specification, and task list endpoints return valid contracts.
  - `TC-109`: `/api/health`, `/api/openapi.json`, and `/api/tasks` match expected schema contracts.
- **REQ-API-02**: API endpoints enforce authentication (`401`), RBAC (`403`), boundary validation (`400`), and missing-resource handling (`404`).
  - `TC-110`: Unauthenticated, viewer-mutating, malformed-payload, and unknown-ID requests return strict HTTP error contracts.
- **REQ-API-03**: `POST /api/tasks` honors `Idempotency-Key` headers to prevent duplicate task creation on retries.
  - `TC-111`: Replaying `POST /api/tasks` with the same `Idempotency-Key` returns the existing task without creating duplicates.

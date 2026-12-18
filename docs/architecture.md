# Architecture and Data Flow

## Frontend stack

- React 19 + TypeScript via Vite.
- State for the universal graph comes from the `SkillTreesContext` (tree + loading flag).
- Tests: Vitest + Testing Library + MSW.

## Authentication

- `/login` renders `src/pages/login/Login.tsx`, which signs users in with email and password through Supabase Auth and returns them to `/` on success.
- Search and Edit display the signed-in user's email through `src/components/auth/AccountIndicator.tsx`; signed-out visitors see a sign-in link. The indicator signs out the current browser session only.
- `src/hooks/useSupabaseSession.ts` shares Supabase session state between account UI and URL ingestion. Search only opens URL ingestion for signed-in users; signed-out users are prompted to sign in.
- Edit's Submit action is disabled when no user is signed in and explains the requirement in a tooltip. The frontend supplies the user's email for `added_by`.
- `/signup` renders `src/pages/signup/SignUp.tsx`, which creates accounts with email and password through Supabase Auth. It validates matching passwords, routes users with an active session to `/`, and gives generic guidance for confirmation, sign-in, or password reset when no session is returned.
- `/forgot-password` requests a reset email through Supabase Auth; `/reset-password` processes recovery in a dedicated, in-memory Supabase client, shows the password form only after a recovery event, and clears that recovery session after updating the password before routing to `/login`. Recovery sessions are not persisted or shared with the regular app client. Configure the app's `/reset-password` URL in Supabase Auth's allowed redirect URLs.
- `src/utils/supabase.ts` lazily initializes the browser client from `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`; missing configuration is reported when an auth action is attempted without blocking public routes.
- Routes are not currently protected.

## Search page responsibilities

- `useSearchPageState`: page orchestrator. Manages search term/results/selection, pulls the universal tree from context, computes highlighted nodes, and hands the selected result ID to the navigator.
- `useLearningPathNavigator`: path generation/traversal. Fetches a path from `BASE_URL/paths/{start}/{target}`, tracks path tree/current node/done links & nodes, and exposes handlers for moving forward and logging landings.
- Render layer: `Search.tsx` remains thin, wiring the two hooks into UI (cards, buttons, list) and passing state to `SearchPageChart`.
- Flow (high level): user types → confirms search → selects a result → `useSearchPageState` sends `selectedResultId` to `useLearningPathNavigator` → path is fetched and stored → `Search.tsx` renders path list + passes highlighting to the chart.
- Content ingestion: `SearchInput` collects the URL and passes it through `BottomSheet` to `Search.tsx`, which owns the API request. When both prerequisite and objective string lists are non-empty, `Search.tsx` navigates to `/edit` with the `AnalyzeResponse` in router state; request errors propagate back to the dialog for display. `Edit.tsx` reads the route state and redirects to Search when it is missing or invalid.
- The edit page owns an in-memory analyzed tree. Users can add prerequisite/objective skills with assessment URLs, edit existing skills, and delete skills with their incident links. The analyzed URL is the graph anchor. Submit sends the graph and email to Perk API, which validates them and builds a standalone Cypher proposal for email delivery and manual administrator review; it does not execute the query.

## Graph visualization

- `src/graph/createSigmaGraph.ts`: shared conversion from the Web Brain tree shape to a directed Graphology graph, with per-view node and edge attributes.
- `src/pages/edit/createEditSigmaGraph.ts`: converts analyzed URL trees to Graphology and places prerequisites, the URL, and objectives in separate lanes.
- `src/pages/search/sigma/createSigmaGraph.ts`: applies search-specific progress styling and deterministic embedding-based positions through the shared graph converter.
- `D3Chart.tsx`: owns the force simulation, zoom/drag, and renders SVG markers. Styling/highlight helpers live in `graph-styles.ts` to keep D3Chart lean.
- Highlighting rules: path nodes/links stay fully opaque; off-path are dimmed; done nodes/links use the DONE palette; selection toggles active fills.
- `src/pages/search/sigma/sigma-force-layout.ts`: projects Sigma node positions from embeddings with a deterministic UMAP path and throws if embeddings are missing.

## Progress persistence

- `src/utils/progressStorage.ts`: canonical persistence module. Reads/writes a versioned `ProgressPayload` to `localStorage` under key `webbrain:progress:v1`. Exposes `getLocalProgress`, `saveLocalProgress`, `clearLocalProgress`, `exportProgress`, `validateProgressPayload`, and `importProgressFromFile` (supports Merge, Replace, and Study-Diff strategies). All `localStorage` operations are wrapped in try/catch so failures never block navigation.
- `useLearningPathNavigator.ts`: hydrates done-state from `localStorage` on mount and persists updates on every Move Forward. Exposes `refreshFromStorage()` for external callers (e.g., import) to re-sync in-memory state after `localStorage` mutations that bypass the hook.
- UI entry points in `src/components/progress/`:
  - `ExportButton.tsx`: floating action button that serializes current progress to JSON and triggers a file download. Always visible.
  - `ImportDialog.tsx`: floating action button + dialog for importing a progress JSON file. Gated (disabled when a learning path is active). Validates the file, presents strategy selection when local progress exists, enforces ownership confirmation for Merge/Replace, and calls `refreshFromStorage` on success.

## Data model notes

- Graph nodes: `skill` and `url`. For `url` nodes, `name` must be the literal URL string (not a label).
- Edges: `IS_PREREQUISITE_TO` from skill → url; `TEACHES` from url → skill. A URL can have multiple prerequisites and teach multiple skills.

## Contributing hygiene

- Keep this file updated when architecture or file structure changes (especially search flow, graph helpers, or shared utilities).
- Prefer adding JSDoc to exported helpers/hooks to keep intent discoverable.
- When extracting shared logic, prefer colocated utility modules (e.g., `search-utils.ts`, `graph-styles.ts`) and leave renderers thin.

# Development Prompts & Implementation Decisions — Dev-Detective

This file documents the primary assignment prompt and the key engineering decisions made while building **Dev-Detective** (Prodesk IT Sprint 3).

---

## Primary Assignment Prompt

> Build **Dev-Detective**, a professional GitHub Search Client in `D:\Prodesk-IT-GitHub-Search-Client` using only HTML5, CSS3, Vanilla JavaScript, native Fetch API, Promises, `async/await`, JSON parsing, `Promise.all()`, and `Array.reduce()`.
>
> - **Phase 1 (P0):** Profile search by username (`https://api.github.com/users/{username}`), displaying avatar, name, username, bio, join date, and portfolio/blog URL, with loading indicator and robust error handling (`404`, empty input, network errors, invalid responses, `403`/`429` rate limits, null/missing fields).
> - **Phase 2 (P1):** Fetch repositories via `repos_url`, display the five latest repositories with name (new tab link), description, language, stars, forks, and readable updated date (`25 Jan 2023`), handling empty lists and API errors.
> - **Phase 3 (P2):** Battle Mode toggle with two username inputs, `Promise.all()` for parallel fetches, `Array.reduce()` on `stargazers_count` for total stars, winner (green), loser (red), tie (neutral), and partial API failure handling.
> - **Quality & Docs:** Clean modular structure, responsive & accessible dashboard design, automated tests, syntax checks, `README.md`, `Prompts.md`, `package.json`, and `.gitignore`.

---

## Key Implementation Decisions

### 1. Workspace Root Layout
- Placed project files directly inside `D:\Prodesk-IT-GitHub-Search-Client\` (`index.html`, `css/`, `js/`, `tests/`, `assets/`, `README.md`, `Prompts.md`, `package.json`, `.gitignore`) rather than adding a redundant nested `Dev-Detective/` subdirectory.

### 2. Zero-Dependency Dual-Environment Modules
- Built `js/utils.js` and `js/api.js` as classic browser scripts exposing `window.DevDetectiveUtils` and `window.DevDetectiveApi`, with a conditional `module.exports` block so Node.js (`node --test`) can import them directly.
- **Why:** Evaluators can open `index.html` directly over `file://` (no ES-module CORS errors) *and* run automated tests with zero build tools or npm packages.

### 3. Security & Safe DOM Rendering
- All dynamic UI elements in `js/app.js` are built with `document.createElement()` and `textContent` instead of interpolating API payloads into `innerHTML`.
- External URLs (`blog`, `html_url`, `avatar_url`, `repos_url`) are validated to allow only `http:` / `https:` schemes, rejecting `javascript:` and `data:` URIs. Bare blog domains (e.g. `github.blog`) are normalized to `https://github.blog/`.
- All external links open in a new tab with `rel="noopener noreferrer"`.

### 4. Repository Sorting & Date Formatting
- Selected `pushed_at` as the primary field for identifying the five latest repositories because it reflects actual code pushes rather than metadata updates (stars, description edits), falling back to `updated_at`, then `created_at`.
- Formatted ISO dates using UTC getters (`getUTCDate`, `getUTCMonth`, `getUTCFullYear`) into `DD Mon YYYY` (e.g., `25 Jan 2023`) to avoid timezone off-by-one shifts.
- Appended `per_page=100`, `sort=pushed`, and `direction=desc` to `repos_url` so users with many repositories get accurate latest repos and more accurate Battle Mode star totals in a single API call.

### 5. Resilient Battle Mode Concurrency
- `fetchBattleComparison()` executes two `Promise.all()` batches: one to fetch both profiles concurrently, and a second to fetch both users' repositories concurrently via each profile's `repos_url`.
- Each promise inside `Promise.all()` catches its own error and returns a structured result object (`{ ok: false, error }`), preventing a single `404` or rate-limit failure from rejecting the entire comparison.
- In the UI (`js/app.js`), form submission validates both username inputs upfront so users receive immediate field-specific feedback before triggering API calls, while `api.fetchBattleComparison()` remains resilient to invalid inputs if called directly.

### 6. Stale Request Prevention & Loading State
- Used `AbortController` and incrementing request IDs in `js/app.js` so rapid consecutive searches or resets never allow an older response to overwrite newer UI state.
- Profile loading (`#search-loading`) and repository loading (`#repos-loading`) are separated so the user's profile renders immediately while their repositories finish fetching.

### 7. Dependency-Injectable `fetchImpl` for Offline Testing
- Every function in `js/api.js` defaults to native `fetch()` while accepting an optional `options.fetchImpl` argument.
- **Why:** Enables thorough, deterministic automated tests in Node.js (covering `404`, `403`, `429`, network failures, malformed JSON, tie, winner/loser, and partial failures) without patching global state or hitting GitHub's live rate limit.

### 8. Accessibility & Visual Design
- High-contrast dark slate developer-dashboard aesthetic using pure CSS custom properties and system font stacks (zero external font CDNs).
- Clear semantic colors for Battle Mode: green border/badge for Winner, red border/badge for Loser, neutral slate for Tie, amber for partial comparison warnings/rate limits.
- Includes skip-to-content link, visible `:focus-visible` outlines, `aria-pressed` mode toggles, `role="status"` / `aria-live="polite"` loading indicators, `role="alert"` error banners, and `prefers-reduced-motion` support.

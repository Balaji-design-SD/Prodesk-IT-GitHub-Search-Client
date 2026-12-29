# Dev-Detective — GitHub Search Client

**Dev-Detective** is a Prodesk IT Sprint 3 frontend project built strictly with **HTML5**, **CSS3**, and **Vanilla JavaScript**. It lets users search GitHub developer profiles, explore their five most recently updated repositories, and compare two GitHub accounts side-by-side in **Battle Mode**.

---

## Features

### Phase 1 — Profile Search (P0)
- GitHub username search input with validation (empty input, whitespace, invalid characters, length limit, and automatic trimming of leading `@`).
- Fetches profile data from `https://api.github.com/users/{username}` using the native Fetch API.
- Displays avatar (with local fallback SVG), display name, `@username` link, bio, join date, portfolio/blog URL (sanitized to HTTP/HTTPS only), public repos, followers, following, location, and company.
- Clear loading indicator with accessible `role="status"` and `aria-live="polite"`.
- Graceful error handling for:
  - Empty or invalid username input
  - HTTP `404` (`User Not Found`)
  - HTTP `403` and `429` rate-limit errors (with reset time when provided by GitHub headers)
  - Network failures and malformed/invalid JSON payloads
  - Null or missing profile fields without crashing

### Phase 2 — Repository Display (P1)
- Uses the `repos_url` returned by the GitHub profile API response.
- Fetches repositories (`per_page=100`, `sort=pushed`, `direction=desc`) and displays the **five latest repositories** sorted by `pushed_at` (with fallback to `updated_at`, then `created_at`).
- Displays repository name (linking to GitHub in a new tab with `rel="noopener noreferrer"`), description, programming language with color dot, stars, forks, and readable updated date (e.g., `25 Jan 2023`).
- Independent repository loading, empty list, and error states so profile details remain visible even if repository loading fails.

### Phase 3 — Battle Mode (P2)
- Toggle between **Profile Search** and **Battle Mode** views with accessible `aria-pressed` state.
- Two independent GitHub username inputs with clear validation.
- Fetches both profiles concurrently using `Promise.all()`, then fetches both users' repositories concurrently using `Promise.all()`.
- Calculates total repository stars using `Array.reduce()` over `stargazers_count`.
- Visual comparison outcomes:
  - **Winner** with green styling
  - **Loser** with red styling
  - **Tie** with neutral styling
- Handles invalid usernames and partial API failures (for example, one valid user and one `404` or rate-limited user) without crashing the comparison.
- Notes clearly when a user has more than 100 public repositories (since unauthenticated requests sum up to the 100 most recently pushed repositories per user).

---

## Technologies Used

- **HTML5** (semantic elements, ARIA labels, skip link, keyboard-friendly forms)
- **CSS3** (custom properties, Grid/Flexbox responsive layout, `prefers-reduced-motion` support)
- **Vanilla JavaScript (ES6+)**
  - Native `fetch()` API
  - Promises and `async` / `await`
  - JSON parsing
  - `Promise.all()`
  - `Array.reduce()`
  - `AbortController` for cancelling stale in-flight requests
- **Node.js built-in test runner (`node --test`)** for offline automated testing (zero third-party runtime or dev dependencies)

No frameworks or external libraries (no React, Angular, Vue, jQuery, Bootstrap, Tailwind CSS, Axios, or external font CDNs) are used.

---

## Project Structure

Files are located directly inside `D:\Prodesk-IT-GitHub-Search-Client\`:

```text
Prodesk-IT-GitHub-Search-Client/
  index.html
  css/
    styles.css
  js/
    utils.js
    api.js
    app.js
  tests/
    utils.test.js
    api.test.js
  assets/
    icons/
      logo.svg
    images/
      default-avatar.svg
  README.md
  Prompts.md
  package.json
  .gitignore
```

---

## How to Run Locally

Because Dev-Detective uses classic browser scripts with zero build step and zero external dependencies, you can run it in any of the following ways from `D:\Prodesk-IT-GitHub-Search-Client`:

### Option 1 — Open directly in a browser
Double-click `index.html` to open it in Chrome, Edge, or Firefox.

### Option 2 — Run a local HTTP server (recommended)
With Python:
```powershell
cd D:\Prodesk-IT-GitHub-Search-Client
python -m http.server 5500
```
Then open `http://localhost:5500` in your browser.

Or with Node (`serve`):
```powershell
cd D:\Prodesk-IT-GitHub-Search-Client
npx --yes serve .
```
Or via VS Code **Live Server** extension (`Open with Live Server` on `index.html`).

---

## How the GitHub API Integration Works

1. **Profile Lookup (`js/api.js` → `fetchUserProfile`)**
   - Validates the input using `utils.validateUsername()`.
   - Calls `fetch('https://api.github.com/users/{username}', { headers: { Accept: 'application/vnd.github+json' } })`.
   - Checks HTTP status (`404`, `403`, `429`, other errors), parses JSON safely, verifies the payload contains a valid `login`, and normalizes missing/null fields with `utils.sanitizeProfile()`.
2. **Repository Lookup (`js/api.js` → `fetchUserRepositories`)**
   - Validates the `repos_url` returned by the profile response and adds `per_page=100`, `sort=pushed`, and `direction=desc`.
   - Verifies the JSON payload is an array.
   - `utils.getLatestRepositories(repos, 5)` sorts a copy of the array by `pushed_at` (fallback: `updated_at`, `created_at`) and returns the latest 5 repositories formatted via `utils.formatDate()`.
3. **Battle Mode (`js/api.js` → `fetchBattleComparison`)**
   - Uses `Promise.all()` to fetch both user profiles in parallel, wrapping each call so an individual failure returns `{ ok: false, error }` instead of rejecting the batch.
   - Uses a second `Promise.all()` to fetch both users' repositories in parallel from each valid profile's `reposUrl`.
   - Uses `utils.calculateTotalStars()` (`Array.reduce()` on `stargazers_count`) and `utils.calculateTotalForks()`.
   - Determines `winner`, `loser`, `tie`, `partial`, or `error` outcomes via `utils.compareBattleResults()`.

---

## Testing Instructions

All tests run offline with Node.js (tested on Node `v24.21.0`):

### Run syntax checks
```powershell
node --check js/utils.js; node --check js/api.js; node --check js/app.js; node --check tests/utils.test.js; node --check tests/api.test.js
```
Or using npm (if PowerShell blocks `npm.ps1`, use `npm.cmd`):
```powershell
npm.cmd run check
```

### Run automated unit and API tests
```powershell
node --test tests/utils.test.js tests/api.test.js
```
Or:
```powershell
npm.cmd test
```

### Test Coverage
- Valid GitHub username lookup & trimming
- Invalid/empty username validation
- HTTP `404` (`User Not Found`)
- Missing/null profile fields sanitization
- Empty repository list handling
- HTTP `403` and `429` rate-limit detection with reset timestamp
- Network failures & invalid JSON/payload responses
- Latest five repositories sorting & UTC date formatting (`25 Jan 2023`)
- Battle Mode winner, loser, tie, and partial/double failure handling
- Safe star summation via `Array.reduce()` and concurrent fetching via `Promise.all()`

> **Note:** Unauthenticated requests to the live GitHub REST API are subject to GitHub's rate limit (typically 60 requests per hour per IP). When running in an offline or rate-limited environment, automated tests rely on mock `fetch` responses.

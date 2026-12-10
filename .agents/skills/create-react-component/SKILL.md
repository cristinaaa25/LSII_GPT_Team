---
name: create-react-component
description: Create a React + TypeScript component (and its data hook if it calls the API) with Jest + Testing Library tests. Use when adding UI to the frontend.
---

# Create a React component

1. Read the user story in `REQUIREMENT.md` and the rules in `frontend/AGENTS.md`.
2. Check `prompts/` for an approved prompt for this task and follow it.
3. If the component needs backend data, create a hook `src/hooks/useXxx.ts`:
   * URL built with `getEnv().API_BASE_URL`.
   * Returns `{ data, loading, error }` with typed data.
4. Create the file under the matching feature folder:
   * Route-level page: `src/pages/<feature>/<Name>.tsx` (`auth`, `videos`, `playlists`, `subscriptions`, `profile`,
     or `analytics`).
   * Reusable or feature sub-component: `src/components/<feature>/<Name>.tsx` (`auth`, `videos`, `playlists`,
     `subscriptions`, `analytics`, `layout`, or `ui`).
   Use a function component, `interface Props`, Bootstrap classes, and explicit loading / error / empty states.
5. Create the colocated test at `src/pages/<feature>/__tests__/<Name>.test.tsx` (for pages) or
   `src/components/<feature>/__tests__/<Name>.test.tsx` (for components):
   * Mock axios (`jest.mock('axios')`) or `fetchMock`; never hit the real API.
   * Query by role/text; cover success, loading, error and empty states and user interactions.
6. From `frontend/`, run `npm run lint-fix`, then `npm run test` and `npm run build` until green
   (75% coverage threshold).
7. If AI generated the code, run the `save-ai-prompt` skill.

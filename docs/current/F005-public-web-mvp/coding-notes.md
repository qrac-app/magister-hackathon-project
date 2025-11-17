# Coding Notes — F005 T02 Game Discovery & Normalization

Date: 2025-11-17 • Coder

Branch/worktree for this task:
- Branch: `feat/F005-public-web-mvp--T02-game-discovery`
- Worktree: `../magister-F005-game-discovery`

## Scope & non-goals

- In scope:
  - Convex action to detect/normalize the game from a question using OpenAI.
  - Web API route `/api/ask` that orchestrates detection + Convex RAG ask.
  - Web index route wiring to the new API and handling 200/404/400 semantics.
- Out of scope:
  - Any Admin app changes.
  - New dependencies or infra/config changes.
  - Disambiguation UI for multiple candidate games (single-game resolution only).

## Target behavior (end-to-end)

1. User asks “How do I score cities in Carcassonne?” in the web chat.
2. `/api/ask`:
   - Calls Convex `detectGameForQuestion({ questionText })`.
   - Gets back one of:
     - `status: 'ok'` with canonical gameTitle ID and metadata.
     - `status: 'not_in_db'` with a normalized game name.
     - `status: 'unidentifiable'`.
   - For `ok`, calls Convex `askGameQuestion` with the title’s canonical edition and returns `{ answer, citations, game }`.
   - For `not_in_db`, returns 404 with `{ code: 'game_not_in_db', gameName }`.
   - For `unidentifiable`, returns 400 with `{ code: 'unidentifiable' }`.
3. Web index route:
   - On 200: updates `currentGame` from `game`, shows `AnswerCard`.
   - On 404: shows `NotFoundCard` (type `'not-in-db'`) with `gameName` and waitlist email flow.
   - On 400: shows `NotFoundCard` (type `'unidentifiable'`).

## Convex: detection action design

File: `convex/ask.ts` (same module as existing `askGameQuestion`).

Add a new `action` (public):

- Signature:
  - Args: `{ questionText: string }`.
  - Returns:

    ```ts
    type DetectGameResult =
      | {
          status: 'ok'
          gameTitleId: Id<'gameTitles'>
          gameTitle: string
          coverImage?: string
        }
      | {
          status: 'not_in_db'
          gameName: string
        }
      | {
          status: 'unidentifiable'
        }
    ```

- Implementation notes:
  - Normalize question:
    - `const question = questionText.trim();`
    - If empty → return `{ status: 'unidentifiable' }`.
  - Query `gameTitles` (Convex):
    - Include **all** titles (both active and inactive) so we can:
      - Recognize titles that are still ingesting/inactive.
      - Later use `isActive` as the gate for “queryable vs coming soon”.
    - Fields needed: `_id`, `name`, `imageUrl`, `isActive`.
  - Build a simple list for the model:

    ```ts
    const gamesForModel = titles.map(t => ({ id: t._id, name: t.name }));
    ```

  - Call OpenAI via `callOpenAI` from `@magister/openai-client`:
    - System: “You identify which board game a user is asking about, given their question and a list of known games.”
    - Prompt content (conceptually):

      ```text
      You are helping identify which board game a user is asking about.

      You are given the user question and a list of known games.

      Known games (titles):
      1. <name> (id: <id>)
      2. ...

      Return exactly one JSON object with this shape:

      {
        "classification": "clear_match" | "no_match" | "not_board_game",
        "gameId": string | null,
        "normalizedTitle": string | null
      }

      Rules:
      - "clear_match": Question is clearly about exactly one known game.
        - "gameId" must be exactly one of the IDs from the list above.
        - "normalizedTitle" may be that game's name, or null.
      - "no_match": Question is about a board game, but none of the known titles fit.
        - "gameId" must be null.
        - "normalizedTitle" must be your best-guess game title (can be a game not in the list).
      - "not_board_game": Question is not about a board game, or you cannot identify any game.
        - "gameId" must be null.
        - "normalizedTitle" must be null.

      If you are uncertain, choose "not_board_game" with both fields null.

      Question: "<user question>"
      ```

    - Call parameters:
      - `prompt`: assembled text as above.
      - `temperature: 0`.
      - `maxOutputTokens`: ~256.

  - Parse the model response:
    - Reuse the same pattern as `parseModelResponse` in `ask.ts`:
      - Extract the JSON snippet between the first `{` and last `}`.
      - `JSON.parse` into `{ classification, gameId, normalizedTitle }`.
    - Defensive defaults:
      - On parsing error: treat as `{ classification: 'no_match', gameId: null, normalizedTitle: null }`.
      - If `classification` is not one of the allowed strings, treat as `'no_match'`.
  - Map OpenAI output to `DetectGameResult`:
    - If `classification === 'not_board_game'`:
      - Return `{ status: 'unidentifiable' }`.
    - Else if `classification === 'no_match'`:
      - If `normalizedTitle` is a non-empty string:
        - Return `{ status: 'not_in_db', gameName: normalizedTitle }`.
      - Else:
        - Treat as unidentifiable: `{ status: 'unidentifiable' }`.
    - Else (`classification === 'clear_match'`):
      - Validate `gameId`:
        - Must be a string matching one of the `_id` values in `gameTitles`.
      - If no matching title is found:
        - Return `{ status: 'unidentifiable' }` (model error).
      - If found:
        - If `title.isActive === true`:
          - Return `{ status: 'ok', gameTitleId: title._id, gameTitle: title.name, coverImage: title.imageUrl ?? undefined }`.
        - If `title.isActive === false`:
          - Return `{ status: 'not_in_db', gameName: title.name }` (detected game, but still ingesting / not queryable).

## Web: `/api/ask` orchestration

File: `apps/web/src/routes/api.ask.ts`.

Current: stubbed `RESPONSES` keyed by `gameId`.  
Target: no `gameId` from client; call Convex detection + Convex `askGameQuestion`.

- Input schema:

  ```ts
  const askInputSchema = z.object({
    text: z.string().min(1),
  })
  ```

- Handler steps (pseudocode-level):

  1. Parse `{ text }` with zod.
  2. Create a Convex client for server-side calls (pattern similar to `apps/admin/src/routes/api/webhooks/reducto.ts` using `ConvexHttpClient` and `env.VITE_CONVEX_URL`), or reuse any existing server-side Convex integration.
  3. Call detection:

     ```ts
     const detection = await client.action(api.ask.detectGameForQuestion, {
       questionText: text,
     })
     ```

  4. Branch:
     - `detection.status === 'unidentifiable'`:
       - Return `400` with JSON `{ code: 'unidentifiable' }`.
     - `detection.status === 'not_in_db'`:
       - Return `404` with JSON `{ code: 'game_not_in_db', gameName: detection.gameName }`.
     - `detection.status === 'ok'`:
       - Call Convex `askGameQuestion`:

         ```ts
         const result = await client.action(api.ask.askGameQuestion, {
           // Implementation detail: editionId selection can remain internal to Convex;
           // treat gameTitleId as the canonical handle for the UX layer.
           // If askGameQuestion currently takes editionId, map title->edition in Convex.
           editionId: /* derived inside Convex or via an internal helper */,
           question: text,
         })
         ```

       - Build response JSON for the web:

         ```ts
         type AskResponse = {
           ruling: string
           answer: string
           citations: {
             documentTitle: string
             pageStart?: number
             pageEnd?: number
             sectionPath?: string
           }[]
           game: {
             id: string           // choose a stable identifier (e.g., gameTitleId)
             title: string        // detection.gameTitle
             editionLabel: string // for now can be a simple label; refine later
             coverImage?: string
           }
         }
         ```

       - Return `200` with this payload.

- Error handling:
  - For unexpected Convex/OpenAI failures, log and return `500` with `{ code: 'internal_error' }`.

## Web index route wiring

File: `apps/web/src/routes/index.tsx`.

Current:
- Uses `useReadyGamesStub()` and local detection stubs (`detectGameFromQuestion`, `detectGameNameFromQuestion`).
- Calls `askGameQuestion({ data: { gameId, text } })` where `askGameQuestion` is a Start `createServerFn` wrapping the stubbed `/api/ask`.

Target:
- `askGameQuestion` server fn accepts `{ text }` only.
- Response body matches `AskResponse` above (no `gameId` input from client).

Key changes for `WebMVPShell`:

- Request:

  ```ts
  const response = await askGameQuestion({ data: { text: question } })
  ```

  - No `gameId` derived on the client.

- Success (HTTP 200):
  - `response` contains `{ ruling, answer, citations, game }`.
  - Set `currentGame` from `response.game`.
  - Set `answer`:

    ```ts
    setAnswer({
      text: response.answer,
      citations: response.citations.map((c) => ({
        ...c,
        // keep or refine URL stub later
      })),
      gameContext: {
        id: response.game.id,
        name: response.game.title,
        edition: response.game.editionLabel,
        coverImage: response.game.coverImage,
      },
    })
    ```

  - Clear `notFound` and `error`.

- 404 (`code: 'game_not_in_db'`):
  - Parse JSON body and read `gameName`.
  - Set:

    ```ts
    setNotFound({ type: 'not-in-db', gameName })
    setAnswer(null)
    ```

  - Keep `currentGame` as-is (header/background stay on the last known game, or remain neutral).

- 400 (`code: 'unidentifiable'`):
  - Set:

    ```ts
    setNotFound({ type: 'unidentifiable' })
    setAnswer(null)
    ```

  - Keep `currentGame` as-is.

- Other errors:
  - Use existing `setError('Something went wrong. Please try again.')` logic; clear `answer`/`notFound`.

- Waitlist:
  - `handleEmailSubmit` remains the same but now receives a normalized `gameName` from backend:

    ```ts
    await addToWaitlist({ email, gameName: notFound.gameName })
    ```

  - This ensures `submissionRequests.gameName` stores a consistent name:
    - Canonical DB name when we know the title but it is inactive.
    - Model-normalized title when the title is completely unknown to the system.

- Stubs:
  - Remove or comment out `detectGameFromQuestion` and `detectGameNameFromQuestion`.
  - Remove the local `RESPONSES` stub (now replaced by Convex + OpenAI).

## Test scenarios (manual)

1. **Known, active game**
   - Question: “How do I score cities in Carcassonne?”
   - `gameTitles` contains Carcassonne with `isActive === true`.
   - Expect:
     - `/api/ask` → 200 with `game.title === "Carcassonne"`.
     - Web shows answer; header and background reflect Carcassonne.
2. **Known but inactive game (ingesting / not ready)**
   - `gameTitles` row exists for a game with `isActive === false`.
   - Question: direct reference to that game.
   - Expect:
     - Detection returns `status: 'not_in_db', gameName: <canonical DB name>`.
     - `/api/ask` → 404 `{ code: 'game_not_in_db', gameName: <canonical> }`.
     - Web shows `NotFoundCard` with that name; waitlist email writes `submissionRequests.gameName = <canonical>`.
3. **Unknown game (board-game-ish)**
   - Question: “How do I win in MadeUpGame 3000?”
   - No `gameTitles` row for this name.
   - Expect:
     - Model returns `classification: 'no_match', gameId: null, normalizedTitle: "MadeUpGame 3000"`.
     - Detection returns `status: 'not_in_db', gameName: "MadeUpGame 3000"`.
     - Web shows `NotFoundCard` with that name; waitlist stores that string.
4. **Non-board-game query**
   - Question: “How do I file my taxes?”
   - Expect:
     - Model returns `classification: 'not_board_game'`.
     - Detection returns `status: 'unidentifiable'`.
     - `/api/ask` → 400 `{ code: 'unidentifiable' }`.
     - Web shows `NotFoundCard` with type `unidentifiable`.

## Doc updates needed

- None anticipated beyond this file and `design.md`. No `structure.rules.json`, `commands.json`, or `quick.config.json` changes.

## Notes for Reviewer

- Confirm that detection only uses `gameTitles` (IDs, names, `isActive`, optional `imageUrl`) and does not depend on edition-level details for T02.
- Check that HTTP status codes and `code` values match the Planner spec:
  - 200 with answer + `game`.
  - 404 + `code: 'game_not_in_db'` with a meaningful `gameName`.
  - 400 + `code: 'unidentifiable'`.
- Ensure UI behaviors from F005 T01 (loading, query lifecycle, `NotFoundCard` UX) are preserved while removing local detection/answer stubs in favor of Convex + OpenAI.

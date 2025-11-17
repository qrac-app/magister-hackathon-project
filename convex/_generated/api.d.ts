/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as adminAuth from "../adminAuth.js";
import type * as adminCandidates from "../adminCandidates.js";
import type * as adminGameDetails from "../adminGameDetails.js";
import type * as adminQueue from "../adminQueue.js";
import type * as ask from "../ask.js";
import type * as embeddings from "../embeddings.js";
import type * as http from "../http.js";
import type * as ingest from "../ingest.js";
import type * as prepareGame from "../prepareGame.js";
import type * as rulebookParsing from "../rulebookParsing.js";
import type * as seed from "../seed.js";
import type * as todos from "../todos.js";
import type * as waitlist from "../waitlist.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  adminAuth: typeof adminAuth;
  adminCandidates: typeof adminCandidates;
  adminGameDetails: typeof adminGameDetails;
  adminQueue: typeof adminQueue;
  ask: typeof ask;
  embeddings: typeof embeddings;
  http: typeof http;
  ingest: typeof ingest;
  prepareGame: typeof prepareGame;
  rulebookParsing: typeof rulebookParsing;
  seed: typeof seed;
  todos: typeof todos;
  waitlist: typeof waitlist;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};

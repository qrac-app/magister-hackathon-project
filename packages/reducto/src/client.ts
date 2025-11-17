import {
  type CreateReductoClientOptions,
  type ReductoJobDetails,
  type ReductoParseResponse,
  type StartParseOptions,
} from "./types";

const DEFAULT_BASE_URL = "https://platform.reducto.ai";

const DEFAULT_RETRIEVAL = {
  chunking: {
    chunk_mode: "page_sections",
  },
  embedding_optimized: true,
};

const DEFAULT_SETTINGS = {
  persist_results: true,
  force_url_result: true,
};

const DEFAULT_FORMATTING = {
  add_page_markers: false,
  merge_tables: false,
};

const DEFAULT_SPREADSHEET = {
  split_large_tables: {
    enabled: true,
    size: 50,
  },
};

function mergeOverrides<T extends Record<string, unknown>>(
  defaults: T,
  overrides?: Record<string, unknown>
): T {
  if (!overrides) {
    return defaults;
  }
  return {
    ...defaults,
    ...overrides,
  };
}

export function createReductoClient({
  apiKey,
  baseUrl = DEFAULT_BASE_URL,
  fetchFn = globalThis.fetch?.bind(globalThis),
}: CreateReductoClientOptions) {
  if (!apiKey) {
    throw new Error("Reducto API key is required");
  }
  if (!fetchFn) {
    throw new Error("A fetch implementation must be provided");
  }

  async function submitParseRequest(
    options: StartParseOptions
  ): Promise<ReductoParseResponse> {
    const { inputUrl, metadata, overrides } = options;

    if (!inputUrl) {
      throw new Error("A document URL is required for Reducto parsing");
    }

    const asyncConfig: Record<string, unknown> = {
      webhook: {
        mode: "svix",
        ...(metadata ? { metadata } : {}),
      },
    };
    if (metadata) {
      asyncConfig.metadata = metadata;
    }

    const payload: Record<string, unknown> = {
      input: inputUrl,
      retrieval: mergeOverrides({ ...DEFAULT_RETRIEVAL }, overrides?.retrieval),
      settings: mergeOverrides({ ...DEFAULT_SETTINGS }, overrides?.settings),
      formatting: mergeOverrides(
        { ...DEFAULT_FORMATTING },
        overrides?.formatting
      ),
      spreadsheet: mergeOverrides(
        { ...DEFAULT_SPREADSHEET },
        overrides?.spreadsheet
      ),
      async: asyncConfig,
    };

    if (overrides?.enhance) {
      payload.enhance = overrides.enhance;
    }

    const response = await fetchFn(
      `${baseUrl.replace(/\/$/, "")}/parse_async`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      }
    );

    if (!response.ok) {
      const text = await response.text();
      throw new Error(
        `Reducto parse_async failed with status ${response.status}: ${text}`
      );
    }

    const body = (await response.json()) as ReductoParseResponse;
    return body;
  }

  return {
    startParse: submitParseRequest,
    getJob: async (jobId: string): Promise<ReductoJobDetails> => {
      if (!jobId) {
        throw new Error("A Reducto job id is required");
      }
      const response = await fetchFn(
        `${baseUrl.replace(/\/$/, "")}/job/${jobId}`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${apiKey}`,
          },
        }
      );
      if (!response.ok) {
        const text = await response.text();
        throw new Error(
          `Failed to fetch Reducto job ${jobId}: ${response.status} ${text}`
        );
      }
      return (await response.json()) as ReductoJobDetails;
    },
  };
}

export type ReductoClient = ReturnType<typeof createReductoClient>;

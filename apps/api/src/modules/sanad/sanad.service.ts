import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common";
import {
  ALL_ARABIC_SOURCES,
  ARABIC_BRANCH_LABELS,
  ARABIC_BRANCH_SOURCES,
} from "./sanad.scope";
import {
  SanadClient,
  SanadError,
  type SanadExtractPassage,
} from "./sanad.client";
import { SanadScopeService, type SanadRequester } from "./sanad.scope.service";

/**
 * SANAD microservice facade.
 *
 * The LMS never talks to SANAD from the browser. This service is the single
 * server-side gateway: it resolves the branch scope (never trusts the client
 * for it), normalizes the FastAPI response, and converts transport failures
 * into Nest exceptions the web app can render honestly.
 */

export interface SanadServiceStatus {
  service: "SANAD";
  status: "ok" | "degraded" | "down";
  qdrantOk: boolean;
  dbOk: boolean;
  latencyMs: number;
  checkedAt: string;
}

export interface SanadAskResult {
  passages: SanadExtractPassage[];
  citedChunkIds: string[];
  retrievalMs: number;
  branch: string;
  engine: {
    chunkerType: string;
    rerankerUsed: string;
    queryExpansion: boolean;
  };
}

export interface SanadLibraryBranch {
  id: string;
  label: string;
  sourceCount: number;
}

export interface SanadLibrary {
  branches: SanadLibraryBranch[];
  totalSources: number;
  engine: {
    extractive: true;
    generation: false;
  };
}

@Injectable()
export class SanadService {
  private readonly logger = new Logger(SanadService.name);

  constructor(
    private readonly client: SanadClient,
    private readonly scope: SanadScopeService,
  ) {}

  /**
   * Dependency-aware health probe. A status check must never take the page
   * down with it: an unreachable SANAD returns `down` instead of throwing.
   */
  async status(): Promise<SanadServiceStatus> {
    const started = Date.now();
    try {
      const health = await this.client.health();
      return {
        service: "SANAD",
        status: health.qdrant_ok && health.db_ok ? "ok" : "degraded",
        qdrantOk: Boolean(health.qdrant_ok),
        dbOk: Boolean(health.db_ok),
        latencyMs: Date.now() - started,
        checkedAt: new Date().toISOString(),
      };
    } catch (e) {
      this.logger.warn(
        `SANAD health probe failed: ${e instanceof Error ? e.message : "unknown"}`,
      );
      return {
        service: "SANAD",
        status: "down",
        qdrantOk: false,
        dbOk: false,
        latencyMs: Date.now() - started,
        checkedAt: new Date().toISOString(),
      };
    }
  }

  /**
   * Public description of the knowledge library: which branches exist and how
   * many real sources each one searches. Derived from sanad.scope.ts, so it
   * cannot drift from the scope actually used at query time.
   */
  library(): SanadLibrary {
    return {
      branches: Object.entries(ARABIC_BRANCH_SOURCES).map(([id, sources]) => ({
        id,
        label: ARABIC_BRANCH_LABELS[id] ?? id,
        sourceCount: sources.length,
      })),
      totalSources: ALL_ARABIC_SOURCES.length,
      engine: { extractive: true, generation: false },
    };
  }

  /**
   * Extractive evidence search, shared by the student and teacher consoles.
   * Branch scope resolves HERE through sanad.scope.ts; an unknown or empty
   * branch returns no passages instead of silently searching everything.
   */
  async ask(
    tenantId: string,
    requester: SanadRequester,
    question: string,
    branch?: string,
    topK?: number,
  ): Promise<SanadAskResult> {
    const clean = question.trim();
    if (!clean) {
      throw new BadRequestException("question must not be empty");
    }
    const sourceIds = await this.scope.resolve(tenantId, branch, requester);
    if (!sourceIds.length) {
      return {
        passages: [],
        citedChunkIds: [],
        retrievalMs: 0,
        branch: branch ?? "all",
        engine: {
          chunkerType: "hierarchical",
          rerankerUsed: "none",
          queryExpansion: false,
        },
      };
    }
    const limit = Math.min(20, Math.max(1, Math.trunc(topK ?? 5) || 5));
    try {
      const result = await this.client.queryExtract(clean, {
        topK: limit,
        sourceIds,
      });
      return {
        passages: result.passages,
        citedChunkIds: result.cited_chunk_ids,
        retrievalMs: result.retrieval_ms,
        branch: branch ?? "all",
        engine: {
          chunkerType: result.chunker_type ?? "hierarchical",
          rerankerUsed: result.reranker_used ?? "none",
          queryExpansion: Boolean(result.query_expansion_enabled),
        },
      };
    } catch (e) {
      if (e instanceof SanadError) {
        if (e.status === 422) {
          throw new BadRequestException("SANAD rejected the question");
        }
        this.logger.warn(`SANAD ask failed (${e.status}): ${e.detail}`);
      } else {
        this.logger.warn(
          `SANAD ask failed: ${e instanceof Error ? e.message : "unknown"}`,
        );
      }
      throw new ServiceUnavailableException(
        "SANAD evidence service is temporarily unavailable",
      );
    }
  }
}

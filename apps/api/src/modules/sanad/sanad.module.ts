import { Module } from "@nestjs/common";
import { SanadClient } from "./sanad.client";
import { SanadController } from "./sanad.controller";
import { SanadService } from "./sanad.service";
import { SanadScopeService } from "./sanad.scope.service";
import { SanadIngestService } from "./sanad.ingest.service";
import { SanadRegistryService } from "./sanad.registry.service";
import { SanadCourseSyncService } from "./sanad.course-sync.service";

/**
 * SANAD integration module.
 *
 * SANAD itself is an independent FastAPI microservice (Qdrant + SQLite).
 * This module owns the only HTTP client, the server-side scope resolution,
 * the LMS registry of ingested material, and the shared console endpoints.
 * It shares no database or code with the SANAD deployment.
 */
@Module({
  controllers: [SanadController],
  providers: [
    SanadClient,
    SanadService,
    SanadScopeService,
    SanadIngestService,
    SanadRegistryService,
    SanadCourseSyncService,
  ],
  exports: [SanadClient, SanadScopeService, SanadIngestService],
})
export class SanadModule {}

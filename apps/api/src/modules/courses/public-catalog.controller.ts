import { Controller, Get } from "@nestjs/common";
import { CoursesService } from "./courses.service";

/**
 * Public cross-tenant catalog.
 *
 * Unlike `/v1/public/courses`, which is scoped to the host tenant, this
 * endpoint is the shared platform catalog: it reads PUBLIC + PUBLISHED
 * courses from every active tenant through the existing tenant-scoped RLS
 * session, then returns only public catalog fields. No private rows, prices
 * from another tenant's private courses, enrollment data or lesson content
 * leave the API.
 */
@Controller("v1/public/catalog")
export class PublicCatalogController {
  constructor(private readonly coursesService: CoursesService) {}

  @Get()
  async getCatalog() {
    return { data: await this.coursesService.getPublicCatalog() };
  }
}

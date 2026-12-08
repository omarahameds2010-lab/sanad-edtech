import {
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Request,
} from "@nestjs/common";
import {
  CanReadNotifications,
  CanUpdateNotifications,
} from "../authorization/authorization.decorators";
import { NotificationsService } from "./notifications.service";

/**
 * The signed-in user's own notifications. There is no cross-user endpoint:
 * the user id always comes from the JWT, never from the URL.
 */
@Controller("v1/notifications")
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  @CanReadNotifications()
  async list(
    @Request() req,
    @Query("unread") unread?: string,
    @Query("limit") limit?: string,
    @Query("type") type?: string,
    @Query("read") read?: string,
    @Query("cursor") cursor?: string,
  ) {
    const parsedLimit = Number.parseInt(limit ?? "", 10);
    return this.notificationsService.list(req.tenantId, req.user.sub, {
      unreadOnly: unread === "true" || unread === "1",
      limit: Number.isInteger(parsedLimit) ? parsedLimit : undefined,
      type,
      read,
      cursor,
    });
  }

  @Post("read-all")
  @HttpCode(200)
  @CanUpdateNotifications()
  async markAllRead(@Request() req) {
    return this.notificationsService.markAllRead(req.tenantId, req.user.sub);
  }

  @Post(":notificationId/read")
  @HttpCode(200)
  @CanUpdateNotifications()
  async markRead(
    @Request() req,
    @Param("notificationId") notificationId: string,
  ) {
    const notification = await this.notificationsService.markRead(
      req.tenantId,
      req.user.sub,
      notificationId,
    );
    return { notification };
  }
}

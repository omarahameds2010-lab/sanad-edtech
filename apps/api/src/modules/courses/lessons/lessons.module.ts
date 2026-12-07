import { Module } from "@nestjs/common";
import { LessonsService } from "./lessons.service";
import {
  LessonsController,
  StudentLessonsController,
} from "./lessons.controller";
import { NotificationsModule } from "../../notifications/notifications.module";

@Module({
  imports: [NotificationsModule],
  controllers: [LessonsController, StudentLessonsController],
  providers: [LessonsService],
  exports: [LessonsService],
})
export class LessonsModule {}

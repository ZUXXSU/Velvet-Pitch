import { Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { notificationSchema, notificationsQuerySchema, type NotificationsQuery } from '@velvet/shared';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Serialize } from '../../../common/decorators/serialize.decorator.js';
import { UuidParam, ZodQuery } from '../../../common/zod.js';
import { NotificationService } from './notification.service.js';

@ApiTags('notifications')
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationService) {}

  @Get()
  list(@CurrentUser('userId') userId: string, @Query(ZodQuery(notificationsQuerySchema)) query: NotificationsQuery) {
    return this.notifications.list(userId, query);
  }

  @Patch(':id/read')
  @Serialize(notificationSchema)
  read(@CurrentUser('userId') userId: string, @Param('id', UuidParam()) id: string) {
    return this.notifications.markRead(userId, id);
  }

  @Post('read-all')
  @HttpCode(200)
  readAll(@CurrentUser('userId') userId: string) {
    return this.notifications.markAllRead(userId);
  }
}

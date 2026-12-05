import { Injectable, type OnModuleInit } from '@nestjs/common';
import { JobRegistry } from '../../infra/queue/job-registry.js';
import { CalendarService } from './calendar.service.js';

@Injectable()
export class CreatorToolsJobsRegistrar implements OnModuleInit {
  constructor(
    private readonly registry: JobRegistry,
    private readonly calendar: CalendarService,
  ) {}

  onModuleInit(): void {
    this.registry.register('notify', 'creator-calendar-reminders', () => this.calendar.runReminders());
    this.registry.registerScheduler({ queue: 'notify', id: 'creator-calendar-reminders', name: 'creator-calendar-reminders', every: 15 * 60_000 });
  }
}

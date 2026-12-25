import { Controller, Get } from '@nestjs/common';
import { Public } from './common/auth.guard.js';
import { DbService } from './db/db.service.js';

@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly db: DbService) {}

  @Get()
  async check() {
    await this.db.row('select 1 as ok');
    return { ok: true };
  }
}

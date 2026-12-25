import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import { ApplicationsController } from './applications/applications.controller.js';
import { ApplicationsService } from './applications/applications.service.js';
import { AuthController } from './auth/auth.controller.js';
import { AuthService } from './auth/auth.service.js';
import { AuthGuard } from './common/auth.guard.js';
import { config } from './config.js';
import { DbService } from './db/db.service.js';
import { HealthController } from './health.controller.js';
import { ResumesController } from './resumes/resumes.controller.js';
import { ResumesService } from './resumes/resumes.service.js';
import { FilesController } from './storage/files.controller.js';
import { StorageService } from './storage/storage.service.js';

@Module({
  imports: [
    JwtModule.registerAsync({ useFactory: () => ({ secret: config.jwtSecret }) }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 60 }]),
  ],
  controllers: [HealthController, AuthController, ResumesController, ApplicationsController, FilesController],
  providers: [
    DbService, StorageService, AuthService, ResumesService, ApplicationsService,
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
})
export class AppModule {}

import { Controller, Get, Param, StreamableFile } from '@nestjs/common';
import { Public } from '../common/auth.guard.js';
import { StorageService } from './storage.service.js';

/** Only used with STORAGE_DRIVER=local. The token in the URL is the permission. */
@Public()
@Controller('files')
export class FilesController {
  constructor(private readonly storage: StorageService) {}

  @Get(':token')
  async open(@Param('token') token: string) {
    const file = await this.storage.readLocal(token);
    return new StreamableFile(file.body, {
      type: file.mimeType,
      disposition: `inline; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
    });
  }
}

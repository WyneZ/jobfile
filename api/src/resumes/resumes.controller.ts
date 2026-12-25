import {
  BadRequestException, Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe,
  Patch, Post, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Transform } from 'class-transformer';
import { Length } from 'class-validator';
import { type AuthUser, CurrentUser } from '../common/auth.guard.js';
import { MAX_FILE_BYTES } from '../config.js';
import { ResumesService } from './resumes.service.js';

class LabelDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @Length(1, 80, { message: 'Give this CV a name, up to 80 characters.' })
  label: string;
}

@Controller('resumes')
export class ResumesController {
  constructor(private readonly resumes: ResumesService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) { return this.resumes.list(user.id); }

  @Post()
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_FILE_BYTES, files: 1 } }))
  upload(@CurrentUser() user: AuthUser, @Body() dto: LabelDto, @UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('Choose a PDF or DOCX file.');
    return this.resumes.upload(user.id, dto.label, file);
  }

  @Get(':id/link')
  link(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.resumes.link(user.id, id); }

  @Patch(':id')
  rename(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: LabelDto) {
    return this.resumes.rename(user.id, id, dto.label);
  }

  @HttpCode(204)
  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.resumes.remove(user.id, id); }
}

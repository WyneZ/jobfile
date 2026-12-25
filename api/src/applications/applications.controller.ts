import { Body, Controller, Delete, Get, Header, HttpCode, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { type AuthUser, CurrentUser } from '../common/auth.guard.js';
import { ApplicationDto, ListQuery, SameCompanyQuery, StatusDto, TodayDto } from './applications.dto.js';
import { ApplicationsService } from './applications.service.js';

@Controller('applications')
export class ApplicationsController {
  constructor(private readonly applications: ApplicationsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: ListQuery) { return this.applications.list(user.id, query); }

  @Get('same-company')
  sameCompany(@CurrentUser() user: AuthUser, @Query() query: SameCompanyQuery) {
    return this.applications.sameCompany(user.id, query.company);
  }

  @Get('export.csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  csv(@CurrentUser() user: AuthUser) { return this.applications.csv(user.id); }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.applications.get(user.id, id); }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: ApplicationDto) { return this.applications.create(user.id, dto); }

  @Put(':id')
  update(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ApplicationDto) {
    return this.applications.update(user.id, id, dto);
  }

  @HttpCode(200)
  @Post(':id/status')
  setStatus(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: StatusDto) {
    return this.applications.setStatus(user.id, id, dto.status, dto.today);
  }

  @HttpCode(200)
  @Post(':id/follow-up')
  followedUp(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: TodayDto) {
    return this.applications.followedUp(user.id, id, dto.today);
  }

  @HttpCode(204)
  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.applications.remove(user.id, id); }
}

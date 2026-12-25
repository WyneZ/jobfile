import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { FOLLOW_UP_DAYS } from '../config.js';
import { DbService, isForeignKeyViolation, type Queryable } from '../db/db.service.js';
import type { ApplicationDto, ListQuery, Status } from './applications.dto.js';

const SUMMARY = `
  a.id, c.name as company, a.position, a.source, a.location, a.status,
  a.applied_at as "appliedAt", a.followed_up_at as "followedUpAt", a.created_at as "createdAt",
  a.resume_id as "resumeId", r.label as "resumeLabel"`;
const FROM = `
  from jobfile.applications a
  join jobfile.companies c on c.id = a.company_id
  left join jobfile.resumes r on r.id = a.resume_id`;
const NEEDS_FOLLOW_UP = (today: string) => `
  (a.status = 'applied' and coalesce(a.followed_up_at, a.applied_at) <= ${today}::date - ${FOLLOW_UP_DAYS})`;

@Injectable()
export class ApplicationsService {
  constructor(private readonly db: DbService) {}

  async list(userId: string, query: ListQuery) {
    const params: unknown[] = [userId, query.today];
    const where = ['a.user_id = $1'];
    if (query.status) where.push(`a.status = $${params.push(query.status)}`);
    if (query.followUp === 'true') where.push(NEEDS_FOLLOW_UP('$2'));
    if (query.q?.trim()) {
      const like = `%${query.q.trim().replace(/[\\%_]/g, '\\$&')}%`;
      const n = params.push(like);
      where.push(`(c.name ilike $${n} or a.position ilike $${n} or a.jd_text ilike $${n} or r.label ilike $${n})`);
    }
    const [items, counts] = await Promise.all([
      this.db.rows(
        `select ${SUMMARY}, ${NEEDS_FOLLOW_UP('$2')} as "needsFollowUp" ${FROM}
         where ${where.join(' and ')}
         order by coalesce(a.applied_at, a.created_at::date) desc, a.created_at desc`, params),
      this.counts(userId, query.today),
    ]);
    return { items, counts };
  }

  private async counts(userId: string, today: string) {
    return this.db.row(
      `select count(*)::int as total,
              count(*) filter (where status = 'saved')::int as saved,
              count(*) filter (where status = 'applied')::int as applied,
              count(*) filter (where status = 'interview')::int as interview,
              count(*) filter (where status = 'offer')::int as offer,
              count(*) filter (where status = 'rejected')::int as rejected,
              count(*) filter (where ${NEEDS_FOLLOW_UP('$2')})::int as "followUp"
       from jobfile.applications a where user_id = $1`, [userId, today]);
  }

  /** Past applications to a company, ignoring case, spaces and punctuation. */
  sameCompany(userId: string, company: string) {
    return this.db.rows(
      `select ${SUMMARY} ${FROM}
       where a.user_id = $1
         and regexp_replace(lower(c.name), '[[:space:][:punct:]]', '', 'g')
           = regexp_replace(lower($2), '[[:space:][:punct:]]', '', 'g')
       order by a.created_at desc limit 10`, [userId, company]);
  }

  async get(userId: string, id: string) {
    const item = await this.db.row<{ id: string }>(
      `select ${SUMMARY}, a.jd_text as "jdText", a.job_url as "jobUrl", a.notes, r.file_name as "resumeFileName" ${FROM}
       where a.user_id = $1 and a.id = $2`, [userId, id]);
    if (!item) throw new NotFoundException('Application not found.');
    const history = await this.db.rows(
      `select from_status as "from", to_status as "to", changed_at as "at"
       from jobfile.status_history where application_id = $1 order by id`, [id]);
    return { ...item, history };
  }

  async create(userId: string, dto: ApplicationDto) {
    const id = await this.guardLinks(() => this.db.transaction(async (tx) => {
      const companyId = await this.companyId(tx, userId, dto.company);
      const inserted = await tx.query(
        `insert into jobfile.applications
           (user_id, company_id, resume_id, position, jd_text, job_url, source, location, notes, status, applied_at)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) returning id`,
        [userId, companyId, dto.resumeId, dto.position, dto.jdText, dto.jobUrl, dto.source, dto.location, dto.notes, dto.status, dto.appliedAt]);
      const newId = inserted.rows[0].id as string;
      await this.record(tx, newId, null, dto.status);
      return newId;
    }));
    return this.get(userId, id);
  }

  async update(userId: string, id: string, dto: ApplicationDto) {
    await this.guardLinks(() => this.db.transaction(async (tx) => {
      const before = await this.lock(tx, userId, id);
      const companyId = await this.companyId(tx, userId, dto.company);
      await tx.query(
        `update jobfile.applications set company_id = $3, resume_id = $4, position = $5, jd_text = $6, job_url = $7,
           source = $8, location = $9, notes = $10, status = $11, applied_at = $12, updated_at = now()
         where user_id = $1 and id = $2`,
        [userId, id, companyId, dto.resumeId, dto.position, dto.jdText, dto.jobUrl, dto.source, dto.location, dto.notes, dto.status, dto.appliedAt]);
      if (before !== dto.status) await this.record(tx, id, before, dto.status);
      await this.dropUnusedCompanies(tx, userId);
    }));
    return this.get(userId, id);
  }

  async setStatus(userId: string, id: string, status: Status, today: string) {
    await this.db.transaction(async (tx) => {
      const before = await this.lock(tx, userId, id);
      if (before === status) return;
      await tx.query(
        `update jobfile.applications
         set status = $3, updated_at = now(),
             applied_at = case when $3 = 'saved' then applied_at else coalesce(applied_at, $4::date) end
         where user_id = $1 and id = $2`, [userId, id, status, today]);
      await this.record(tx, id, before, status);
    });
    return this.get(userId, id);
  }

  async followedUp(userId: string, id: string, today: string) {
    const row = await this.db.row(
      'update jobfile.applications set followed_up_at = $3, updated_at = now() where user_id = $1 and id = $2 returning id',
      [userId, id, today]);
    if (!row) throw new NotFoundException('Application not found.');
    return this.get(userId, id);
  }

  async remove(userId: string, id: string) {
    await this.db.transaction(async (tx) => {
      const deleted = await tx.query('delete from jobfile.applications where user_id = $1 and id = $2', [userId, id]);
      if (!deleted.rowCount) throw new NotFoundException('Application not found.');
      await this.dropUnusedCompanies(tx, userId);
    });
  }

  async csv(userId: string) {
    const rows = await this.db.rows<Record<string, unknown>>(
      `select c.name as "Company", a.position as "Position", a.status as "Status", a.applied_at as "Applied on",
              r.label as "CV", r.file_name as "CV file", a.source as "Source", a.location as "Location",
              a.job_url as "Job link", a.notes as "Notes", a.jd_text as "Job description" ${FROM}
       where a.user_id = $1 order by a.created_at`, [userId]);
    const head = ['Company', 'Position', 'Status', 'Applied on', 'CV', 'CV file', 'Source', 'Location', 'Job link', 'Notes', 'Job description'];
    const lines = [head, ...rows.map((row) => head.map((key) => row[key]))];
    // The BOM makes Excel read Burmese text as UTF-8.
    return '\uFEFF' + lines.map((line) => line.map(csvCell).join(',')).join('\r\n');
  }

  private async lock(tx: Queryable, userId: string, id: string): Promise<Status> {
    const found = await tx.query('select status from jobfile.applications where user_id = $1 and id = $2 for update', [userId, id]);
    if (!found.rows[0]) throw new NotFoundException('Application not found.');
    return found.rows[0].status;
  }

  private async companyId(tx: Queryable, userId: string, name: string): Promise<string> {
    // "do update" rather than "do nothing", so the id comes back either way.
    const row = await tx.query(
      `insert into jobfile.companies (user_id, name) values ($1, $2)
       on conflict (user_id, lower(name)) do update set name = excluded.name returning id`, [userId, name]);
    return row.rows[0].id;
  }

  private record(tx: Queryable, id: string, from: Status | null, to: Status) {
    return tx.query('insert into jobfile.status_history (application_id, from_status, to_status) values ($1, $2, $3)', [id, from, to]);
  }

  private dropUnusedCompanies(tx: Queryable, userId: string) {
    return tx.query(
      `delete from jobfile.companies c where c.user_id = $1
       and not exists (select 1 from jobfile.applications a where a.company_id = c.id)`, [userId]);
  }

  /** A CV id that is missing or belongs to someone else breaks the foreign key. */
  private async guardLinks<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (isForeignKeyViolation(error)) throw new BadRequestException('That CV no longer exists. Choose another.');
      throw error;
    }
  }
}

export function csvCell(value: unknown): string {
  let text = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`; // stop spreadsheets running it as a formula
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

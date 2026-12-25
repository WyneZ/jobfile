import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { MAX_USER_BYTES } from '../config.js';
import { DbService, isForeignKeyViolation, isUniqueViolation } from '../db/db.service.js';
import { StorageService } from '../storage/storage.service.js';

const PDF = 'application/pdf';
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/** Trust the first bytes of the file, not the name or the browser's claim. */
export function detectType(body: Buffer, fileName: string): { mime: string; ext: string } | undefined {
  if (body.subarray(0, 5).toString('latin1') === '%PDF-') return { mime: PDF, ext: 'pdf' };
  const isZip = body.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
  if (isZip && fileName.toLowerCase().endsWith('.docx')) return { mime: DOCX, ext: 'docx' };
  return undefined;
}

// "got interview" looks at history, so a later rejection does not erase it.
const LIST = `
  select r.id, r.label, r.file_name as "fileName", r.size_bytes as "sizeBytes", r.created_at as "createdAt",
         count(a.id) filter (where a.status <> 'saved')::int as "sentCount",
         count(a.id) filter (where a.status <> 'saved' and exists (
           select 1 from jobfile.status_history h
           where h.application_id = a.id and h.to_status in ('interview', 'offer')))::int as "interviewCount"
  from jobfile.resumes r
  left join jobfile.applications a on a.resume_id = r.id
  where r.user_id = $1`;

@Injectable()
export class ResumesService {
  constructor(private readonly db: DbService, private readonly storage: StorageService) {}

  list(userId: string) {
    return this.db.rows(`${LIST} group by r.id order by r.created_at desc`, [userId]);
  }

  async upload(userId: string, label: string, file: { originalname: string; buffer: Buffer }) {
    // Multer reads names as latin1; this brings Burmese file names back.
    const fileName = Buffer.from(file.originalname, 'latin1').toString('utf8').slice(0, 200);
    const type = detectType(file.buffer, fileName);
    if (!type) throw new BadRequestException('Choose a PDF or DOCX file.');

    const sha256 = createHash('sha256').update(file.buffer).digest('hex');
    const key = `${userId}/${randomUUID()}.${type.ext}`;

    try {
      const id = await this.db.transaction(async (tx) => {
        // Lock the user row so parallel uploads cannot both slip under the quota.
        await tx.query('select 1 from jobfile.users where id = $1 for update', [userId]);
        const used = await tx.query('select coalesce(sum(size_bytes), 0)::bigint as total from jobfile.resumes where user_id = $1', [userId]);
        if (Number(used.rows[0].total) + file.buffer.length > MAX_USER_BYTES) {
          throw new BadRequestException('Your 50 MB of CV space is full. Delete a CV you have not sent.');
        }
        const inserted = await tx.query(
          `insert into jobfile.resumes (user_id, label, file_name, mime_type, storage_key, size_bytes, sha256)
           values ($1, $2, $3, $4, $5, $6, $7) returning id`,
          [userId, label, fileName, type.mime, key, file.buffer.length, sha256],
        );
        // Last step in the transaction: if the upload fails, the row goes too.
        await this.storage.put(key, file.buffer, type.mime);
        return inserted.rows[0].id as string;
      });
      return this.db.row(`${LIST} and r.id = $2 group by r.id`, [userId, id]);
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      const same = await this.db.row<{ label: string }>(
        'select label from jobfile.resumes where user_id = $1 and sha256 = $2', [userId, sha256]);
      throw new ConflictException(`This exact file is already saved as "${same?.label}".`);
    }
  }

  async rename(userId: string, id: string, label: string) {
    const row = await this.db.row('update jobfile.resumes set label = $3 where user_id = $1 and id = $2 returning id', [userId, id, label]);
    if (!row) throw new NotFoundException('CV not found.');
    return this.db.row(`${LIST} and r.id = $2 group by r.id`, [userId, id]);
  }

  async link(userId: string, id: string) {
    const row = await this.db.row<{ storage_key: string; file_name: string; mime_type: string }>(
      'select * from jobfile.resumes where user_id = $1 and id = $2', [userId, id]);
    if (!row) throw new NotFoundException('CV not found.');
    return { url: await this.storage.link(row.storage_key, row.file_name, row.mime_type) };
  }

  async remove(userId: string, id: string) {
    let row: { storage_key: string } | undefined;
    try {
      row = await this.db.row('delete from jobfile.resumes where user_id = $1 and id = $2 returning storage_key', [userId, id]);
    } catch (error) {
      if (isForeignKeyViolation(error)) {
        throw new ConflictException('This CV is attached to an application, so it stays as your record of what you sent.');
      }
      throw error;
    }
    if (!row) throw new NotFoundException('CV not found.');
    // The record is gone already; a leftover file is only wasted space.
    await this.storage.remove(row.storage_key).catch((error) => console.error(error));
  }
}

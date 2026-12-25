// npm run seed:demo — creates (or resets) the read-only demo account.
// Every company, person and job here is made up.
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { randomBytes } from 'node:crypto';
import { AppModule } from '../app.module.js';
import { ApplicationsService } from '../applications/applications.service.js';
import type { Status } from '../applications/applications.dto.js';
import { hashPassword } from '../auth/password.js';
import { ResumesService } from '../resumes/resumes.service.js';
import { StorageService } from '../storage/storage.service.js';
import { DbService } from './db.service.js';

const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
const db = app.get(DbService);
const resumes = app.get(ResumesService);
const applications = app.get(ApplicationsService);
const storage = app.get(StorageService);

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);

function pdf(title: string) {
  const stream = `BT /F1 22 Tf 60 760 Td (${title}) Tj 0 -30 Td /F1 12 Tf (Sample CV for the Jobfile demo.) Tj ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let out = '%PDF-1.4\n';
  const offsets = objects.map((body, i) => {
    const at = out.length;
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return at;
  });
  const xref = out.length;
  out += `xref\n0 6\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer << /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(out, 'latin1');
}

const old = await db.row<{ id: string }>('select id from jobfile.users where is_demo');
if (old) {
  const files = await db.rows<{ storage_key: string }>('select storage_key from jobfile.resumes where user_id = $1', [old.id]);
  await db.transaction(async (tx) => {
    await tx.query('delete from jobfile.applications where user_id = $1', [old.id]);
    await tx.query('delete from jobfile.users where id = $1', [old.id]);
  });
  for (const file of files) await storage.remove(file.storage_key);
}
const user = (await db.row<{ id: string }>(
  `insert into jobfile.users (email, name, password_hash, is_demo) values ('demo@jobfile.invalid', 'Demo', $1, true) returning id`,
  [await hashPassword(randomBytes(32).toString('hex'))]))!;

const cv: Record<string, string> = {};
for (const [key, label] of [['general', 'General backend, v1'], ['node', 'Node.js focus, v2'], ['full', 'Full-stack Angular, v1']]) {
  const saved = (await resumes.upload(user.id, label, { originalname: `${key}-cv.pdf`, buffer: pdf(label) })) as { id: string };
  cv[key] = saved.id;
}

const jd = (role: string, stack: string) => `About the role
We are looking for a ${role} to join a small product team and own features from design to release.

What you will do
- Build and maintain services used by customers every day
- Review code and write tests for the parts that matter
- Work with design and support to decide what to build next

What we look for
- 1-3 years with ${stack}
- Comfortable with SQL and data modelling
- Clear written English`;

type Seed = [company: string, position: string, status: Status, days: number, cv: string | null, source: string, location: string, stack: string];
const seeds: Seed[] = [
  ['Palm & Pier Logistics', 'Junior Backend Developer', 'interview', 12, 'node', 'LinkedIn', 'Dubai', 'Node.js and PostgreSQL'],
  ['Saltwind Software', 'Full-Stack Developer', 'applied', 2, 'full', 'Company website', 'Remote', 'Angular and Node.js'],
  ['Falak Payments', 'Node.js Developer', 'applied', 10, 'node', 'LinkedIn', 'Dubai', 'NestJS and PostgreSQL'],
  ['Three Dhows Travel', 'Software Engineer', 'applied', 15, 'general', 'Indeed', 'Abu Dhabi', 'TypeScript'],
  ['Kestrel Clinics', 'Backend Engineer', 'rejected', 21, 'general', 'Indeed', 'Sharjah', 'Python or Node.js'],
  ['Oryx Fieldwork', 'Junior Software Engineer', 'offer', 30, 'node', 'Referral', 'Dubai', 'NestJS'],
  ['Marlin Retail Systems', 'Angular Developer', 'rejected', 18, 'full', 'Bayt', 'Dubai', 'Angular'],
  ['Lantern Learning', 'API Developer', 'saved', 0, null, 'LinkedIn', 'Remote', 'REST APIs and PostgreSQL'],
];
const path: Record<Status, Status[]> = {
  saved: [], applied: ['applied'], interview: ['applied', 'interview'],
  offer: ['applied', 'interview', 'offer'], rejected: ['applied', 'rejected'],
};
for (const [company, position, status, days, cvKey, source, location, stack] of seeds) {
  const item = (await applications.create(user.id, {
    company, position, source, location, status: 'saved', jdText: jd(position, stack), jobUrl: null, notes: '',
    resumeId: cvKey && cv[cvKey], appliedAt: null,
  })) as { id: string };
  for (const step of path[status]) await applications.setStatus(user.id, item.id, step, daysAgo(days));
  await db.rows(
    `update jobfile.status_history h set changed_at = now() - make_interval(days => greatest($2::int - 4 * greatest(s.n - 2, 0)::int, 0))
     from (select id, row_number() over (order by id) as n from jobfile.status_history where application_id = $1) s
     where s.id = h.id`, [item.id, days]);
}
console.log('Demo account ready.');
await app.close();

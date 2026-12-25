// Runs the whole API against a real PostgreSQL database.
//   TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/jobfile_test npm test
// The jobfile schema in that database is dropped first, so never point it at real data.
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import type { INestApplication } from '@nestjs/common';
import pg from 'pg';
import { createApp } from '../src/app.js';
import { csvCell } from '../src/applications/applications.service.js';

const url = process.env.TEST_DATABASE_URL;
if (!url) throw new Error('Set TEST_DATABASE_URL to an empty database.');

let app: INestApplication;
let base: string;
let mya: string;
let other: string;

async function call(method: string, path: string, token?: string, body?: unknown) {
  const isForm = body instanceof FormData;
  const response = await fetch(base + path, {
    method,
    headers: { ...(token && { authorization: `Bearer ${token}` }), ...(body && !isForm ? { 'content-type': 'application/json' } : {}) },
    body: isForm ? body : body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let json: any = text;
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { status: response.status, body: json, headers: response.headers };
}

const application = (over: object = {}) => ({
  company: 'Acme Test', position: 'Backend Developer', jdText: 'NestJS and PostgreSQL', jobUrl: '', source: '',
  location: '', notes: '', resumeId: null, status: 'applied', appliedAt: '2026-12-01', ...over,
});
function cvForm(label: string, content = `%PDF-1.4 ${label}`, name = 'cv.pdf') {
  const form = new FormData();
  form.set('label', label);
  form.set('file', new Blob([content]), name);
  return form;
}
const today = '2026-12-10';

before(async () => {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  await client.query('drop schema if exists jobfile cascade');
  await client.end();
  Object.assign(process.env, {
    DATABASE_URL: url, DATABASE_SSL: 'false', JWT_SECRET: 'test-secret-test-secret-test-secret', INVITE_CODE: 'letmein',
    STORAGE_DRIVER: 'local', LOCAL_STORAGE_DIR: await mkdtemp(join(tmpdir(), 'jobfile-')),
  });
  app = await createApp(true);
  await app.listen(0);
  base = await app.getUrl().then((u) => u.replace('[::1]', 'localhost'));
  const signup = (email: string) =>
    call('POST', '/auth/signup', undefined, { email, name: 'T', password: 'password1', inviteCode: 'letmein' });
  mya = (await signup('mya@example.com')).body.token;
  other = (await signup('other@example.com')).body.token;
  assert.ok(mya && other);
});
after(() => app?.close());

test('signing up needs the invite code and a new email', async () => {
  const dto = { email: 'x@example.com', name: 'X', password: 'password1' };
  assert.equal((await call('POST', '/auth/signup', undefined, dto)).status, 403);
  assert.equal((await call('POST', '/auth/signup', undefined, { ...dto, email: 'MYA@example.com', inviteCode: 'letmein' })).status, 409);
});

test('login accepts the right password only', async () => {
  assert.equal((await call('POST', '/auth/login', undefined, { email: 'Mya@example.com', password: 'password1' })).status, 200);
  assert.equal((await call('POST', '/auth/login', undefined, { email: 'mya@example.com', password: 'wrong' })).status, 401);
  assert.equal((await call('POST', '/auth/login', undefined, { email: 'nobody@example.com', password: 'wrong' })).status, 401);
});

test('private routes refuse visitors and file-link tokens', async () => {
  assert.equal((await call('GET', `/applications?today=${today}`)).status, 401);
  const cv = await call('POST', '/resumes', mya, cvForm('Token check'));
  const link = await call('GET', `/resumes/${cv.body.id}/link`, mya);
  const fileToken = link.body.url.split('/').pop();
  assert.equal((await call('GET', '/resumes', fileToken)).status, 401);
  assert.equal((await call('GET', `/files/${mya}`)).status, 404);
});

test('a CV can be uploaded, opened, and not uploaded twice', async () => {
  const cv = await call('POST', '/resumes', mya, cvForm('Node v1', '%PDF-1.4 one', 'ကိုယ်ရေး.pdf'));
  assert.equal(cv.status, 201);
  assert.equal(cv.body.fileName, 'ကိုယ်ရေး.pdf');
  const link = await call('GET', `/resumes/${cv.body.id}/link`, mya);
  const file = await call('GET', link.body.url);
  assert.equal(file.body, '%PDF-1.4 one');
  const again = await call('POST', '/resumes', mya, cvForm('Copy', '%PDF-1.4 one'));
  assert.equal(again.status, 409);
  assert.match(again.body.message, /Node v1/);
});

test('files that are not CVs, or too large, are refused', async () => {
  assert.equal((await call('POST', '/resumes', mya, cvForm('Fake', '<script>', 'cv.pdf'))).status, 400);
  assert.equal((await call('POST', '/resumes', mya, cvForm('Big', '%PDF-' + 'x'.repeat(2 * 1024 * 1024)))).status, 413);
});

test('one person cannot see or use another person\'s data', async () => {
  const cv = (await call('POST', '/resumes', mya, cvForm('Private'))).body.id;
  const job = (await call('POST', '/applications', mya, application({ resumeId: cv }))).body.id;
  assert.equal((await call('GET', `/resumes/${cv}/link`, other)).status, 404);
  assert.equal((await call('DELETE', `/resumes/${cv}`, other)).status, 404);
  assert.equal((await call('GET', `/applications/${job}`, other)).status, 404);
  assert.equal((await call('PUT', `/applications/${job}`, other, application())).status, 404);
  assert.equal((await call('POST', `/applications/${job}/status`, other, { status: 'offer', today })).status, 404);
  assert.equal((await call('DELETE', `/applications/${job}`, other)).status, 404);
  assert.equal((await call('POST', '/applications', other, application({ resumeId: cv }))).status, 400);
  assert.equal((await call('GET', `/applications?today=${today}`, other)).body.counts.total, 0);
});

test('a CV that was sent cannot be deleted; an unused one can', async () => {
  const used = (await call('POST', '/resumes', mya, cvForm('Used'))).body.id;
  await call('POST', '/applications', mya, application({ company: 'Used Co', resumeId: used }));
  assert.equal((await call('DELETE', `/resumes/${used}`, mya)).status, 409);
  const spare = (await call('POST', '/resumes', mya, cvForm('Spare'))).body.id;
  assert.equal((await call('DELETE', `/resumes/${spare}`, mya)).status, 204);
});

test('status changes are recorded and set the applied date once', async () => {
  const job = (await call('POST', '/applications', mya, application({ company: 'Steps', status: 'saved', appliedAt: '' }))).body;
  assert.equal(job.appliedAt, null);
  await call('POST', `/applications/${job.id}/status`, mya, { status: 'applied', today });
  await call('POST', `/applications/${job.id}/status`, mya, { status: 'applied', today });
  const done = (await call('POST', `/applications/${job.id}/status`, mya, { status: 'interview', today: '2026-12-20' })).body;
  assert.equal(done.appliedAt, today);
  assert.deepEqual(done.history.map((h: any) => [h.from, h.to]), [[null, 'saved'], ['saved', 'applied'], ['applied', 'interview']]);
});

test('follow-ups appear after exactly 7 days and restart when done', async () => {
  const day = (appliedAt: string) => call('POST', '/applications', other, application({ company: 'F' + appliedAt, appliedAt }));
  const due = (await day('2026-12-03')).body.id;
  await day('2026-12-04');
  const list = () => call('GET', `/applications?followUp=true&today=${today}`, other);
  assert.deepEqual((await list()).body.items.map((i: any) => i.id), [due]);
  await call('POST', `/applications/${due}/follow-up`, other, { today });
  assert.equal((await list()).body.items.length, 0);
  assert.equal((await list()).body.counts.followUp, 0);
});

test('same-company check ignores case, spaces and punctuation', async () => {
  await call('POST', '/applications', mya, application({ company: 'Blue-Bird Tech.' }));
  const hit = await call('GET', `/applications/same-company?company=${encodeURIComponent('bluebird TECH')}`, mya);
  assert.equal(hit.body.length, 1);
});

test('search treats % as text and finds words in the job description', async () => {
  await call('POST', '/applications', mya, application({ company: 'Searchy', jdText: 'needs 100% Kafka' }));
  const find = async (q: string) => (await call('GET', `/applications?today=${today}&q=${encodeURIComponent(q)}`, mya)).body.items.length;
  assert.equal(await find('100% kafka'), 1);
  assert.equal(await find('%'), 1);
});

test('bad input is refused with a readable message', async () => {
  const post = (over: object) => call('POST', '/applications', mya, application(over));
  assert.equal((await post({ jobUrl: 'javascript:alert(1)' })).status, 400);
  assert.equal((await post({ appliedAt: '2026-02-30' })).status, 400);
  assert.equal((await post({ company: '  ' })).body.message, 'Enter the company name.');
});

test('CV list counts what was sent and what reached an interview', async () => {
  const cv = (await call('POST', '/resumes', mya, cvForm('Counted'))).body.id;
  const one = (await call('POST', '/applications', mya, application({ company: 'C1', resumeId: cv }))).body.id;
  await call('POST', '/applications', mya, application({ company: 'C2', resumeId: cv }));
  await call('POST', '/applications', mya, application({ company: 'C3', resumeId: cv, status: 'saved' }));
  for (const status of ['interview', 'rejected']) await call('POST', `/applications/${one}/status`, mya, { status, today });
  const row = (await call('GET', '/resumes', mya)).body.find((r: any) => r.id === cv);
  assert.deepEqual([row.sentCount, row.interviewCount], [2, 1]);
});

test('CSV export neutralises formulas', async () => {
  assert.equal(csvCell('=1+1'), "'=1+1");
  assert.equal(csvCell('a "b", c'), '"a ""b"", c"');
  const file = await call('GET', '/applications/export.csv', mya);
  assert.match(file.headers.get('content-type')!, /text\/csv/);
});

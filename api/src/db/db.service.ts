import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import pg from 'pg';
import { config } from '../config.js';

// Return DATE columns as plain 'YYYY-MM-DD' strings. Turning them into a JS
// Date would shift the day for anyone east or west of the server.
pg.types.setTypeParser(pg.types.builtins.DATE, (value) => value);

export type Queryable = Pick<pg.PoolClient, 'query'>;

@Injectable()
export class DbService implements OnModuleInit, OnModuleDestroy {
  readonly pool: pg.Pool;

  constructor() {
    const url = new URL(config.databaseUrl);
    url.searchParams.delete('sslmode'); // it would override the ssl option below
    this.pool = new pg.Pool({
      connectionString: url.toString(),
      max: 5,
      ssl: config.databaseSsl
        ? { ca: config.databaseCa, rejectUnauthorized: Boolean(config.databaseCa) }
        : undefined,
    });
    // An idle connection dropped by the host must not crash the process.
    this.pool.on('error', (error) => console.error('Idle database connection lost:', error.message));
  }

  async onModuleInit() {
    await this.migrate();
  }

  async onModuleDestroy() {
    await this.pool.end();
  }

  async rows<T extends object>(sql: string, params: unknown[] = []): Promise<T[]> {
    return (await this.pool.query(sql, params)).rows as T[];
  }

  async row<T extends object>(sql: string, params: unknown[] = []): Promise<T | undefined> {
    return (await this.rows<T>(sql, params))[0];
  }

  async transaction<T>(work: (tx: Queryable) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('begin');
      const result = await work(client);
      await client.query('commit');
      return result;
    } catch (error) {
      await client.query('rollback').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  /** Runs each migrations/*.sql file once, in name order. */
  private async migrate() {
    const dir = join(process.cwd(), 'migrations');
    const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();
    await this.transaction(async (tx) => {
      // Two instances starting together: the second waits here.
      await tx.query('select pg_advisory_xact_lock(727274)');
      await tx.query('create schema if not exists jobfile');
      await tx.query('create table if not exists jobfile.migrations (name text primary key, run_at timestamptz default now())');
      const done = new Set((await tx.query('select name from jobfile.migrations')).rows.map((r) => r.name));
      for (const file of files) {
        if (done.has(file)) continue;
        await tx.query(await readFile(join(dir, file), 'utf8'));
        await tx.query('insert into jobfile.migrations (name) values ($1)', [file]);
      }
    });
  }
}

export function isUniqueViolation(error: unknown): boolean {
  return (error as { code?: string })?.code === '23505';
}
export function isForeignKeyViolation(error: unknown): boolean {
  return (error as { code?: string })?.code === '23503';
}

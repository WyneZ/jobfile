import { Injectable, NotFoundException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { StorageClient } from '@supabase/storage-js';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { config } from '../config.js';

const LINK_SECONDS = 120;

/**
 * CV files. Local disk while developing; a private Supabase bucket when
 * deployed, because the disk on a free Render service is wiped on every restart.
 * Either way a file only opens through a link that expires in two minutes.
 */
@Injectable()
export class StorageService {
  constructor(private readonly jwt: JwtService) {}

  private bucket() {
    const key = config.supabaseKey;
    return new StorageClient(`${config.supabaseUrl}/storage/v1`, { apikey: key, Authorization: `Bearer ${key}` })
      .from(config.supabaseBucket);
  }

  async put(key: string, body: Buffer, mimeType: string) {
    if (config.storageDriver === 'supabase') {
      const { error } = await this.bucket().upload(key, body, { contentType: mimeType, upsert: false });
      if (error) throw new Error(`Storage upload failed: ${error.message}`);
      return;
    }
    const path = this.localPath(key);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, body);
  }

  async remove(key: string) {
    if (config.storageDriver === 'supabase') {
      const { error } = await this.bucket().remove([key]);
      if (error) throw new Error(`Storage delete failed: ${error.message}`);
      return;
    }
    await rm(this.localPath(key), { force: true });
  }

  /** Absolute URL for Supabase; a path on this API for local files. */
  async link(key: string, fileName: string, mimeType: string): Promise<string> {
    if (config.storageDriver === 'supabase') {
      const { data, error } = await this.bucket().createSignedUrl(key, LINK_SECONDS);
      if (error) throw new Error(`Storage link failed: ${error.message}`);
      return data.signedUrl;
    }
    const token = await this.jwt.signAsync({ use: 'file', key, fileName, mimeType }, { expiresIn: LINK_SECONDS });
    return `/files/${token}`;
  }

  async readLocal(token: string) {
    try {
      const file = await this.jwt.verifyAsync<{ use: string; key: string; fileName: string; mimeType: string }>(token);
      if (file.use !== 'file') throw new Error('wrong token type');
      return { ...file, body: await readFile(this.localPath(file.key)) };
    } catch {
      throw new NotFoundException('This link has expired. Open the CV again.');
    }
  }

  private localPath(key: string) { return resolve(config.localStorageDir, key); }
}

import {
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import archiver from 'archiver';
import { spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { mkdir, open, readFile, readdir, rm, stat, unlink } from 'node:fs/promises';
import { basename, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';

export type BackupSummary = {
  id: string;
  name: string;
  createdAt: string;
  sizeBytes: number;
};

@Injectable()
export class BackupsService {
  constructor(private readonly config: ConfigService) {}

  async list(): Promise<BackupSummary[]> {
    const directory = this.backupDirectory();
    try {
      const entries = await readdir(directory, { withFileTypes: true });
      const backups = await Promise.all(entries
        .filter((entry) => entry.isFile() && /^mosque-backup-[\w-]+\.zip$/.test(entry.name))
        .map(async (entry) => {
          const details = await stat(join(directory, entry.name));
          return {
            id: entry.name.slice(0, -4),
            name: entry.name,
            createdAt: details.mtime.toISOString(),
            sizeBytes: details.size,
          };
        }));
      return backups.sort((left, right) => right.createdAt.localeCompare(left.createdAt));
    } catch (error) {
      if (isNodeError(error) && error.code === 'ENOENT') return [];
      throw error;
    }
  }

  async create(): Promise<BackupSummary> {
    const directory = this.backupDirectory();
    await mkdir(directory, { recursive: true, mode: 0o700 });
    const lockPath = join(directory, '.backup.lock');
    let lock;
    try {
      lock = await open(lockPath, 'wx', 0o600);
    } catch (error) {
      if (isNodeError(error) && error.code === 'EEXIST') {
        if (!(await this.removeStaleLock(lockPath))) {
          throw new ConflictException('একটি ডাটাবেস ব্যাকআপ ইতোমধ্যে চলছে।');
        }
        try {
          lock = await open(lockPath, 'wx', 0o600);
        } catch (retryError) {
          if (isNodeError(retryError) && retryError.code === 'EEXIST') {
            throw new ConflictException('একটি ডাটাবেস ব্যাকআপ ইতোমধ্যে চলছে।');
          }
          throw retryError;
        }
      } else {
        throw error;
      }
    }
    await lock.writeFile(JSON.stringify({ pid: process.pid }));

    const id = `mosque-backup-${new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')}-${randomUUID().slice(0, 8)}`;
    const archivePath = join(directory, `${id}.zip`);
    const workDirectory = join(tmpdir(), id);
    const dumpPath = join(workDirectory, 'database.sql');
    try {
      await mkdir(workDirectory, { recursive: true, mode: 0o700 });
      await this.createDatabaseDump(dumpPath);
      await this.createArchive(archivePath, dumpPath);
      const details = await stat(archivePath);
      return {
        id,
        name: basename(archivePath),
        createdAt: details.mtime.toISOString(),
        sizeBytes: details.size,
      };
    } catch (error) {
      await unlink(archivePath).catch(() => undefined);
      throw error;
    } finally {
      await lock.close();
      await unlink(lockPath).catch(() => undefined);
      await rm(workDirectory, { recursive: true, force: true });
    }
  }

  async getPath(id: string): Promise<string> {
    const path = this.resolveBackupPath(id);
    try {
      await stat(path);
      return path;
    } catch (error) {
      if (isNodeError(error) && error.code === 'ENOENT') {
        throw new NotFoundException('ব্যাকআপ পাওয়া যায়নি।');
      }
      throw error;
    }
  }

  async delete(id: string): Promise<void> {
    const path = await this.getPath(id);
    await unlink(path);
  }

  private async createDatabaseDump(destination: string): Promise<void> {
    const connectionString = this.config.get<string>('DATABASE_URL');
    if (!connectionString) {
      throw new ServiceUnavailableException('DATABASE_URL কনফিগার করা নেই।');
    }

    let database: URL;
    try {
      database = new URL(connectionString);
    } catch {
      throw new ServiceUnavailableException('DATABASE_URL সঠিক নয়।');
    }
    if (!['postgres:', 'postgresql:'].includes(database.protocol)) {
      throw new ServiceUnavailableException('শুধু PostgreSQL ডাটাবেস ব্যাকআপ করা যাবে।');
    }

    const databaseName = decodeURIComponent(database.pathname.replace(/^\/+/, ''));
    if (!database.hostname || !database.username || !databaseName) {
      throw new ServiceUnavailableException('DATABASE_URL-এ host, user এবং database name থাকতে হবে।');
    }

    const argumentsList = [
      '--format=plain',
      '--no-owner',
      '--no-privileges',
      '--host', database.hostname,
      '--port', database.port || '5432',
      '--username', decodeURIComponent(database.username),
      '--dbname', databaseName,
    ];
    const environment = {
      ...process.env,
      PGPASSWORD: decodeURIComponent(database.password),
      ...(database.searchParams.get('sslmode')
        ? { PGSSLMODE: database.searchParams.get('sslmode')! }
        : {}),
    };
    const output = createWriteStream(destination, { flags: 'wx', mode: 0o600 });
    const dump = spawn(this.config.get<string>('PG_DUMP_PATH') || 'pg_dump', argumentsList, {
      env: environment,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const outputFinished = new Promise<void>((resolveOutput, rejectOutput) => {
      output.on('finish', () => resolveOutput());
      output.on('error', rejectOutput);
    });
    const processFinished = new Promise<void>((resolveProcess, rejectProcess) => {
      let stderr = '';
      dump.stderr.on('data', (chunk: Buffer) => {
        if (stderr.length < 8192) stderr += chunk.toString();
      });
      dump.stdout.pipe(output);
      dump.on('error', (error) => {
        output.destroy(error);
        rejectProcess(new ServiceUnavailableException(
          error.message.includes('ENOENT')
            ? 'API সার্ভারে PostgreSQL pg_dump ইউটিলিটি ইনস্টল থাকতে হবে।'
            : 'PostgreSQL ব্যাকআপ প্রক্রিয়া শুরু করা যায়নি।',
        ));
      });
      dump.on('close', (code) => {
        if (code === 0) {
          resolveProcess();
        } else {
          rejectProcess(new ServiceUnavailableException(
            `PostgreSQL ব্যাকআপ ব্যর্থ হয়েছে${stderr.trim() ? `: ${stderr.trim().slice(0, 500)}` : '।'}`,
          ));
        }
      });
    });
    output.on('error', () => dump.kill());
    const results = await Promise.allSettled([processFinished, outputFinished]);
    const failure = results.find((result): result is PromiseRejectedResult => result.status === 'rejected');
    if (failure) throw failure.reason;
  }

  private async createArchive(archivePath: string, dumpPath: string): Promise<void> {
    const uploadsDirectory = this.uploadsDirectory();
    const backupDirectory = this.backupDirectory();
    const nestedBackupPath = relative(uploadsDirectory, backupDirectory);
    if (nestedBackupPath === '' || (!nestedBackupPath.startsWith(`..${sep}`) && nestedBackupPath !== '..')) {
      throw new ServiceUnavailableException('BACKUP_DIRECTORY, UPLOADS_DIRECTORY-এর মধ্যে থাকতে পারবে না।');
    }

    let uploadsExist = true;
    try {
      await stat(uploadsDirectory);
    } catch (error) {
      if (!isNodeError(error) || error.code !== 'ENOENT') throw error;
      uploadsExist = false;
    }

    const archiveFile = createWriteStream(archivePath, { flags: 'wx', mode: 0o600 });
    const archive = archiver('zip', { zlib: { level: 6 } });
    const completed = new Promise<void>((resolveArchive, rejectArchive) => {
      archiveFile.on('close', resolveArchive);
      archiveFile.on('error', rejectArchive);
      archive.on('error', rejectArchive);
    });
    archive.pipe(archiveFile);
    archive.file(dumpPath, { name: 'databases/database.sql' });
    if (uploadsExist) {
      archive.directory(uploadsDirectory, 'files');
    } else {
      archive.append('', { name: 'files/' });
    }
    archive.append([
      'Smart MosqueAI পুনরুদ্ধার archive',
      '',
      'databases/database.sql: PostgreSQL plain SQL dump। নতুন provision করা ডাটাবেসে psql দিয়ে পুনরুদ্ধার করুন।',
      'files/: UPLOADS_DIRECTORY থেকে আপলোডকৃত ফাইল; কনফিগার করা uploads ডিরেক্টরিতে এগুলো পুনরুদ্ধার করুন।',
      'অ্যাপ্লিকেশনের source code এবং environment secrets অন্তর্ভুক্ত নয়। GitHub repository থেকে code পুনরুদ্ধার করে নতুন .env কনফিগার করুন।',
      '',
    ].join('\n'), { name: 'README.txt' });
    archive.append(JSON.stringify({
      application: 'Smart MosqueAI',
      createdAt: new Date().toISOString(),
      database: 'PostgreSQL',
      uploadsDirectory: this.config.get<string>('UPLOADS_DIRECTORY') || 'uploads',
    }, null, 2), { name: 'manifest.json' });
    archive.finalize();
    await completed;
  }

  private backupDirectory(): string {
    return this.resolveDirectory(this.config.get<string>('BACKUP_DIRECTORY') || 'storage/backups');
  }

  private uploadsDirectory(): string {
    return this.resolveDirectory(this.config.get<string>('UPLOADS_DIRECTORY') || 'uploads');
  }

  private resolveDirectory(value: string): string {
    return resolve(isAbsolute(value) ? value : join(process.cwd(), value));
  }

  private resolveBackupPath(id: string): string {
    if (!/^mosque-backup-[\w-]+$/.test(id)) {
      throw new NotFoundException('ব্যাকআপ পাওয়া যায়নি।');
    }
    return join(this.backupDirectory(), `${id}.zip`);
  }

  private async removeStaleLock(lockPath: string): Promise<boolean> {
    try {
      const details = await stat(lockPath);
      const contents = await readFile(lockPath, 'utf8');
      let owner: { pid?: number };
      try {
        owner = JSON.parse(contents) as { pid?: number };
      } catch {
        const stale = Date.now() - details.mtimeMs > 5 * 60 * 1000;
        if (stale) await unlink(lockPath);
        return stale;
      }

      const ownerPid = owner.pid;
      if (typeof ownerPid !== 'number' || !Number.isSafeInteger(ownerPid) || ownerPid < 1) {
        const stale = Date.now() - details.mtimeMs > 5 * 60 * 1000;
        if (stale) await unlink(lockPath);
        return stale;
      }
      try {
        process.kill(ownerPid, 0);
        return false;
      } catch (error) {
        if (!isNodeError(error) || error.code !== 'ESRCH') return false;
        await unlink(lockPath);
        return true;
      }
    } catch (error) {
      if (isNodeError(error) && error.code === 'ENOENT') return true;
      throw error;
    }
  }
}

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return typeof error === 'object' && error !== null && 'code' in error;
}

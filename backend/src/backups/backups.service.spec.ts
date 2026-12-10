import { NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { mkdtemp, mkdir, readdir, rm, utimes, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { BackupsService } from './backups.service';

describe('BackupsService', () => {
  let temporaryDirectory: string;
  let service: BackupsService;
  let configuredValues: Record<string, string>;

  beforeEach(async () => {
    temporaryDirectory = await mkdtemp(join(tmpdir(), 'mosque-backups-test-'));
    configuredValues = {
      BACKUP_DIRECTORY: join(temporaryDirectory, 'backups'),
      UPLOADS_DIRECTORY: join(temporaryDirectory, 'uploads'),
    };
    const config = {
      get: (key: string) => configuredValues[key],
    } as ConfigService;
    service = new BackupsService(config);
  });

  afterEach(async () => {
    await rm(temporaryDirectory, { recursive: true, force: true });
  });

  it('lists only valid ZIP backups, newest first', async () => {
    const backupDirectory = configuredValues.BACKUP_DIRECTORY;
    await mkdir(backupDirectory, { recursive: true });
    const older = join(backupDirectory, 'mosque-backup-20261209T120000Z-abc12345.zip');
    const newer = join(backupDirectory, 'mosque-backup-20261210T120000Z-def67890.zip');
    await writeFile(older, 'older');
    await writeFile(newer, 'newer');
    await writeFile(join(backupDirectory, 'not-a-backup.txt'), 'ignore');
    await utimes(older, new Date('2026-12-09T12:00:00Z'), new Date('2026-12-09T12:00:00Z'));
    await utimes(newer, new Date('2026-12-10T12:00:00Z'), new Date('2026-12-10T12:00:00Z'));

    await expect(service.list()).resolves.toMatchObject([
      { name: 'mosque-backup-20261210T120000Z-def67890.zip' },
      { name: 'mosque-backup-20261209T120000Z-abc12345.zip' },
    ]);
  });

  it('rejects backup IDs that could escape the backup directory', async () => {
    await expect(service.getPath('../outside')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('recovers a stale backup lock and releases the lock after a failed backup', async () => {
    await mkdir(configuredValues.BACKUP_DIRECTORY, { recursive: true });
    const lockPath = join(configuredValues.BACKUP_DIRECTORY, '.backup.lock');
    await writeFile(lockPath, 'interrupted before lock metadata was written');
    const staleTime = new Date(Date.now() - 10 * 60 * 1000);
    await utimes(lockPath, staleTime, staleTime);

    await expect(service.create()).rejects.toThrow('DATABASE_URL is not configured.');
    await expect(readdir(configuredValues.BACKUP_DIRECTORY)).resolves.toEqual([]);
  });
});

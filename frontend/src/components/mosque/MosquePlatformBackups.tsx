'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { signOut } from 'next-auth/react';
import { useCallback, useEffect, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faDatabase, faDownload, faTrashCan } from '@fortawesome/free-solid-svg-icons';
import ResponsiveDataTable from '../ResponsiveDataTable';
import confirmAction from '../../utils/confirmAction';
import cogoToast from '../../utils/cogoToast';

type Backup = {
  id: string;
  name: string;
  createdAt: string;
  sizeBytes: number;
};

export default function MosquePlatformBackups() {
  const router = useRouter();
  const [backups, setBackups] = useState<Backup[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [deletingId, setDeletingId] = useState('');
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState('');

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut({ redirect: false });
      router.replace('/platform/login');
    } catch (cause) {
      console.error('Unable to sign out:', cause);
      setSigningOut(false);
      cogoToast.error('Unable to sign out. Please try again.');
    }
  }

  const loadBackups = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/mosque/platform/backups', { cache: 'no-store' });
      const data: unknown = await response.json();
      if (!response.ok || !Array.isArray(data)) {
        throw new Error(readMessage(data, 'Could not load backups.'));
      }
      setBackups(data.filter(isBackup));
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not load backups.';
      setError(message);
      cogoToast.error(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadBackups(); }, [loadBackups]);

  async function createBackup() {
    if (creating) return;
    setCreating(true);
    setError('');
    try {
      const response = await fetch('/api/mosque/platform/backups', { method: 'POST' });
      const result: unknown = await response.json();
      if (!response.ok) throw new Error(readMessage(result, 'Backup could not be created.'));
      cogoToast.success('Database and uploaded files backup created successfully.');
      await loadBackups();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Backup could not be created.';
      setError(message);
      cogoToast.error(message);
    } finally {
      setCreating(false);
    }
  }

  async function deleteBackup(backup: Backup) {
    if (deletingId) return;
    const confirmed = await confirmAction({
      title: `Delete ${backup.name}?`,
      text: 'This backup archive will be permanently deleted and cannot be restored.',
      confirmButtonText: 'Delete backup',
    });
    if (!confirmed) return;

    setDeletingId(backup.id);
    setError('');
    try {
      const response = await fetch(`/api/mosque/platform/backups/${encodeURIComponent(backup.id)}`, {
        method: 'DELETE',
      });
      if (!response.ok) {
        const result: unknown = await response.json();
        throw new Error(readMessage(result, 'Backup could not be deleted.'));
      }
      setBackups((current) => current.filter((item) => item.id !== backup.id));
      cogoToast.success('Backup deleted successfully.');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Backup could not be deleted.';
      setError(message);
      cogoToast.error(message);
    } finally {
      setDeletingId('');
    }
  }

  const columns = [
    {
      name: 'Sl',
      selector: (_backup: Backup, rowIndex?: number) => (rowIndex ?? 0) + 1,
      sortable: false,
      width: '64px',
    },
    { name: 'Backup Name', selector: (backup: Backup) => backup.name, sortable: true },
    { name: 'Date', selector: (backup: Backup) => backup.createdAt, sortable: true, format: (backup: Backup) => formatDate(backup.createdAt) },
    { name: 'Size', selector: (backup: Backup) => backup.sizeBytes, sortable: true, format: (backup: Backup) => formatBytes(backup.sizeBytes) },
    {
      name: 'Actions',
      selector: (backup: Backup) => backup.id,
      sortable: false,
      exportable: false,
      width: '104px',
      cell: (backup: Backup) => (
        <div className="table-action-group">
          <a
            className="table-action-button table-action-success"
            href={`/api/mosque/platform/backups/${encodeURIComponent(backup.id)}/download`}
            title={`Download ${backup.name}`}
            aria-label={`Download ${backup.name}`}
          >
            <FontAwesomeIcon icon={faDownload} aria-hidden="true" />
          </a>
          <button
            type="button"
            className="table-action-button table-action-danger"
            onClick={() => void deleteBackup(backup)}
            disabled={Boolean(deletingId)}
            title={deletingId === backup.id ? 'Deleting backup' : `Delete ${backup.name}`}
            aria-label={deletingId === backup.id ? 'Deleting backup' : `Delete ${backup.name}`}
          >
            <FontAwesomeIcon icon={faTrashCan} aria-hidden="true" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <main className="mosque-platform-page">
      <header className="mosque-workspace-topbar">
        <Link href="/" className="mosque-brand"><span aria-hidden="true">☾</span> Smart MosqueAI</Link>
        <nav>
          <Link href="/platform">Mosque workspaces</Link>
          <Link href="/platform/backups" aria-current="page">Backup</Link>
          <button type="button" onClick={() => void handleSignOut()} disabled={signingOut}>{signingOut ? 'Signing out…' : 'Sign out'}</button>
        </nav>
      </header>
      <div className="mosque-platform-content">
        <div className="mosque-workspace-title">
          <div><p className="mosque-eyebrow">Platform administration</p><h1>Database backups</h1></div>
        </div>
        <p className="mosque-backup-warning">
          Backups are stored on this server. Download them and keep an off-server copy to protect against server or disk failure.
        </p>
        {error && <p className="mosque-inline-error" role="alert">{error}</p>}

        <section className="mosque-panel-card mosque-backup-panel">
          <div className="mosque-backup-heading">
            <h2>Backup archive list</h2>
            <span>{backups.length} backup{backups.length === 1 ? '' : 's'}</span>
          </div>
          <ResponsiveDataTable
            columns={columns}
            data={backups}
            keyField="id"
            paginationPerPage={10}
            hideExports
            searchLabel="Search backups"
            searchPlaceholder="Search backup name"
            noDataComponent={loading ? 'Loading backups…' : 'No backups found.'}
            toolbarAction={(
              <button
                type="button"
                onClick={() => void createBackup()}
                disabled={creating}
                className="platform-backup-create-button"
              >
                <FontAwesomeIcon icon={faDatabase} aria-hidden="true" />
                {creating ? 'Creating…' : 'Backup Now'}
              </button>
            )}
          />
        </section>
      </div>
    </main>
  );
}

function isBackup(value: unknown): value is Backup {
  return value !== null
    && typeof value === 'object'
    && 'id' in value && typeof value.id === 'string'
    && 'name' in value && typeof value.name === 'string'
    && 'createdAt' in value && typeof value.createdAt === 'string'
    && 'sizeBytes' in value && typeof value.sizeBytes === 'number';
}

function readMessage(value: unknown, fallback: string): string {
  if (value && typeof value === 'object' && 'message' in value && typeof value.message === 'string') {
    return value.message;
  }
  return fallback;
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex++;
  }
  return `${value.toFixed(1)} ${units[unitIndex]}`;
}

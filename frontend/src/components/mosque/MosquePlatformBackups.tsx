'use client';

import Link from 'next/link';
import { signOut } from 'next-auth/react';
import { useCallback, useEffect, useMemo, useState } from 'react';

type Backup = {
  id: string;
  name: string;
  createdAt: string;
  sizeBytes: number;
};

type SortKey = 'name' | 'createdAt' | 'sizeBytes';
type SortDirection = 'asc' | 'desc';

const pageSize = 10;

export default function MosquePlatformBackups() {
  const [backups, setBackups] = useState<Backup[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [deletingId, setDeletingId] = useState('');
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('createdAt');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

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
      setError(cause instanceof Error ? cause.message : 'Could not load backups.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadBackups(); }, [loadBackups]);

  const visibleBackups = useMemo(() => {
    const normalized = search.trim().toLowerCase();
    return backups
      .filter((backup) => !normalized || backup.name.toLowerCase().includes(normalized))
      .sort((left, right) => {
        const comparison = sortKey === 'createdAt'
          ? Date.parse(left.createdAt) - Date.parse(right.createdAt)
          : sortKey === 'sizeBytes'
            ? left.sizeBytes - right.sizeBytes
            : left.name.localeCompare(right.name);
        return sortDirection === 'asc' ? comparison : -comparison;
      });
  }, [backups, search, sortDirection, sortKey]);
  const pageCount = Math.max(1, Math.ceil(visibleBackups.length / pageSize));
  const pageBackups = visibleBackups.slice((page - 1) * pageSize, page * pageSize);

  function changeSort(key: SortKey) {
    if (sortKey === key) setSortDirection((current) => current === 'asc' ? 'desc' : 'asc');
    else {
      setSortKey(key);
      setSortDirection(key === 'createdAt' ? 'desc' : 'asc');
    }
    setPage(1);
  }

  async function createBackup() {
    if (creating) return;
    setCreating(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/mosque/platform/backups', { method: 'POST' });
      const result: unknown = await response.json();
      if (!response.ok) throw new Error(readMessage(result, 'Backup could not be created.'));
      setNotice('Database and uploaded files backup created successfully.');
      await loadBackups();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Backup could not be created.');
    } finally {
      setCreating(false);
    }
  }

  async function deleteBackup(backup: Backup) {
    if (deletingId || !window.confirm(`Delete "${backup.name}"? This cannot be undone.`)) return;
    setDeletingId(backup.id);
    setError('');
    setNotice('');
    try {
      const response = await fetch(`/api/mosque/platform/backups/${encodeURIComponent(backup.id)}`, {
        method: 'DELETE',
      });
      if (!response.ok) {
        const result: unknown = await response.json();
        throw new Error(readMessage(result, 'Backup could not be deleted.'));
      }
      setNotice(`${backup.name} deleted.`);
      await loadBackups();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Backup could not be deleted.');
    } finally {
      setDeletingId('');
    }
  }

  return (
    <main className="mosque-platform-page">
      <header className="mosque-workspace-topbar">
        <Link href="/" className="mosque-brand"><span aria-hidden="true">☾</span> Smart MosqueAI</Link>
        <nav>
          <Link href="/platform">Mosque workspaces</Link>
          <Link href="/platform/backups" aria-current="page">Backup</Link>
          <button type="button" onClick={() => void signOut({ callbackUrl: '/' })}>Sign out</button>
        </nav>
      </header>
      <div className="mosque-platform-content">
        <div className="mosque-workspace-title">
          <div><p className="mosque-eyebrow">Platform administration</p><h1>Database backups</h1></div>
          <button type="button" className="mosque-primary-button" disabled={creating} onClick={() => void createBackup()}>
            {creating ? 'Creating backup…' : 'Backup Now'}
          </button>
        </div>
        <p className="mosque-backup-warning">
          Backups are stored on this server. Download them and keep an off-server copy to protect against server or disk failure.
        </p>
        {error && <p className="mosque-inline-error" role="alert">{error}</p>}
        {notice && <p className="mosque-success-note" role="status">{notice}</p>}

        <section className="mosque-panel-card mosque-backup-panel">
          <div className="mosque-backup-toolbar">
            <div><h2>Backup archive list</h2><span>{visibleBackups.length} backup{visibleBackups.length === 1 ? '' : 's'}</span></div>
            <label>
              <span className="sr-only">Search backups</span>
              <input
                type="search"
                value={search}
                onChange={(event) => { setSearch(event.target.value); setPage(1); }}
                placeholder="Search backup name"
              />
            </label>
          </div>
          <div className="mosque-backup-table-wrap">
            <table className="mosque-backup-table">
              <thead>
                <tr>
                  <th scope="col">Sl</th>
                  <th scope="col"><SortButton label="Backup Name" active={sortKey === 'name'} direction={sortDirection} onClick={() => changeSort('name')} /></th>
                  <th scope="col"><SortButton label="Date" active={sortKey === 'createdAt'} direction={sortDirection} onClick={() => changeSort('createdAt')} /></th>
                  <th scope="col"><SortButton label="Size" active={sortKey === 'sizeBytes'} direction={sortDirection} onClick={() => changeSort('sizeBytes')} /></th>
                  <th scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={5}>Loading backups…</td></tr>
                ) : pageBackups.length ? pageBackups.map((backup, index) => (
                  <tr key={backup.id}>
                    <td>{(page - 1) * pageSize + index + 1}</td>
                    <td className="mosque-backup-name">{backup.name}</td>
                    <td>{formatDate(backup.createdAt)}</td>
                    <td>{formatBytes(backup.sizeBytes)}</td>
                    <td>
                      <div className="mosque-backup-actions">
                        <a href={`/api/mosque/platform/backups/${encodeURIComponent(backup.id)}/download`}>Download</a>
                        <button type="button" disabled={Boolean(deletingId)} onClick={() => void deleteBackup(backup)}>
                          {deletingId === backup.id ? 'Deleting…' : 'Delete'}
                        </button>
                      </div>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={5}>{search ? 'No backups match your search.' : 'No backups yet. Select “Backup Now” to create one.'}</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="mosque-backup-pagination">
            <span>Page {page} of {pageCount}</span>
            <div>
              <button type="button" disabled={page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))}>Previous</button>
              <button type="button" disabled={page >= pageCount} onClick={() => setPage((current) => Math.min(pageCount, current + 1))}>Next</button>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}

function SortButton({
  label,
  active,
  direction,
  onClick,
}: {
  label: string;
  active: boolean;
  direction: SortDirection;
  onClick: () => void;
}) {
  return (
    <button type="button" onClick={onClick}>
      {label}<span aria-hidden="true">{active ? (direction === 'asc' ? '↑' : '↓') : '↕'}</span>
    </button>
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

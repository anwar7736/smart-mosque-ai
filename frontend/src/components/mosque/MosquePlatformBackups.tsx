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
      cogoToast.error('সাইন আউট করা যায়নি। আবার চেষ্টা করুন।');
    }
  }

  const loadBackups = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/mosque/platform/backups', { cache: 'no-store' });
      const data: unknown = await response.json();
      if (!response.ok || !Array.isArray(data)) {
        throw new Error(readMessage(data, 'ব্যাকআপের তালিকা লোড করা যায়নি।'));
      }
      setBackups(data.filter(isBackup));
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'ব্যাকআপের তালিকা লোড করা যায়নি।';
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
      if (!response.ok) throw new Error(readMessage(result, 'ব্যাকআপ তৈরি করা যায়নি।'));
      cogoToast.success('ডেটাবেস ও আপলোড করা ফাইলের ব্যাকআপ তৈরি হয়েছে।');
      await loadBackups();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'ব্যাকআপ তৈরি করা যায়নি।';
      setError(message);
      cogoToast.error(message);
    } finally {
      setCreating(false);
    }
  }

  async function deleteBackup(backup: Backup) {
    if (deletingId) return;
    const confirmed = await confirmAction({
      title: `${backup.name} মুছুন?`,
      text: 'এই ব্যাকআপ স্থায়ীভাবে মুছে যাবে এবং পরে আর ফিরিয়ে আনা যাবে না।',
      confirmButtonText: 'ব্যাকআপ মুছুন',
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
        throw new Error(readMessage(result, 'ব্যাকআপ মুছে ফেলা যায়নি।'));
      }
      setBackups((current) => current.filter((item) => item.id !== backup.id));
      cogoToast.success('ব্যাকআপ মুছে ফেলা হয়েছে।');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'ব্যাকআপ মুছে ফেলা যায়নি।';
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
    { name: 'ব্যাকআপের নাম', selector: (backup: Backup) => backup.name, sortable: true },
    { name: 'তারিখ', selector: (backup: Backup) => backup.createdAt, sortable: true, format: (backup: Backup) => formatDate(backup.createdAt) },
    { name: 'আকার', selector: (backup: Backup) => backup.sizeBytes, sortable: true, format: (backup: Backup) => formatBytes(backup.sizeBytes) },
    {
      name: 'করণীয়',
      selector: (backup: Backup) => backup.id,
      sortable: false,
      exportable: false,
      width: '104px',
      cell: (backup: Backup) => (
        <div className="table-action-group">
          <a
            className="table-action-button table-action-success"
            href={`/api/mosque/platform/backups/${encodeURIComponent(backup.id)}/download`}
            title={`${backup.name} ডাউনলোড করুন`}
            aria-label={`${backup.name} ডাউনলোড করুন`}
          >
            <FontAwesomeIcon icon={faDownload} aria-hidden="true" />
          </a>
          <button
            type="button"
            className="table-action-button table-action-danger"
            onClick={() => void deleteBackup(backup)}
            disabled={Boolean(deletingId)}
            title={deletingId === backup.id ? 'ব্যাকআপ মুছে ফেলা হচ্ছে' : `${backup.name} মুছুন`}
            aria-label={deletingId === backup.id ? 'ব্যাকআপ মুছে ফেলা হচ্ছে' : `${backup.name} মুছুন`}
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
          <Link href="/platform">মসজিদ ওয়ার্কস্পেস</Link>
          <Link href="/platform/backups" aria-current="page">ব্যাকআপ</Link>
          <button type="button" onClick={() => void handleSignOut()} disabled={signingOut}>{signingOut ? 'সাইন আউট হচ্ছে…' : 'সাইন আউট'}</button>
        </nav>
      </header>
      <div className="mosque-platform-content">
        <div className="mosque-workspace-title">
          <div><p className="mosque-eyebrow">প্ল্যাটফর্ম প্রশাসন</p><h1>ডেটাবেস ব্যাকআপ</h1></div>
        </div>
        <p className="mosque-backup-warning">
          ব্যাকআপ এই সার্ভারে রাখা হয়। সার্ভার বা ডিস্ক নষ্ট হলে তথ্য রক্ষার জন্য ব্যাকআপ ডাউনলোড করে অন্য জায়গায়ও সংরক্ষণ করুন।
        </p>
        {error && <p className="mosque-inline-error" role="alert">{error}</p>}

        <section className="mosque-panel-card mosque-backup-panel">
          <div className="mosque-backup-heading">
            <h2>ব্যাকআপের তালিকা</h2>
            <span>{backups.length}টি ব্যাকআপ</span>
          </div>
          <ResponsiveDataTable
            columns={columns}
            data={backups}
            keyField="id"
            paginationPerPage={10}
            hideExports
            searchLabel="ব্যাকআপ খুঁজুন"
            searchPlaceholder="ব্যাকআপের নাম লিখে খুঁজুন"
            noDataComponent={loading ? 'ব্যাকআপ লোড হচ্ছে…' : 'কোনো ব্যাকআপ পাওয়া যায়নি।'}
            toolbarAction={(
              <button
                type="button"
                onClick={() => void createBackup()}
                disabled={creating}
                className="platform-backup-create-button"
              >
                <FontAwesomeIcon icon={faDatabase} aria-hidden="true" />
                {creating ? 'তৈরি হচ্ছে…' : 'এখনই ব্যাকআপ নিন'}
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

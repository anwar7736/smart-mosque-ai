'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Swal from 'sweetalert2';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faBan,
  faCircleCheck,
  faKey,
  faPenToSquare,
  faTrashCan,
  faUserSecret,
} from '@fortawesome/free-solid-svg-icons';
import confirmAction from '../../utils/confirmAction';
import ResponsiveDataTable from '../ResponsiveDataTable';
import { getCurrentMonthDateRange } from '../../utils/dateRange';
import cogoToast from '../../utils/cogoToast';
import { validateFormFields } from '../../utils/form-validation';

type Plan = { id: number; name: string; active: boolean; price: string | number; currency: string };
type Tenant = {
  id: number;
  name: string;
  slug: string;
  status: 'active' | 'suspended';
  users_count: number;
  subscriptions: Array<{ plan_id: number; plan: { id: number; name: string } | null }>;
};
type UserRecord = {
  id: number;
  name: string;
  username: string;
  email: string;
  phone: string;
  token_no: number;
  role: 'admin' | 'user';
  status: 'active' | 'inactive';
  address: string | null;
};
type UserPage = { data: UserRecord[]; current_page: number; last_page: number; total: number };
type ImpersonationAudit = {
  id: number;
  platform_admin_username: string;
  target_username: string;
  reason: string;
  started_at: string;
  expires_at: string;
  ended_at: string | null;
};
type AuditPage = { data: ImpersonationAudit[]; current_page: number; last_page: number; total: number };
type TenantForm = { name: string; slug: string; status: 'active' | 'suspended'; plan_id: string };
type UserForm = {
  name: string;
  username: string;
  email: string;
  phone: string;
  role: 'admin' | 'user';
  status: 'active' | 'inactive';
  address: string;
  password: string;
  password_confirmation: string;
};
type UserFormKey = keyof UserForm;
type UserErrors = Partial<Record<UserFormKey, string>>;
type RequestError = Error & { validationErrors?: Record<string, string[]> };

const emptyUserForm: UserForm = {
  name: '',
  username: '',
  email: '',
  phone: '',
  role: 'user',
  status: 'active',
  address: '',
  password: '',
  password_confirmation: '',
};

async function readJson(response: Response): Promise<unknown> {
  const result: unknown = await response.json().catch(() => null);
  if (response.ok) return result;

  const record = result && typeof result === 'object' ? result as Record<string, unknown> : {};
  const error = new Error(typeof record.message === 'string' ? record.message : 'অনুরোধটি সম্পন্ন করা যায়নি।') as RequestError;
  if (record.errors && typeof record.errors === 'object') {
    error.validationErrors = record.errors as Record<string, string[]>;
  }
  throw error;
}

function mapValidationErrors(error: unknown): Record<string, string[]> {
  return error instanceof Error && 'validationErrors' in error && error.validationErrors
    ? error.validationErrors as Record<string, string[]>
    : {};
}

function firstError(value: string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : undefined;
}

export default function PlatformTenantDetails({ tenantId }: { tenantId: string }) {
  const router = useRouter();
  const [tenant, setTenant] = useState<Tenant | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [tenantForm, setTenantForm] = useState<TenantForm>({
    name: '',
    slug: '',
    status: 'active',
    plan_id: '',
  });
  const [tenantErrors, setTenantErrors] = useState<Partial<Record<keyof TenantForm, string>>>({});
  const [users, setUsers] = useState<UserPage>({ data: [], current_page: 1, last_page: 1, total: 0 });
  const [audits, setAudits] = useState<AuditPage>({
    data: [],
    current_page: 1,
    last_page: 1,
    total: 0,
  });
  const [auditsPage, setAuditsPage] = useState(1);
  const [auditDateRange, setAuditDateRange] = useState(getCurrentMonthDateRange);
  const [auditError, setAuditError] = useState('');
  const [usersPage, setUsersPage] = useState(1);
  const [usersRefreshKey, setUsersRefreshKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [usersLoading, setUsersLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [tenantPending, setTenantPending] = useState(false);
  const [actionUserId, setActionUserId] = useState<number | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserRecord | null>(null);
  const [userForm, setUserForm] = useState<UserForm>(emptyUserForm);
  const [userErrors, setUserErrors] = useState<UserErrors>({});
  const [userPending, setUserPending] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setPageError('');
    Promise.all([
      fetch(`/api/backend/platform/tenants/${tenantId}`, { cache: 'no-store' }),
      fetch('/api/backend/platform/plans', { cache: 'no-store' }),
    ])
      .then(async ([tenantResponse, plansResponse]) => {
        const [tenantResult, plansResult] = await Promise.all([
          readJson(tenantResponse),
          readJson(plansResponse),
        ]);
        if (!tenantResult || typeof tenantResult !== 'object' || !('id' in tenantResult)) {
          throw new Error('মসজিদের উত্তর সঠিক নয়।');
        }
        if (!Array.isArray(plansResult)) throw new Error('সাবস্ক্রিপশন প্যাকেজের উত্তর সঠিক নয়।');
        if (!active) return;
        const tenantData = tenantResult as Tenant;
        setTenant(tenantData);
        setTenantForm({
          name: tenantData.name,
          slug: tenantData.slug,
          status: tenantData.status,
          plan_id: String(tenantData.subscriptions?.[0]?.plan_id || ''),
        });
        setPlans(plansResult as Plan[]);
      })
      .catch((reason) => {
        if (active) setPageError(reason instanceof Error ? reason.message : 'মসজিদের বিস্তারিত লোড করা যায়নি।');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [tenantId]);

  useEffect(() => {
    let active = true;
    setUsersLoading(true);
    fetch(`/api/backend/platform/tenants/${tenantId}/users?page=${usersPage}`, { cache: 'no-store' })
      .then(readJson)
      .then((result) => {
        if (!result || typeof result !== 'object' || !('data' in result) || !Array.isArray(result.data)) {
          throw new Error('মসজিদ ব্যবহারকারীদের উত্তর সঠিক নয়।');
        }
        if (active) setUsers(result as UserPage);
      })
      .catch((reason) => {
        if (active) setPageError(reason instanceof Error ? reason.message : 'মসজিদ ব্যবহারকারী লোড করা যায়নি।');
      })
      .finally(() => {
        if (active) setUsersLoading(false);
      });
    return () => {
      active = false;
    };
  }, [tenantId, usersPage, usersRefreshKey]);

  useEffect(() => {
    let active = true;
    if (!auditDateRange.from_date || !auditDateRange.to_date || auditDateRange.from_date > auditDateRange.to_date) {
      setAuditError('সঠিক তারিখের পরিসর নির্বাচন করুন।');
      return () => {
        active = false;
      };
    }
    setAuditError('');
    const params = new URLSearchParams({
      page: String(auditsPage),
      from_date: auditDateRange.from_date,
      to_date: auditDateRange.to_date,
    });
    fetch(`/api/backend/platform/tenants/${tenantId}/impersonations?${params}`, { cache: 'no-store' })
      .then(readJson)
      .then((result) => {
        if (!result || typeof result !== 'object' || !('data' in result) || !Array.isArray(result.data)) {
          throw new Error('অনুকরণ অডিটের উত্তর সঠিক নয়।');
        }
        if (active) setAudits(result as AuditPage);
      })
      .catch((reason) => {
        if (active) setAuditError(reason instanceof Error ? reason.message : 'অনুকরণ ইতিহাস লোড করা যায়নি।');
      });
    return () => {
      active = false;
    };
  }, [tenantId, auditsPage, auditDateRange.from_date, auditDateRange.to_date]);

  async function saveTenant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const errors: Partial<Record<keyof TenantForm, string>> = {};
    Object.assign(errors, validateFormFields(event.currentTarget));
    if (!tenantForm.name.trim()) errors.name = 'মসজিদের নাম লিখুন।';
    if (!tenantForm.slug.trim()) errors.slug = 'ওয়ার্কস্পেস স্লাগ লিখুন।';
    if (!tenantForm.plan_id) errors.plan_id = 'সাবস্ক্রিপশন প্যাকেজ নির্বাচন করুন।';
    setTenantErrors(errors);
    if (Object.keys(errors).length) return;
    if (tenantForm.status !== tenant?.status) {
      const status = tenantForm.status;
      const confirmed = await confirmAction({
        title: `${status === 'suspended' ? 'স্থগিত করুন' : 'পুনরায় সক্রিয় করুন'} ${tenant?.name}?`,
        text: status === 'suspended'
          ? 'এই মসজিদের সদস্যরা আর ওয়ার্কস্পেস ব্যবহার করতে পারবে না।'
          : 'এই মসজিদের সদস্যরা আবার ওয়ার্কস্পেস ব্যবহার করতে পারবে।',
        confirmButtonText: status === 'suspended' ? 'মসজিদ স্থগিত করুন' : 'মসজিদ পুনরায় সক্রিয় করুন',
      });
      if (!confirmed) return;
    }

    setTenantPending(true);
    setPageError('');
    try {
      const currentPlanId = tenant?.subscriptions?.[0]?.plan_id;
      const payload: Record<string, string | number> = {
        name: tenantForm.name.trim(),
        slug: tenantForm.slug.trim().toLowerCase(),
        status: tenantForm.status,
      };
      if (Number(tenantForm.plan_id) !== currentPlanId) payload.plan_id = Number(tenantForm.plan_id);
      const response = await fetch(`/api/backend/platform/tenants/${tenantId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = await readJson(response);
      if (!result || typeof result !== 'object' || !('id' in result)) {
        throw new Error('মসজিদ আপডেটের উত্তর সঠিক নয়।');
      }
      const updatedTenant = result as Tenant;
      setTenant(updatedTenant);
      setTenantForm({
        name: updatedTenant.name,
        slug: updatedTenant.slug,
        status: updatedTenant.status,
        plan_id: String(updatedTenant.subscriptions?.[0]?.plan_id || ''),
      });
      setTenantErrors({});
      cogoToast.success('মসজিদ সেটিংস সংরক্ষিত হয়েছে।');
    } catch (reason) {
      const validationErrors = mapValidationErrors(reason);
      setTenantErrors({
        name: firstError(validationErrors.name),
        slug: firstError(validationErrors.slug),
        status: firstError(validationErrors.status),
        plan_id: firstError(validationErrors.plan_id),
      });
      if (!Object.keys(validationErrors).length) {
        const message = reason instanceof Error ? reason.message : 'মসজিদ আপডেট করা যায়নি।';
        setPageError(message);
        cogoToast.error(message);
      }
    } finally {
      setTenantPending(false);
    }
  }

  function openCreateUser() {
    setEditingUser(null);
    setUserForm(emptyUserForm);
    setUserErrors({});
    setEditorOpen(true);
  }

  function openEditUser(user: UserRecord) {
    setEditingUser(user);
    setUserForm({
      name: user.name,
      username: user.username,
      email: user.email,
      phone: user.phone,
      role: user.role,
      status: user.status,
      address: user.address || '',
      password: '',
      password_confirmation: '',
    });
    setUserErrors({});
    setEditorOpen(true);
  }

  function updateUserForm(key: UserFormKey, value: string) {
    setUserForm((current) => ({ ...current, [key]: value }));
    setUserErrors((current) => ({ ...current, [key]: undefined }));
  }

  async function saveUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const errors: UserErrors = {};
    Object.assign(errors, validateFormFields(event.currentTarget));
    if (!userForm.name.trim()) errors.name = 'নাম লিখুন।';
    if (!userForm.username.trim()) errors.username = 'ইউজারনেম লিখুন।';
    if (!userForm.email.trim()) errors.email = 'ইমেইল ঠিকানা লিখুন।';
    if (!userForm.phone.trim()) errors.phone = 'ফোন নম্বর লিখুন।';
    if (!editingUser && userForm.password.length < 12) errors.password = 'কমপক্ষে ১২টি অক্ষর ব্যবহার করুন।';
    if (userForm.password && userForm.password.length < 12) errors.password = 'কমপক্ষে ১২টি অক্ষর ব্যবহার করুন।';
    if (!editingUser && !userForm.password_confirmation) {
      errors.password_confirmation = 'পাসওয়ার্ড নিশ্চিত করুন।';
    } else if (userForm.password !== userForm.password_confirmation && (userForm.password || userForm.password_confirmation)) {
      errors.password_confirmation = 'পাসওয়ার্ড নিশ্চিতকরণ মিলছে না।';
    }
    setUserErrors(errors);
    if (Object.keys(errors).length) return;

    setUserPending(true);
    setPageError('');
    try {
      const payload: Partial<UserForm> = { ...userForm };
      if (editingUser && !userForm.password) {
        delete payload.password;
        delete payload.password_confirmation;
      }
      const response = await fetch(
        editingUser
          ? `/api/backend/platform/tenants/${tenantId}/users/${editingUser.id}`
          : `/api/backend/platform/tenants/${tenantId}/users`,
        {
          method: editingUser ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      const result = await readJson(response);
      if (!result || typeof result !== 'object' || !('data' in result)) {
        throw new Error('ব্যবহারকারীর উত্তর সঠিক নয়।');
      }
      const savedUser = result.data as UserRecord;
      if (editingUser) {
        setUsers((current) => ({
          ...current,
          data: current.data.map((user) => user.id === savedUser.id ? savedUser : user),
        }));
      } else {
        setUsersPage(1);
        setUsersRefreshKey((current) => current + 1);
      }
      cogoToast.success(editingUser ? 'মসজিদ ব্যবহারকারী আপডেট হয়েছে।' : 'মসজিদ ব্যবহারকারী তৈরি হয়েছে।');
      setTenant((current) => current ? {
        ...current,
        users_count: current.users_count + (editingUser ? 0 : 1),
      } : current);
      setEditorOpen(false);
    } catch (reason) {
      const validationErrors = mapValidationErrors(reason);
      setUserErrors({
        name: firstError(validationErrors.name),
        username: firstError(validationErrors.username),
        email: firstError(validationErrors.email),
        phone: firstError(validationErrors.phone),
        role: firstError(validationErrors.role),
        status: firstError(validationErrors.status),
        address: firstError(validationErrors.address),
        password: firstError(validationErrors.password),
        password_confirmation: firstError(validationErrors.password_confirmation),
      });
      if (!Object.keys(validationErrors).length) {
        const message = reason instanceof Error ? reason.message : 'ব্যবহারকারী সংরক্ষণ করা যায়নি।';
        setPageError(message);
        cogoToast.error(message);
      }
    } finally {
      setUserPending(false);
    }
  }

  async function changeUserStatus(user: UserRecord) {
    const status = user.status === 'active' ? 'inactive' : 'active';
    const confirmed = await confirmAction({
      title: `${status === 'inactive' ? 'স্থগিত করুন' : 'পুনরায় সক্রিয় করুন'} ${user.name}?`,
      text: status === 'inactive'
        ? 'এই অ্যাকাউন্ট আর সাইন ইন করতে পারবে না।'
        : 'এই অ্যাকাউন্ট আবার সাইন ইন করতে পারবে।',
      confirmButtonText: status === 'inactive' ? 'ব্যবহারকারী স্থগিত করুন' : 'ব্যবহারকারী পুনরায় সক্রিয় করুন',
    });
    if (!confirmed) return;

    setActionUserId(user.id);
    setPageError('');
    try {
      await readJson(await fetch(`/api/backend/platform/tenants/${tenantId}/users/${user.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      }));
      setUsers((current) => ({
        ...current,
        data: current.data.map((item) => item.id === user.id ? { ...item, status } : item),
      }));
    } catch (reason) {
      setPageError(reason instanceof Error ? reason.message : 'ব্যবহারকারীর অবস্থা আপডেট করা যায়নি।');
    } finally {
      setActionUserId(null);
    }
  }

  async function sendPasswordReset(user: UserRecord) {
    const confirmed = await confirmAction({
      title: `${user.name}-কে পাসওয়ার্ড রিসেট পাঠাবেন?`,
      text: `রিসেট নির্দেশনা ${user.email}-এ পাঠানো হবে।`,
      confirmButtonText: 'রিসেট ইমেইল পাঠান',
    });
    if (!confirmed) return;

    setActionUserId(user.id);
    setPageError('');
    try {
      const result = await readJson(await fetch(
        `/api/backend/platform/tenants/${tenantId}/users/${user.id}/password-reset`,
        { method: 'POST' }
      ));
      if (result && typeof result === 'object' && 'message' in result) {
        await Swal.fire({ title: 'রিসেট ইমেইল পাঠানো হয়েছে', text: String(result.message), icon: 'success' });
      }
    } catch (reason) {
      setPageError(reason instanceof Error ? reason.message : 'পাসওয়ার্ড রিসেট পাঠানো যায়নি।');
    } finally {
      setActionUserId(null);
    }
  }

  async function deleteUser(user: UserRecord) {
    const confirmed = await confirmAction({
      title: `${user.name}-কে স্থায়ীভাবে মুছবেন?`,
      text: 'এতে সংশ্লিষ্ট মিল অর্ডার ও নোটিফিকেশনও মুছে যাবে। অনুকরণ অডিট রেকর্ড রাখা হবে। কাজটি ফিরিয়ে আনা যাবে না।',
      confirmButtonText: 'ব্যবহারকারী মুছে ফেলুন',
    });
    if (!confirmed) return;

    setActionUserId(user.id);
    setPageError('');
    try {
      await readJson(await fetch(`/api/backend/platform/tenants/${tenantId}/users/${user.id}`, {
        method: 'DELETE',
      }));
      setUsers((current) => ({
        ...current,
        data: current.data.filter((item) => item.id !== user.id),
        total: Math.max(0, current.total - 1),
      }));
      setTenant((current) => current ? { ...current, users_count: Math.max(0, current.users_count - 1) } : current);
    } catch (reason) {
      setPageError(reason instanceof Error ? reason.message : 'ব্যবহারকারী মুছে ফেলা যায়নি।');
    } finally {
      setActionUserId(null);
    }
  }

  async function impersonate(user: UserRecord) {
    const confirmation = await Swal.fire({
      title: `${user.name}-এর হিসেবে সেশন অনুকরণ করবেন?`,
      text: 'এই পড়া/লেখা সেশনটি নিরীক্ষিত এবং ১৫ মিনিট পরে মেয়াদোত্তীর্ণ হবে। সহায়তা করার কারণ লিখুন।',
      input: 'textarea',
      inputLabel: 'অডিটের কারণ',
      inputPlaceholder: 'উদাহরণ: সহায়তা অনুরোধ #123 তদন্ত করছি',
      inputAttributes: { 'aria-label': 'অডিটের কারণ' },
      inputValidator: (value) => !value?.trim() || value.trim().length < 8
        ? 'কমপক্ষে ৮ অক্ষরের কারণ লিখুন.'
        : null,
      showCancelButton: true,
      confirmButtonText: 'অনুকরণ শুরু করুন',
      cancelButtonText: 'বাতিল',
      confirmButtonColor: '#b45309',
      cancelButtonColor: '#64748b',
      reverseButtons: true,
    });
    if (!confirmation.isConfirmed || !tenant) return;

    setActionUserId(user.id);
    setPageError('');
    try {
      const response = await fetch('/api/platform/impersonation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: user.id, reason: confirmation.value }),
      });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message = result && typeof result === 'object' && 'message' in result
          ? String(result.message)
          : 'অনুকরণ শুরু করা যায়নি।';
        throw new Error(message);
      }
      if (!result || typeof result !== 'object' || !('user' in result) || !result.user || typeof result.user !== 'object') {
        throw new Error('অনুকরণ উত্তরটি সঠিক নয়।');
      }
      const impersonatedUser = result.user as UserRecord;
      localStorage.setItem('login', impersonatedUser.role === 'admin' ? impersonatedUser.username : 'true');
      localStorage.setItem('id', String(impersonatedUser.id));
      localStorage.setItem('name', impersonatedUser.name);
      localStorage.setItem('email', impersonatedUser.email);
      localStorage.setItem('phone', impersonatedUser.phone);
      localStorage.setItem('token_no', String(impersonatedUser.token_no));
      localStorage.setItem('tenant_slug', tenant.slug);
      localStorage.setItem('shop_name', tenant.name);
      localStorage.removeItem('demo_preview');
      if (impersonatedUser.address) localStorage.setItem('address', impersonatedUser.address);
      window.location.assign(impersonatedUser.role === 'admin' ? `/t/${tenant.slug}/admin` : `/t/${tenant.slug}`);
    } catch (reason) {
      setPageError(reason instanceof Error ? reason.message : 'অনুকরণ শুরু করা যায়নি।');
    } finally {
      setActionUserId(null);
    }
  }

  async function deleteTenant() {
    if (!tenant) return;
    const confirmed = await confirmAction({
      title: `${tenant.name}-কে স্থায়ীভাবে মুছবেন?`,
      text: 'এতে ব্যবহারকারী, মসজিদ রেকর্ড, সাবস্ক্রিপশন এবং SaaS পেমেন্ট ইতিহাস মুছে যাবে। প্ল্যাটফর্ম অনুকরণ অডিট রেকর্ড রাখা হবে। কাজটি ফিরিয়ে আনা যাবে না।',
      confirmButtonText: 'মসজিদ ও সব তথ্য মুছে ফেলুন',
    });
    if (!confirmed) return;

    setTenantPending(true);
    setPageError('');
    try {
      await readJson(await fetch(`/api/backend/platform/tenants/${tenant.id}`, { method: 'DELETE' }));
      router.replace('/platform');
    } catch (reason) {
      setPageError(reason instanceof Error ? reason.message : 'মসজিদ মুছে ফেলা যায়নি।');
    } finally {
      setTenantPending(false);
    }
  }

  function fieldError(errors: Partial<Record<keyof TenantForm, string>>, key: keyof TenantForm, id: string) {
    return errors[key] ? <p className="field-error" id={`${id}-error`} role="alert">{errors[key]}</p> : null;
  }

  function userFieldError(key: UserFormKey, id: string) {
    return userErrors[key] ? <p className="field-error" id={`${id}-error`} role="alert">{userErrors[key]}</p> : null;
  }

  if (loading) {
    return <section className="platform-page"><div className="platform-panel">মসজিদের বিস্তারিত লোড হচ্ছে…</div></section>;
  }
  if (!tenant) {
    return (
      <section className="platform-page">
        <p className="rounded-xl bg-red-950 px-4 py-3 text-red-200" role="alert">{pageError || 'মসজিদ পাওয়া যায়নি।'}</p>
        <Link href="/platform" className="mt-4 inline-block text-emerald-700">প্ল্যাটফর্মে ফিরে যান</Link>
      </section>
    );
  }

  const userColumns = [
    { name: 'নাম', selector: (user: UserRecord) => user.name, sortable: true },
    { name: 'ইমেইল', selector: (user: UserRecord) => user.email, sortable: true },
    { name: 'ইউজারনেম / টোকেন', selector: (user: UserRecord) => `${user.username} / ${user.token_no}`, sortable: true },
    { name: 'যোগাযোগ', selector: (user: UserRecord) => user.phone, sortable: true },
    { name: 'ভূমিকা', selector: (user: UserRecord) => user.role, sortable: true },
    { name: 'অবস্থা', selector: (user: UserRecord) => user.status, sortable: true },
    {
      name: 'পদক্ষেপ',
      selector: (user: UserRecord) => user.id,
      sortable: false,
      exportable: false,
      width: '216px',
      minWidth: '216px',
      cell: (user: UserRecord) => (
        <div className="table-action-group">
          <button className="table-action-button table-action-success" type="button" onClick={() => openEditUser(user)} title={`${user.name} সম্পাদনা করুন`} aria-label={`${user.name} সম্পাদনা করুন`}>
            <FontAwesomeIcon icon={faPenToSquare} aria-hidden="true" />
          </button>
          <button className={`table-action-button ${user.status === 'active' ? 'table-action-warning' : 'table-action-success'}`} type="button" onClick={() => changeUserStatus(user)} disabled={actionUserId === user.id} title={user.status === 'active' ? `${user.name} স্থগিত করুন` : `${user.name} পুনরায় সক্রিয় করুন`} aria-label={user.status === 'active' ? `${user.name} স্থগিত করুন` : `${user.name} পুনরায় সক্রিয় করুন`}>
            <FontAwesomeIcon icon={user.status === 'active' ? faBan : faCircleCheck} aria-hidden="true" />
          </button>
          <button className="table-action-button" type="button" onClick={() => sendPasswordReset(user)} disabled={actionUserId === user.id} title={`${user.name}-এর পাসওয়ার্ড রিসেট করুন`} aria-label={`${user.name}-এর পাসওয়ার্ড রিসেট করুন`}>
            <FontAwesomeIcon icon={faKey} aria-hidden="true" />
          </button>
          <button className="table-action-button table-action-warning" type="button" onClick={() => impersonate(user)} disabled={actionUserId === user.id || user.status !== 'active' || tenant.status !== 'active'} title={`${user.name}-এর হিসেবে অনুকরণ করুন`} aria-label={`${user.name}-এর হিসেবে অনুকরণ করুন`}>
            <FontAwesomeIcon icon={faUserSecret} aria-hidden="true" />
          </button>
          <button className="table-action-button table-action-danger" type="button" onClick={() => deleteUser(user)} disabled={actionUserId === user.id} title={`${user.name} মুছে ফেলুন`} aria-label={`${user.name} মুছে ফেলুন`}>
            <FontAwesomeIcon icon={faTrashCan} aria-hidden="true" />
          </button>
        </div>
      ),
    },
  ];
  const auditRows = audits.data.map((audit) => ({
    ...audit,
    status: audit.ended_at ? 'শেষ হয়েছে' : new Date(audit.expires_at).getTime() <= Date.now() ? 'মেয়াদোত্তীর্ণ' : 'সক্রিয়',
  }));
  const auditColumns = [
    { name: 'শুরু', selector: (audit: ImpersonationAudit) => new Date(audit.started_at).toLocaleString(), sortable: true },
    { name: 'প্ল্যাটফর্ম অ্যাডমিন', selector: (audit: ImpersonationAudit) => audit.platform_admin_username, sortable: true },
    { name: 'অনুকৃত ব্যবহারকারী', selector: (audit: ImpersonationAudit) => audit.target_username, sortable: true },
    { name: 'কারণ', selector: (audit: ImpersonationAudit) => audit.reason, sortable: true },
    { name: 'মেয়াদ শেষ', selector: (audit: ImpersonationAudit) => new Date(audit.expires_at).toLocaleString(), sortable: true },
    { name: 'অবস্থা', selector: (audit: typeof auditRows[number]) => audit.status, sortable: true },
  ];

  return (
    <section className="platform-page">
      <div>
        <Link href="/platform/tenants" className="text-sm font-bold text-emerald-700 hover:text-emerald-800">← মসজিদে ফিরে যান</Link>
        <div className="tenant-workspace-heading mt-3 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mt-3 text-xs font-bold uppercase tracking-[.14em] text-emerald-700">মসজিদ ওয়ার্কস্পেস</p>
            <h1 className="mt-1 text-3xl font-extrabold">{tenant.name}</h1>
            <p className="mt-1 text-sm text-slate-400">/t/{tenant.slug} · {tenant.users_count} users</p>
          </div>
          <button type="button" className="rounded-xl border border-red-800 bg-rose-50 px-4 py-2 font-bold text-rose-700 disabled:opacity-50" onClick={deleteTenant} disabled={tenantPending}>
            মসজিদ স্থায়ীভাবে মুছুন
          </button>
        </div>

        {pageError && <p className="mt-5 rounded-xl bg-red-950 px-4 py-3 text-red-200" role="alert">{pageError}</p>}

        <form noValidate onSubmit={saveTenant} className="platform-panel mt-6 grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <p className="mb-1 text-xs font-bold uppercase tracking-[.14em] text-emerald-700">ওয়ার্কস্পেস সেটআপ</p>
            <h2 className="m-0 text-xl font-extrabold">মসজিদ সেটিংস</h2>
          </div>
          <div className="auth-field">
            <label htmlFor="tenant-name">মসজিদের নাম</label>
            <input id="tenant-name" name="name" required className={`form-control${tenantErrors.name ? ' is-invalid' : ''}`}
              value={tenantForm.name} aria-invalid={Boolean(tenantErrors.name)}
              aria-describedby={tenantErrors.name ? 'tenant-name-error' : undefined}
              onChange={(event) => {
                setTenantForm((current) => ({ ...current, name: event.target.value }));
                setTenantErrors((current) => ({ ...current, name: undefined }));
              }} />
            {fieldError(tenantErrors, 'name', 'tenant-name')}
          </div>
          <div className="auth-field">
            <label htmlFor="tenant-slug">ওয়ার্কস্পেস স্লাগ</label>
            <input id="tenant-slug" name="slug" required className={`form-control${tenantErrors.slug ? ' is-invalid' : ''}`}
              value={tenantForm.slug} aria-invalid={Boolean(tenantErrors.slug)}
              aria-describedby={tenantErrors.slug ? 'tenant-slug-error' : undefined}
              onChange={(event) => {
                setTenantForm((current) => ({ ...current, slug: event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') }));
                setTenantErrors((current) => ({ ...current, slug: undefined }));
              }} />
            {fieldError(tenantErrors, 'slug', 'tenant-slug')}
          </div>
          <div className="auth-field">
            <label htmlFor="tenant-status">অবস্থা</label>
            <select id="tenant-status" name="status" required className={`form-control${tenantErrors.status ? ' is-invalid' : ''}`}
              value={tenantForm.status} aria-invalid={Boolean(tenantErrors.status)}
              aria-describedby={tenantErrors.status ? 'tenant-status-error' : undefined}
              onChange={(event) => setTenantForm((current) => ({ ...current, status: event.target.value as TenantForm['status'] }))}>
              <option value="active">সক্রিয়</option>
              <option value="suspended">স্থগিত</option>
            </select>
            {fieldError(tenantErrors, 'status', 'tenant-status')}
          </div>
          <div className="auth-field">
            <label htmlFor="tenant-plan">সাবস্ক্রিপশন প্যাকেজ</label>
            <select id="tenant-plan" name="plan_id" required className={`form-control${tenantErrors.plan_id ? ' is-invalid' : ''}`}
              value={tenantForm.plan_id} aria-invalid={Boolean(tenantErrors.plan_id)}
              aria-describedby={tenantErrors.plan_id ? 'tenant-plan-error' : undefined}
              onChange={(event) => {
                setTenantForm((current) => ({ ...current, plan_id: event.target.value }));
                setTenantErrors((current) => ({ ...current, plan_id: undefined }));
              }}>
              <option value="">প্যাকেজ নির্বাচন করুন</option>
              {plans.filter((plan) => plan.active || plan.id === Number(tenantForm.plan_id)).map((plan) => (
                <option key={plan.id} value={plan.id}>{plan.name} · {plan.currency} {Number(plan.price).toLocaleString()}</option>
              ))}
            </select>
            {fieldError(tenantErrors, 'plan_id', 'tenant-plan')}
          </div>
          <div className="flex justify-end md:col-span-2">
            <button type="submit" className="rounded-lg bg-emerald-700 px-4 py-2 font-semibold text-white disabled:opacity-50" disabled={tenantPending}>
              {tenantPending ? 'সংরক্ষণ হচ্ছে…' : 'মসজিদ সেটিংস সংরক্ষণ করুন'}
            </button>
          </div>
        </form>

        <div className="platform-panel mt-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold">মসজিদ ব্যবহারকারী</h2>
              <p className="mt-1 text-sm text-slate-400">মসজিদ অ্যাডমিনিস্ট্রেটর ও সদস্য পরিচালনা করুন।</p>
            </div>
            <button type="button" className="rounded-lg bg-emerald-700 px-4 py-2 font-semibold text-white" onClick={openCreateUser}>
              Create user
            </button>
          </div>

          {usersLoading ? <p className="py-5 text-slate-400">মসজিদ ব্যবহারকারী লোড হচ্ছে…</p> : (
            <ResponsiveDataTable columns={userColumns} data={users.data} keyField="id" pagination={false} paginationPerPage={5} />
          )}
          <div className="platform-pagination mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-400">
            <span>{users.total} users</span>
            <div className="platform-pagination-controls flex flex-wrap items-center gap-2">
              <button type="button" className="rounded-lg border border-slate-700 px-3 py-2 disabled:opacity-50" disabled={usersLoading || usersPage <= 1} onClick={() => setUsersPage((current) => Math.max(1, current - 1))}              >পূর্ববর্তী</button>
              <span>পৃষ্ঠা {users.current_page} / {users.last_page}</span>
              <button type="button" className="rounded-lg border border-slate-700 px-3 py-2 disabled:opacity-50" disabled={usersLoading || usersPage >= users.last_page} onClick={() => setUsersPage((current) => Math.min(users.last_page, current + 1))}              >পরবর্তী</button>
            </div>
          </div>
        </div>

        <div className="platform-panel mt-8">
            <div className="mb-4">
              <h2 className="text-xl font-semibold">অনুকরণ অডিট ইতিহাস</h2>
              <p className="mt-1 text-sm text-slate-400">{audits.total} recorded support sessions.</p>
            </div>
            <div className="platform-date-filters mb-4">
              <label className="text-sm text-slate-400">From
                <input className="platform-filter" type="date" value={auditDateRange.from_date} onChange={(event) => {
                  setAuditDateRange((current) => ({...current, from_date: event.target.value}));
                  setAuditsPage(1);
                }} />
              </label>
              <label className="text-sm text-slate-400">To
                <input className="platform-filter" type="date" value={auditDateRange.to_date} onChange={(event) => {
                  setAuditDateRange((current) => ({...current, to_date: event.target.value}));
                  setAuditsPage(1);
                }} />
              </label>
              <button type="button" className="platform-filter platform-date-reset" onClick={() => {
                setAuditDateRange(getCurrentMonthDateRange());
                setAuditsPage(1);
              }}>তারিখ রিসেট করুন</button>
            </div>
            {auditError && <p className="mb-4 rounded-xl bg-red-950 px-4 py-3 text-red-200" role="alert">{auditError}</p>}
            <ResponsiveDataTable columns={auditColumns} data={auditError ? [] : auditRows} keyField="id" pagination={false} paginationPerPage={5} />
            <div className="platform-pagination mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-400">
              <span>পৃষ্ঠা {audits.current_page} / {audits.last_page}</span>
              <div className="platform-pagination-controls flex flex-wrap items-center gap-2">
                <button type="button" className="rounded-lg border border-slate-700 px-3 py-2 disabled:opacity-50" onClick={() => setAuditsPage((current) => Math.max(1, current - 1))} disabled={auditsPage <= 1}                >পূর্ববর্তী</button>
                <button type="button" className="rounded-lg border border-slate-700 px-3 py-2 disabled:opacity-50" onClick={() => setAuditsPage((current) => Math.min(audits.last_page, current + 1))} disabled={auditsPage >= audits.last_page}                >পরবর্তী</button>
              </div>
            </div>
        </div>
      </div>

      {editorOpen && (
        <div className="fixed inset-0 z-[1500] flex items-start justify-center overflow-y-auto bg-black/70 p-4" role="presentation">
          <form
            noValidate
            onSubmit={saveUser}
            className="platform-user-editor platform-inline-form my-8 grid w-full max-w-3xl gap-4 rounded-2xl border p-5 md:grid-cols-2"
            role="dialog"
            aria-modal="true"
            aria-labelledby="tenant-user-dialog-title"
          >
            <div className="md:col-span-2">
              <h2 id="tenant-user-dialog-title" className="text-xl font-semibold">{editingUser ? 'মসজিদ ব্যবহারকারী সম্পাদনা করুন' : 'মসজিদ ব্যবহারকারী তৈরি করুন'}</h2>
            </div>
            {([
              ['name', 'নাম', 'text'],
              ['username', 'ইউজারনেম', 'text'],
              ['email', 'ইমেইল', 'email'],
              ['phone', 'ফোন', 'tel'],
            ] as const).map(([key, label, type]) => {
              const id = `tenant-user-${key}`;
              return (
                <div className="auth-field" key={key}>
                  <label htmlFor={id}>{label}</label>
                  <input id={id} name={key} type={type} required className={`form-control${userErrors[key] ? ' is-invalid' : ''}`}
                    value={userForm[key]} aria-invalid={Boolean(userErrors[key])}
                    aria-describedby={userErrors[key] ? `${id}-error` : undefined}
                    onChange={(event) => updateUserForm(key, event.target.value)} />
                  {userFieldError(key, id)}
                </div>
              );
            })}
            <div className="auth-field">
              <label htmlFor="tenant-user-role">ভূমিকা</label>
              <select id="tenant-user-role" name="role" required className={`form-control${userErrors.role ? ' is-invalid' : ''}`}
                value={userForm.role} aria-invalid={Boolean(userErrors.role)}
                aria-describedby={userErrors.role ? 'tenant-user-role-error' : undefined}
                onChange={(event) => updateUserForm('role', event.target.value as UserForm['role'])}>
                <option value="user">সদস্য</option>
                <option value="admin">অ্যাডমিনিস্ট্রেটর</option>
              </select>
              {userFieldError('role', 'tenant-user-role')}
            </div>
            <div className="auth-field">
              <label htmlFor="tenant-user-status">অবস্থা</label>
              <select id="tenant-user-status" name="status" required className={`form-control${userErrors.status ? ' is-invalid' : ''}`}
                value={userForm.status} aria-invalid={Boolean(userErrors.status)}
                aria-describedby={userErrors.status ? 'tenant-user-status-error' : undefined}
                onChange={(event) => updateUserForm('status', event.target.value as UserForm['status'])}>
                <option value="active">সক্রিয়</option>
                <option value="inactive">স্থগিত</option>
              </select>
              {userFieldError('status', 'tenant-user-status')}
            </div>
            <div className="auth-field md:col-span-2">
              <label htmlFor="tenant-user-address">ঠিকানা</label>
              <textarea id="tenant-user-address" name="address" className={`form-control${userErrors.address ? ' is-invalid' : ''}`}
                value={userForm.address} aria-invalid={Boolean(userErrors.address)}
                aria-describedby={userErrors.address ? 'tenant-user-address-error' : undefined}
                onChange={(event) => updateUserForm('address', event.target.value)} />
              {userFieldError('address', 'tenant-user-address')}
            </div>
            <div className="auth-field">
              <label htmlFor="tenant-user-password">{editingUser ? 'নতুন পাসওয়ার্ড (ঐচ্ছিক)' : 'পাসওয়ার্ড'}</label>
              <input id="tenant-user-password" type="password" autoComplete="new-password"
                className={`form-control${userErrors.password ? ' is-invalid' : ''}`}
                value={userForm.password} aria-invalid={Boolean(userErrors.password)}
                aria-describedby={userErrors.password ? 'tenant-user-password-error' : undefined}
                onChange={(event) => updateUserForm('password', event.target.value)} />
              {userFieldError('password', 'tenant-user-password')}
            </div>
            <div className="auth-field">
              <label htmlFor="tenant-user-password-confirmation">পাসওয়ার্ড নিশ্চিত করুন</label>
              <input id="tenant-user-password-confirmation" type="password" autoComplete="new-password"
                className={`form-control${userErrors.password_confirmation ? ' is-invalid' : ''}`}
                value={userForm.password_confirmation} aria-invalid={Boolean(userErrors.password_confirmation)}
                aria-describedby={userErrors.password_confirmation ? 'tenant-user-password-confirmation-error' : undefined}
                onChange={(event) => updateUserForm('password_confirmation', event.target.value)} />
              {userFieldError('password_confirmation', 'tenant-user-password-confirmation')}
            </div>
            <div className="platform-modal-actions md:col-span-2">
              <button type="button" className="modal-action-cancel" onClick={() => setEditorOpen(false)} disabled={userPending}>বাতিল</button>
              <button type="submit" className="modal-action-submit" disabled={userPending}>
                {userPending ? 'সংরক্ষণ হচ্ছে…' : editingUser ? 'পরিবর্তন সংরক্ষণ করুন' : 'ব্যবহারকারী তৈরি করুন'}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}

'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faLayerGroup,
  faPause,
  faPenToSquare,
  faPlay,
  faPlus,
  faTrashCan,
  faXmark,
} from '@fortawesome/free-solid-svg-icons';
import confirmAction from '../../utils/confirmAction';
import cogoToast from '../../utils/cogoToast';
import { validateFormFields } from '../../utils/form-validation';

type Plan = {
  id: number;
  name: string;
  slug: string;
  price: string | number;
  currency: string;
  interval: 'monthly' | 'yearly';
  trial_days: number;
  max_members: number | null;
  features: string[] | null;
  active: boolean;
};

type PlanDraft = {
  name: string;
  price: string;
  interval: 'monthly' | 'yearly';
  trial_days: string;
  max_members: string;
  features: string;
  active: boolean;
};

type PlanFieldErrors = Partial<Record<keyof PlanDraft, string>>;

const EMPTY_DRAFT: PlanDraft = {
  name: '',
  price: '',
  interval: 'monthly',
  trial_days: '0',
  max_members: '',
  features: '',
  active: true,
};

const PLAN_FORM_FIELDS = new Set<keyof PlanDraft>([
  'name',
  'price',
  'interval',
  'trial_days',
  'max_members',
  'features',
]);

class PlanRequestError extends Error {
  constructor(message: string, readonly fieldErrors: PlanFieldErrors) {
    super(message);
    this.name = 'PlanRequestError';
  }
}

function isPlan(value: unknown): value is Plan {
  if (!value || typeof value !== 'object') return false;
  const plan = value as Record<string, unknown>;
  return typeof plan.id === 'number'
    && typeof plan.name === 'string'
    && typeof plan.slug === 'string'
    && (typeof plan.price === 'number' || typeof plan.price === 'string')
    && typeof plan.currency === 'string'
    && (plan.interval === 'monthly' || plan.interval === 'yearly')
    && typeof plan.trial_days === 'number'
    && (typeof plan.max_members === 'number' || plan.max_members === null)
    && (Array.isArray(plan.features) || plan.features === null)
    && typeof plan.active === 'boolean';
}

function getResponseError(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== 'object') return fallback;
  const data = payload as Record<string, unknown>;
  if (typeof data.message === 'string') return data.message;
  if (data.errors && typeof data.errors === 'object') {
    for (const value of Object.values(data.errors)) {
      if (Array.isArray(value) && typeof value[0] === 'string') return value[0];
    }
  }
  return fallback;
}

function getResponseFieldErrors(payload: unknown): PlanFieldErrors {
  if (!payload || typeof payload !== 'object') return {};
  const errors = (payload as Record<string, unknown>).errors;
  if (!errors || typeof errors !== 'object') return {};

  const fieldErrors: PlanFieldErrors = {};
  for (const [rawField, messages] of Object.entries(errors)) {
    const field = rawField.split('.')[0] as keyof PlanDraft;
    if (PLAN_FORM_FIELDS.has(field) && Array.isArray(messages) && typeof messages[0] === 'string') {
      fieldErrors[field] = messages[0];
    }
  }
  return fieldErrors;
}

function getNativeFieldErrors(form: HTMLFormElement): PlanFieldErrors {
  const errors: PlanFieldErrors = {};
  const fields = form.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('[name]');
  fields.forEach((field) => {
    const name = field.name as keyof PlanDraft;
    if (PLAN_FORM_FIELDS.has(name) && !field.validity.valid) {
      errors[name] = field.validationMessage;
    }
  });
  return errors;
}

async function readResponse(response: Response, fallback: string): Promise<unknown> {
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error(response.ok ? 'The subscription plan response was invalid.' : `${fallback} (${response.status}).`);
  }
  if (!response.ok) {
    throw new PlanRequestError(getResponseError(payload, fallback), getResponseFieldErrors(payload));
  }
  return payload;
}

function toDraft(plan: Plan): PlanDraft {
  return {
    name: plan.name,
    price: String(plan.price),
    interval: plan.interval,
    trial_days: String(plan.trial_days),
    max_members: plan.max_members === null ? '' : String(plan.max_members),
    features: (plan.features || []).join(', '),
    active: plan.active,
  };
}

function sortPlans(plans: Plan[]): Plan[] {
  return [...plans].sort((first, second) => Number(first.price) - Number(second.price));
}

export default function PlatformPlans() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState<number | null>(null);
  const [draft, setDraft] = useState<PlanDraft>(EMPTY_DRAFT);
  const [fieldErrors, setFieldErrors] = useState<PlanFieldErrors>({});
  const [saving, setSaving] = useState(false);
  const [pendingPlanId, setPendingPlanId] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/backend/platform/plans', { cache: 'no-store' })
      .then((response) => readResponse(response, 'Could not load subscription plans.'))
      .then((result) => {
        if (!active) return;
        if (!Array.isArray(result) || !result.every(isPlan)) {
          throw new Error('The subscription plans response was invalid.');
        }
        setPlans(sortPlans(result));
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : 'Could not load subscription plans.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function openCreateForm() {
    setDraft(EMPTY_DRAFT);
    setFieldErrors({});
    setEditingPlanId(null);
    setEditorOpen(true);
    setError('');
  }

  function openEditForm(plan: Plan) {
    setDraft(toDraft(plan));
    setFieldErrors({});
    setEditingPlanId(plan.id);
    setEditorOpen(true);
    setError('');
  }

  function closeForm() {
    setEditorOpen(false);
    setEditingPlanId(null);
    setDraft(EMPTY_DRAFT);
    setFieldErrors({});
  }

  function updateDraftField<Key extends keyof PlanDraft>(key: Key, value: PlanDraft[Key]) {
    setDraft((current) => ({ ...current, [key]: value }));
    setFieldErrors((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  async function savePlan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextFieldErrors = getNativeFieldErrors(event.currentTarget);
    Object.assign(nextFieldErrors, validateFormFields(event.currentTarget));
    if (!draft.name.trim()) nextFieldErrors.name = 'Please enter a plan name.';
    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      setError('');
      return;
    }

    setFieldErrors({});
    setSaving(true);
    setError('');
    const payload = {
      name: draft.name.trim(),
      price: Number(draft.price),
      currency: 'BDT',
      interval: draft.interval,
      trial_days: Number(draft.trial_days),
      max_members: draft.max_members.trim() ? Number(draft.max_members) : null,
      features: draft.features.split(',').map((feature) => feature.trim()).filter(Boolean),
      active: draft.active,
    };
    try {
      const response = await fetch(
        editingPlanId === null
          ? '/api/backend/platform/plans'
          : `/api/backend/platform/plans/${editingPlanId}`,
        {
          method: editingPlanId === null ? 'POST' : 'PUT',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      const result = await readResponse(response, 'Could not save subscription plan.');
      if (!isPlan(result)) throw new Error('The saved plan response was invalid.');
      setPlans((current) => sortPlans(editingPlanId === null
        ? [...current, result]
        : current.map((plan) => plan.id === result.id ? result : plan)));
      closeForm();
      cogoToast.success(editingPlanId === null ? 'Subscription plan created.' : 'Subscription plan updated.');
    } catch (reason: unknown) {
      if (reason instanceof PlanRequestError && Object.keys(reason.fieldErrors).length > 0) {
        setFieldErrors(reason.fieldErrors);
        cogoToast.error('Please correct the highlighted plan fields.');
      } else {
        const message = reason instanceof Error ? reason.message : 'Could not save subscription plan.';
        setError(message);
        cogoToast.error(message);
      }
    } finally {
      setSaving(false);
    }
  }

  async function changePlanStatus(plan: Plan) {
    const active = !plan.active;
    const confirmed = await confirmAction({
      title: `${active ? 'Activate' : 'Deactivate'} ${plan.name}?`,
      text: active
        ? 'This plan will be available for new subscriptions.'
        : 'This plan will no longer be available for new subscriptions.',
      confirmButtonText: active ? 'Activate plan' : 'Deactivate plan',
    });
    if (!confirmed) return;

    setPendingPlanId(plan.id);
    setError('');
    try {
      const response = await fetch(`/api/backend/platform/plans/${plan.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          name: plan.name,
          price: Number(plan.price),
          currency: plan.currency,
          interval: plan.interval,
          trial_days: plan.trial_days,
          max_members: plan.max_members,
          features: plan.features || [],
          active,
        }),
      });
      const result = await readResponse(response, 'Could not update plan status.');
      if (!isPlan(result)) throw new Error('The updated plan response was invalid.');
      setPlans((current) => sortPlans(current.map((item) => item.id === result.id ? result : item)));
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : 'Could not update plan status.');
    } finally {
      setPendingPlanId(null);
    }
  }

  async function deletePlan(plan: Plan) {
    const confirmed = await confirmAction({
      title: `Delete ${plan.name}?`,
      text: 'Plans linked to tenant subscriptions or payment history cannot be deleted. Deactivate those plans instead.',
      confirmButtonText: 'Delete plan',
    });
    if (!confirmed) return;

    setPendingPlanId(plan.id);
    setError('');
    try {
      const response = await fetch(`/api/backend/platform/plans/${plan.id}`, {
        method: 'DELETE',
        headers: { Accept: 'application/json' },
      });
      await readResponse(response, 'Could not delete subscription plan.');
      setPlans((current) => current.filter((item) => item.id !== plan.id));
      if (editingPlanId === plan.id) closeForm();
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : 'Could not delete subscription plan.');
    } finally {
      setPendingPlanId(null);
    }
  }

  return (
    <section className="platform-page">
      <div className="platform-panel">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="mb-1 text-xs font-bold uppercase tracking-[.14em] text-emerald-700">Billing setup</p>
            <h1 className="m-0 text-2xl font-extrabold">Subscription plans</h1>
          </div>
          <button
            type="button"
            className="platform-hero-action inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 font-bold text-white"
            onClick={openCreateForm}
          >
            <FontAwesomeIcon icon={faPlus} aria-hidden="true" />
            Add plan
          </button>
        </div>

        {error && <p className="mb-5 rounded-xl bg-red-950 px-4 py-3 text-red-200" role="alert">{error}</p>}

        {editorOpen && (
          <form className="mb-6 rounded-2xl border border-slate-200 p-5" noValidate onSubmit={savePlan}>
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="m-0 text-lg font-extrabold">{editingPlanId === null ? 'Create plan' : 'Edit plan'}</h2>
              <button
                type="button"
                className="table-action-button table-action-warning"
                onClick={closeForm}
                aria-label="Close plan editor"
              >
                <FontAwesomeIcon icon={faXmark} aria-hidden="true" />
              </button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <label className="block text-sm font-bold text-slate-600">
                Plan name
                <input
                  id="plan-name"
                  name="name"
                  className={`platform-filter mt-1 w-full${fieldErrors.name ? ' is-invalid' : ''}`}
                  value={draft.name}
                  onChange={(event) => updateDraftField('name', event.target.value)}
                  maxLength={100}
                  required
                  aria-invalid={Boolean(fieldErrors.name)}
                  aria-describedby={fieldErrors.name ? 'plan-name-error' : undefined}
                />
                {fieldErrors.name && <span className="field-error" id="plan-name-error" role="alert">{fieldErrors.name}</span>}
              </label>
              <label className="block text-sm font-bold text-slate-600">
                Price (BDT)
                <input
                  id="plan-price"
                  name="price"
                  className={`platform-filter mt-1 w-full${fieldErrors.price ? ' is-invalid' : ''}`}
                  type="number"
                  min="0"
                  max="99999999.99"
                  step="0.01"
                  value={draft.price}
                  onChange={(event) => updateDraftField('price', event.target.value)}
                  required
                  aria-invalid={Boolean(fieldErrors.price)}
                  aria-describedby={fieldErrors.price ? 'plan-price-error' : undefined}
                />
                {fieldErrors.price && <span className="field-error" id="plan-price-error" role="alert">{fieldErrors.price}</span>}
              </label>
              <label className="block text-sm font-bold text-slate-600">
                Billing interval
                <select
                  id="plan-interval"
                  name="interval"
                  className={`platform-filter mt-1 w-full${fieldErrors.interval ? ' is-invalid' : ''}`}
                  value={draft.interval}
                  onChange={(event) => updateDraftField('interval', event.target.value as PlanDraft['interval'])}
                  required
                  aria-invalid={Boolean(fieldErrors.interval)}
                  aria-describedby={fieldErrors.interval ? 'plan-interval-error' : undefined}
                >
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                </select>
                {fieldErrors.interval && <span className="field-error" id="plan-interval-error" role="alert">{fieldErrors.interval}</span>}
              </label>
              <label className="block text-sm font-bold text-slate-600">
                Trial days
                <input
                  id="plan-trial-days"
                  name="trial_days"
                  type="number"
                  min="0"
                  max="90"
                  step="1"
                  value={draft.trial_days}
                  onChange={(event) => updateDraftField('trial_days', event.target.value)}
                  required
                  className={`platform-filter mt-1 w-full${fieldErrors.trial_days ? ' is-invalid' : ''}`}
                  aria-invalid={Boolean(fieldErrors.trial_days)}
                  aria-describedby={fieldErrors.trial_days ? 'plan-trial-days-error' : undefined}
                />
                {fieldErrors.trial_days && <span className="field-error" id="plan-trial-days-error" role="alert">{fieldErrors.trial_days}</span>}
              </label>
              <label className="block text-sm font-bold text-slate-600">
                Maximum members
                <input
                  id="plan-max-members"
                  name="max_members"
                  type="number"
                  min="1"
                  max="1000000"
                  step="1"
                  value={draft.max_members}
                  onChange={(event) => updateDraftField('max_members', event.target.value)}
                  placeholder="Unlimited"
                  className={`platform-filter mt-1 w-full${fieldErrors.max_members ? ' is-invalid' : ''}`}
                  aria-invalid={Boolean(fieldErrors.max_members)}
                  aria-describedby={fieldErrors.max_members ? 'plan-max-members-error' : undefined}
                />
                {fieldErrors.max_members && <span className="field-error" id="plan-max-members-error" role="alert">{fieldErrors.max_members}</span>}
              </label>
              <label className="block text-sm font-bold text-slate-600 sm:col-span-2 lg:col-span-3">
                Features (comma-separated)
                <textarea
                  id="plan-features"
                  name="features"
                  className={`platform-filter mt-1 w-full${fieldErrors.features ? ' is-invalid' : ''}`}
                  style={{ minHeight: 88 }}
                  value={draft.features}
                  onChange={(event) => updateDraftField('features', event.target.value)}
                  placeholder="member_management, meal_orders, reports"
                  aria-invalid={Boolean(fieldErrors.features)}
                  aria-describedby={fieldErrors.features ? 'plan-features-error' : undefined}
                />
                {fieldErrors.features && <span className="field-error" id="plan-features-error" role="alert">{fieldErrors.features}</span>}
              </label>
            </div>
            <label className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-slate-600">
              <input
                type="checkbox"
                checked={draft.active}
                onChange={(event) => updateDraftField('active', event.target.checked)}
              />
              Active and available for new subscriptions
            </label>
            <div className="platform-plan-form-actions">
              <button
                type="button"
                className="box-border inline-flex h-10 min-h-0 items-center justify-center rounded-xl border border-slate-200 px-4 py-0 text-sm font-bold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800"
                onClick={closeForm}
                disabled={saving}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="platform-hero-action box-border inline-flex h-10 min-h-0 items-center justify-center rounded-xl bg-emerald-700 px-4 py-0 text-sm font-bold leading-none text-white hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 disabled:opacity-50"
                disabled={saving}
              >
                {saving ? 'Saving…' : editingPlanId === null ? 'Create plan' : 'Save changes'}
              </button>
            </div>
          </form>
        )}

        {loading ? (
          <p className="py-6 text-slate-500" role="status">Loading subscription plans…</p>
        ) : plans.length === 0 ? (
          <p className="py-6 text-slate-500">No subscription plans are available.</p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {plans.map((plan) => (
              <article
                key={plan.id}
                className="platform-plan-card rounded-2xl p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-lg"
              >
                <div className="mb-4 flex items-start justify-between gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
                    <FontAwesomeIcon icon={faLayerGroup} aria-hidden="true" />
                  </span>
                  <div className="table-action-group">
                    <button
                      type="button"
                      className="table-action-button table-action-success"
                      onClick={() => openEditForm(plan)}
                      disabled={saving || pendingPlanId !== null}
                      title={`Edit ${plan.name}`}
                      aria-label={`Edit ${plan.name}`}
                    >
                      <FontAwesomeIcon icon={faPenToSquare} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className={`table-action-button ${plan.active ? 'table-action-warning' : 'table-action-success'}`}
                      onClick={() => void changePlanStatus(plan)}
                      disabled={saving || pendingPlanId !== null}
                      title={plan.active ? `Deactivate ${plan.name}` : `Activate ${plan.name}`}
                      aria-label={plan.active ? `Deactivate ${plan.name}` : `Activate ${plan.name}`}
                    >
                      <FontAwesomeIcon icon={plan.active ? faPause : faPlay} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="table-action-button table-action-danger"
                      onClick={() => void deletePlan(plan)}
                      disabled={saving || pendingPlanId !== null}
                      title={`Delete ${plan.name}`}
                      aria-label={`Delete ${plan.name}`}
                    >
                      <FontAwesomeIcon icon={faTrashCan} aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <h2 className="m-0 text-lg font-extrabold">{plan.name}</h2>
                <p className="mt-1 text-xs text-slate-500">{plan.slug}</p>
                <p className="mb-0 mt-3 text-2xl font-extrabold">
                  {plan.currency} {Number(plan.price).toLocaleString()}
                </p>
                <p className="mt-1 text-sm text-slate-400">
                  {plan.interval} · {plan.trial_days} trial days
                </p>
                <p className="mt-1 text-sm text-slate-400">
                  {plan.max_members === null ? 'Unlimited members' : `Up to ${plan.max_members} members`}
                </p>
                <p className="mt-2 text-xs text-slate-500">
                  {(plan.features || []).length ? (plan.features || []).join(', ') : 'No features listed'}
                </p>
                <span className={`mt-4 platform-chip ${plan.active ? '' : 'is-warning'}`}>
                  {plan.active ? 'Available' : 'Inactive'}
                </span>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

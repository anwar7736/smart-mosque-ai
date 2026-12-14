'use client';

import { FormEvent, Fragment, useCallback, useEffect, useRef, useState } from 'react';
import Axios from 'axios';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBars, faCheck, faChevronDown, faComments, faMicrophone, faPaperPlane, faPaperclip, faFaceSmile, faStop, faUtensils, faXmark } from '@fortawesome/free-solid-svg-icons';
import Image from 'next/image';
import { Link } from 'react-router-dom';
import API from '../api/API';
import { useVoiceToText } from '../lib/use-voice-to-text';
import { downloadExcelFile } from '../utils/excelExport.js';
import TypingIndicator from './TypingIndicator';
import cogoToast from '../utils/cogoToast';

type OrderDraft = {
  meal_given_date: string;
  lunch: number;
  dinner: number;
  parcel: boolean;
  notes?: string | null;
};

type ReportType = 'meal_activity' | 'payment_summary' | 'bazar_costs';

type ReportDraft = {
  report_type: ReportType;
  from_date: string;
  to_date: string;
};

type MemberStatus = 'active' | 'inactive';

type ActionDraft = {
  action:
    | 'send_all_members_announcement'
    | 'send_platform_admin_notice'
    | 'send_selected_tenant_admin_notice'
    | 'set_tenant_status'
    | 'create_bazar_cost'
    | 'update_bazar_cost'
    | 'archive_bazar_cost'
    | 'restore_bazar_cost'
    | 'list_members'
    | 'set_member_status'
    | 'update_meal_menu'
    | 'update_meal_rate'
    | 'update_delivery_rate'
    | 'list_delivery_partners'
    | 'create_delivery_partner'
    | 'update_delivery_partner'
    | 'set_delivery_partner_status';
  title?: string | null;
  body?: string | null;
  date?: string | null;
  name?: string | null;
  amount?: number | null;
  status?: MemberStatus | 'suspended';
  day?: string | null;
  lunch_item?: string | null;
  dinner_item?: string | null;
  lunch_rate?: number | null;
  dinner_rate?: number | null;
  lunch_expiry_time?: string | null;
  dinner_expiry_time?: string | null;
  default_charge?: number | null;
};

type MealSettingsValues = {
  lunch_item?: string;
  dinner_item?: string;
  lunch_rate?: number;
  lunch_rate_bangla?: string;
  dinner_rate?: number;
  dinner_rate_bangla?: string;
  total_rate?: number;
  lunch_expiry_time?: string;
  dinner_expiry_time?: string;
};

type DeliveryPreviewValues = {
  default_charge?: number;
  name?: string;
  phone?: string;
  status?: MemberStatus;
};

type DeliveryPartner = {
  id: number;
  name: string;
  phone: string;
  status: MemberStatus;
};

type DeliveryManagementState = {
  intent:
    | 'list_delivery_partners'
    | 'create_delivery_partner'
    | 'update_delivery_partner'
    | 'set_delivery_partner_status';
  partners: DeliveryPartner[];
  default_charge: number;
  loading: boolean;
  error?: string;
  selectedPartnerId: number | null;
  name: string;
  phone: string;
  status: MemberStatus;
};

function isDeliveryManagementAction(action: unknown): action is DeliveryManagementState['intent'] {
  return [
    'list_delivery_partners',
    'create_delivery_partner',
    'update_delivery_partner',
    'set_delivery_partner_status',
  ].includes(typeof action === 'string' ? action : '');
}

function isDeliveryPartner(value: unknown): value is DeliveryPartner {
  if (typeof value !== 'object' || value === null) return false;
  const partner = value as Record<string, unknown>;

  return Number.isInteger(partner.id)
    && typeof partner.name === 'string'
    && typeof partner.phone === 'string'
    && (partner.status === 'active' || partner.status === 'inactive');
}

const MEAL_SETTING_FIELDS: {key: keyof MealSettingsValues; label: string}[] = [
  {key: 'lunch_item', label: 'দুপুরের খাবারের তালিকা'},
  {key: 'dinner_item', label: 'রাতের খাবারের তালিকা'},
  {key: 'lunch_rate', label: 'দুপুরের খাবারের মূল্য'},
  {key: 'dinner_rate', label: 'রাতের খাবারের মূল্য'},
  {key: 'total_rate', label: 'মোট মূল্য'},
  {key: 'lunch_expiry_time', label: 'দুপুরের খাবারের অর্ডারের শেষ সময়'},
  {key: 'dinner_expiry_time', label: 'রাতের খাবারের অর্ডারের শেষ সময়'},
];

const DELIVERY_SETTING_FIELDS: {key: keyof DeliveryPreviewValues; label: string}[] = [
  {key: 'default_charge', label: 'নির্ধারিত ডেলিভারি চার্জ'},
  {key: 'name', label: 'সহযোগীর নাম'},
  {key: 'phone', label: 'সহযোগীর ফোন'},
  {key: 'status', label: 'সহযোগীর অবস্থা'},
];

function formatMealSettingValue(key: keyof MealSettingsValues, value: string | number | undefined): string {
  if (value === undefined) return '—';
  if (key.endsWith('_rate') && typeof value === 'number') return `BDT ${value.toLocaleString()}`;

  return String(value);
}

function formatDeliverySettingValue(
  key: keyof DeliveryPreviewValues,
  value: string | number | undefined
): string {
  if (value === undefined) return '—';
  if (key === 'default_charge' && typeof value === 'number') return `BDT ${value.toLocaleString()}`;

  return String(value);
}

type ActionPreview = {
  draft_id: string;
  action: ActionDraft['action'];
  title?: string;
  body?: string;
  recipient_count?: number;
  tenant_count?: number;
  tenants?: TenantOption[];
  tenant?: Pick<TenantStatusTarget, 'id' | 'name' | 'slug'>;
  previous_status?: 'active' | 'suspended';
  next_status?: 'active' | 'suspended';
  date?: string;
  name?: string | null;
  amount?: number | null;
  previous_name?: string | null;
  previous_amount?: number | null;
  day?: string | null;
  previous?: MealSettingsValues & DeliveryPreviewValues;
  next?: MealSettingsValues & DeliveryPreviewValues;
};

type TenantOption = {
  id: number;
  name: string;
  slug: string;
  active_admin_count: number;
};

type TenantStatusTarget = {
  id: number;
  name: string;
  slug: string;
  status: 'active' | 'suspended';
};

type MemberReport = {
  report_type: ReportType;
  period: {from_date: string; to_date: string};
  totals: Record<string, number>;
  rows: Array<Record<string, string | number>>;
  rows_truncated?: boolean;
};

type PaymentOption = {
  id: number;
  token_no?: string;
  year: number;
  month: string;
  amount: number;
  status: string;
  payment_date: string;
};

type MemberListEntry = {
  id: number;
  name: string;
  username: string;
  token_no: string | number;
  email: string;
  phone: string;
  status: MemberStatus;
};

type MemberStatusPreview = {
  draft_id: string;
  member_id: number;
  name: string;
  username: string;
  token_no: string | number;
  previous_status: MemberStatus;
  status: MemberStatus;
};

type MemberListState = {
  rows: MemberListEntry[];
  currentPage: number;
  lastPage: number;
  total: number;
  loading: boolean;
  error?: string;
  requestedStatus?: MemberStatus;
  statusPreview?: MemberStatusPreview;
  statusError?: string;
  statusConfirmed?: string;
};

type ChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  orderDraft?: OrderDraft;
  orderConfirmed?: boolean;
  orderError?: string;
  reportDraft?: ReportDraft;
  reportResult?: MemberReport;
  reportError?: string;
  actionDraft?: ActionDraft;
  actionPreview?: ActionPreview;
  actionError?: string;
  actionConfirmed?: string;
  actionLink?: {to: string; label: string};
  memberList?: MemberListState;
  deliveryManagement?: DeliveryManagementState;
};

type AssistantReply = {
  type: 'faq' | 'clarification' | 'meal_order_draft' | 'report_draft' | 'action_draft';
  message: string;
  order_draft: OrderDraft | null;
  report_draft?: ReportDraft | null;
  action_draft?: ActionDraft | null;
};

type AssistantPanel = 'member' | 'tenant-admin' | 'platform-admin';

function getErrorMessage(error: unknown, fallback: string): string {
  if (Axios.isAxiosError(error)) {
    const body = error.response?.data as {message?: unknown} | undefined;
    if (typeof body?.message === 'string') return body.message;
  }
  if (error instanceof Error) return error.message;

  return fallback;
}

function createMessage(role: ChatMessage['role'], content: string, extra: Partial<ChatMessage> = {}): ChatMessage {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    role,
    content,
    ...extra,
  };
}

function getActionLabel(action: ActionDraft['action']): string {
  switch (action) {
    case 'create_bazar_cost':
      return 'বাজারের খরচ নথিভুক্ত করুন';
    case 'update_bazar_cost':
      return 'বাজারের খরচ হালনাগাদ করুন';
    case 'archive_bazar_cost':
      return 'বাজারের খরচ আর্কাইভ করুন';
    case 'restore_bazar_cost':
      return 'বাজারের খরচ পুনরুদ্ধার করুন';
    case 'send_all_members_announcement':
      return 'সদস্যদের ঘোষণা পাঠান';
    case 'send_platform_admin_notice':
      return 'প্ল্যাটফর্ম অ্যাডমিনদের নোটিশ পাঠান';
    case 'send_selected_tenant_admin_notice':
      return 'প্ল্যাটফর্মের নোটিশ পাঠান';
    case 'set_tenant_status':
      return 'ওয়ার্কস্পেসের অবস্থা পরিবর্তন করুন';
    case 'list_members':
      return 'সদস্যদের তালিকা দেখুন';
    case 'set_member_status':
      return 'সদস্যের অবস্থা পরিবর্তন করুন';
    case 'update_meal_menu':
      return 'খাবারের তালিকা হালনাগাদ করুন';
    case 'update_meal_rate':
      return 'খাবারের মূল্য হালনাগাদ করুন';
    case 'update_delivery_rate':
      return 'ডেলিভারি চার্জ হালনাগাদ করুন';
    case 'list_delivery_partners':
      return 'ডেলিভারি সহযোগীদের তালিকা দেখুন';
    case 'create_delivery_partner':
      return 'ডেলিভারি সহযোগী যোগ করুন';
    case 'update_delivery_partner':
      return 'ডেলিভারি সহযোগী সম্পাদনা করুন';
    case 'set_delivery_partner_status':
      return 'ডেলিভারি সহযোগীর অবস্থা পরিবর্তন করুন';
  }
}

export default function AssistantWidget({panel = 'member'}: {panel?: AssistantPanel} = {}) {
  const isMember = panel === 'member';
  const isTenantAdmin = panel === 'tenant-admin';
  const isPlatformAdmin = panel === 'platform-admin';
  const canReport = !isPlatformAdmin;
  const [open, setOpen] = useState(false);
  const [aiAssistantEnabled, setAiAssistantEnabled] = useState(true);
  const [supportImageUrl, setSupportImageUrl] = useState('/support.jpg');
  const [showScrollToLatest, setShowScrollToLatest] = useState(false);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([
    createMessage(
      'assistant',
      isMember
        ? 'মসজিদ সম্পর্কে প্রশ্ন করুন, খাবারের অর্ডারের কথা জানান, অথবা প্রতিবেদন চান। আপনার নিশ্চিত করার পরই অর্ডার বা প্রতিবেদন জমা দেওয়া হবে।'
        : isTenantAdmin
          ? 'মসজিদ সম্পর্কে প্রশ্ন করুন, সদস্য, খাবারের তালিকা, ডেলিভারি চার্জ ও সহযোগী পরিচালনা করুন, প্রতিবেদন চান অথবা নোটিশের খসড়া তৈরি করুন।'
          : 'প্ল্যাটফর্মের নোটিশ বা ওয়ার্কস্পেসের অবস্থা পরিবর্তনের অনুরোধ করুন। লক্ষ্য ওয়ার্কস্পেস নির্বাচন করে নির্দিষ্ট পরিবর্তনটি নিশ্চিত করুন।'
    ),
  ]);
  const [input, setInput] = useState('');
  const appendVoiceTranscript = useCallback((transcript: string) => {
    setInput((current) => `${current}${current.trim() ? ' ' : ''}${transcript}`.slice(0, 2000));
  }, []);
  const {
    listening: voiceInputActive,
    error: voiceInputError,
    interimText: voiceInterimText,
    toggle: toggleVoiceInput,
    stop: stopVoiceInput,
  } = useVoiceToText(
    appendVoiceTranscript,
    'এই ব্রাউজারে ভয়েস ইনপুট সমর্থিত নয়। অনুরোধটি লিখে পাঠাতে পারেন।'
  );
  const [busy, setBusy] = useState(false);
  const [deliveryCharge, setDeliveryCharge] = useState<number | null>(null);
  const [deliveryChargeError, setDeliveryChargeError] = useState('');
  const [submittingOrderId, setSubmittingOrderId] = useState<string | null>(null);
  const [submittingReportId, setSubmittingReportId] = useState<string | null>(null);
  const [paymentHelperOpen, setPaymentHelperOpen] = useState(false);
  const [paymentOptions, setPaymentOptions] = useState<PaymentOption[]>([]);
  const [selectedPaymentId, setSelectedPaymentId] = useState('');
  const [paymentIssueType, setPaymentIssueType] = useState('debit_not_reflected');
  const [loadingPaymentOptions, setLoadingPaymentOptions] = useState(false);
  const [paymentDiagnosisError, setPaymentDiagnosisError] = useState('');
  const [diagnosingPayment, setDiagnosingPayment] = useState(false);
  const [preparingActionId, setPreparingActionId] = useState<string | null>(null);
  const [confirmingActionId, setConfirmingActionId] = useState<string | null>(null);
  const [tenantSearch, setTenantSearch] = useState('');
  const [tenantOptions, setTenantOptions] = useState<TenantOption[]>([]);
  const [selectedTenants, setSelectedTenants] = useState<TenantOption[]>([]);
  const [tenantSearchPage, setTenantSearchPage] = useState(1);
  const [tenantSearchLastPage, setTenantSearchLastPage] = useState(1);
  const [tenantSearchTotal, setTenantSearchTotal] = useState(0);
  const [searchingTenants, setSearchingTenants] = useState(false);
  const [tenantSearchError, setTenantSearchError] = useState('');
  const [tenantStatusSearch, setTenantStatusSearch] = useState('');
  const [tenantStatusOptions, setTenantStatusOptions] = useState<TenantStatusTarget[]>([]);
  const [selectedTenantStatusTarget, setSelectedTenantStatusTarget] = useState<TenantStatusTarget | null>(null);

  function updateScrollToLatestVisibility() {
    const container = messagesContainerRef.current;
    if (!container) return;
    setShowScrollToLatest(container.scrollHeight - container.scrollTop - container.clientHeight > 80);
  }

  function scrollToLatestMessage() {
    messagesContainerRef.current?.scrollTo({top: messagesContainerRef.current.scrollHeight, behavior: 'smooth'});
  }

  useEffect(() => {
    updateScrollToLatestVisibility();
  }, [messages, busy]);

  useEffect(() => {
    let active = true;
    fetch('/api/mosque/public/settings', {cache: 'no-store'})
      .then(async (response) => {
        const result: unknown = await response.json().catch(() => null);
        if (!response.ok || !result || typeof result !== 'object') {
          throw new Error('সাপোর্ট উইজেটের সেটিংস পাওয়া যায়নি।');
        }
        const settings = result as {aiAssistantEnabled?: unknown; supportImageUrl?: unknown};
        const enabled = settings.aiAssistantEnabled;
        const imageUrl = settings.supportImageUrl;
        if (typeof enabled !== 'boolean' || typeof imageUrl !== 'string') {
          throw new Error('সাপোর্ট উইজেটের সেটিংস সঠিক নয়।');
        }
        return {aiAssistantEnabled: enabled, supportImageUrl: imageUrl};
      })
      .then((settings) => {
        if (!active) return;
        setAiAssistantEnabled(settings.aiAssistantEnabled);
        setSupportImageUrl(settings.supportImageUrl || '/support.jpg');
        if (!settings.aiAssistantEnabled) setOpen(false);
      })
      .catch((cause: unknown) => {
        console.error('Assistant widget settings could not be loaded:', cause);
      });
    return () => { active = false; };
  }, []);

  const [tenantStatusPage, setTenantStatusPage] = useState(1);
  const [tenantStatusLastPage, setTenantStatusLastPage] = useState(1);
  const [tenantStatusTotal, setTenantStatusTotal] = useState(0);
  const [searchingTenantStatus, setSearchingTenantStatus] = useState(false);
  const [tenantStatusSearchError, setTenantStatusSearchError] = useState('');

  async function searchNoticeTenants(page = 1, append = false) {
    if (!isPlatformAdmin || searchingTenants) return;

    setSearchingTenants(true);
    setTenantSearchError('');
    try {
      const params = new URLSearchParams();
      if (tenantSearch.trim()) params.set('q', tenantSearch.trim());
      params.set('page', String(page));
      const {data} = await Axios.get(`${API.PlatformAssistantNoticeTenants}?${params.toString()}`);
      if (!data || !Array.isArray(data.data) || typeof data.last_page !== 'number' || typeof data.total !== 'number') {
        throw new Error('ওয়ার্কস্পেসের তালিকার তথ্য সঠিক নয়।');
      }
      setTenantOptions((current) => append ? [...current, ...data.data] : data.data);
      setTenantSearchPage(data.current_page);
      setTenantSearchLastPage(data.last_page);
      setTenantSearchTotal(data.total);
    } catch (error: unknown) {
      setTenantSearchError(getErrorMessage(error, 'সক্রিয় ওয়ার্কস্পেস খোঁজা যায়নি।'));
    } finally {
      setSearchingTenants(false);
    }
  }

  async function searchTenantStatusTargets(page = 1, append = false) {
    if (!isPlatformAdmin || searchingTenantStatus) return;

    setSearchingTenantStatus(true);
    setTenantStatusSearchError('');
    try {
      const params = new URLSearchParams();
      if (tenantStatusSearch.trim()) params.set('q', tenantStatusSearch.trim());
      params.set('page', String(page));
      const {data} = await Axios.get(`${API.PlatformAssistantStatusTenants}?${params.toString()}`);
      if (!data || !Array.isArray(data.data) || typeof data.last_page !== 'number' || typeof data.total !== 'number'
        || !data.data.every((tenant: TenantStatusTarget) => (
          Number.isInteger(tenant.id)
          && typeof tenant.name === 'string'
          && typeof tenant.slug === 'string'
          && ['active', 'suspended'].includes(tenant.status)
        ))) {
        throw new Error('ওয়ার্কস্পেসের অবস্থার তালিকার তথ্য সঠিক নয়।');
      }
      setTenantStatusOptions((current) => append ? [...current, ...data.data] : data.data);
      setTenantStatusPage(data.current_page);
      setTenantStatusLastPage(data.last_page);
      setTenantStatusTotal(data.total);
    } catch (error: unknown) {
      setTenantStatusSearchError(getErrorMessage(error, 'ওয়ার্কস্পেস খোঁজা যায়নি।'));
    } finally {
      setSearchingTenantStatus(false);
    }
  }

  async function loadDeliveryManagement(messageId: string) {
    setMessages((current) => current.map((item) => item.id === messageId && item.deliveryManagement
      ? {...item, deliveryManagement: {...item.deliveryManagement, loading: true, error: undefined}}
      : item));

    try {
      const {data} = await Axios.get(API.GetDeliveryManagement);
      if (!data || !Array.isArray(data.partners)
        || !data.partners.every(isDeliveryPartner)
        || !Number.isInteger(data.default_charge)) {
        throw new Error('ডেলিভারি সহযোগীদের তালিকার তথ্য সঠিক নয়।');
      }

      setMessages((current) => current.map((item) => item.id === messageId && item.deliveryManagement
        ? {
          ...item,
          deliveryManagement: {
            ...item.deliveryManagement,
            partners: data.partners,
            default_charge: Number(data.default_charge),
            loading: false,
          },
        }
        : item));
    } catch (error: unknown) {
      setMessages((current) => current.map((item) => item.id === messageId && item.deliveryManagement
        ? {
          ...item,
          deliveryManagement: {
            ...item.deliveryManagement,
            loading: false,
            error: getErrorMessage(error, 'ডেলিভারি সহযোগীদের তথ্য লোড করা যায়নি।'),
          },
        }
        : item));
    }
  }

  function updateDeliveryPartnerForm(messageId: string, updates: Partial<DeliveryManagementState>) {
    setMessages((current) => current.map((item) => item.id === messageId && item.deliveryManagement
      ? {...item, deliveryManagement: {...item.deliveryManagement, ...updates}, actionError: undefined}
      : item));
  }

  function selectDeliveryPartner(messageId: string, partnerId: string) {
    const message = messages.find((item) => item.id === messageId);
    const partner = message?.deliveryManagement?.partners.find((entry) => entry.id === Number(partnerId));
    updateDeliveryPartnerForm(messageId, {
      selectedPartnerId: partner?.id ?? null,
      ...(message?.actionDraft?.action === 'update_delivery_partner' && partner
        ? {name: partner.name, phone: partner.phone, status: partner.status}
        : {}),
    });
  }

  async function prepareDeliveryPartnerAction(message: ChatMessage) {
    const action = message.actionDraft?.action;
    const form = message.deliveryManagement;
    if (!action || !form || preparingActionId !== null) return;

    let payload: Record<string, string | number> = {action};
    if (action === 'create_delivery_partner') {
      if (!form.name.trim() || !form.phone.trim()) {
        setMessages((current) => current.map((item) => item.id === message.id
          ? {...item, actionError: 'এই ফর্মে সহযোগীর নাম ও ফোন নম্বর লিখুন।'}
          : item));
        return;
      }
      payload = {...payload, name: form.name.trim(), phone: form.phone.trim()};
    } else {
      if (form.selectedPartnerId === null) {
        setMessages((current) => current.map((item) => item.id === message.id
          ? {...item, actionError: 'আগে একজন ডেলিভারি সহযোগী নির্বাচন করুন।'}
          : item));
        return;
      }
      payload = {...payload, partner_id: form.selectedPartnerId};
      if (action === 'set_delivery_partner_status') {
        if (!message.actionDraft?.status) {
          setMessages((current) => current.map((item) => item.id === message.id
            ? {...item, actionError: 'অনুরোধ করা সহযোগীর অবস্থা পাওয়া যায়নি। সহকারীকে আবার কাজটি প্রস্তুত করতে বলুন।'}
            : item));
          return;
        }
        payload.status = message.actionDraft.status;
      } else {
        if (!form.name.trim() || !form.phone.trim()) {
          setMessages((current) => current.map((item) => item.id === message.id
            ? {...item, actionError: 'এই ফর্মে সহযোগীর নাম ও ফোন নম্বর লিখুন।'}
            : item));
          return;
        }
        payload = {
          ...payload,
          name: form.name.trim(),
          phone: form.phone.trim(),
          status: form.status,
        };
      }
    }

    setPreparingActionId(message.id);
    setMessages((current) => current.map((item) => item.id === message.id
      ? {...item, actionError: undefined}
      : item));
    try {
      const {data} = await Axios.post<ActionPreview>(API.TenantAssistantDeliveryDraft, payload);
      if (!data || typeof data.draft_id !== 'string' || data.action !== action
        || !data.next
        || (action !== 'create_delivery_partner' && !data.previous)) {
        throw new Error('ডেলিভারি সহযোগীর পূর্বরূপের তথ্য সঠিক নয়।');
      }
      setMessages((current) => current.map((item) => item.id === message.id
        ? {...item, actionPreview: data, actionError: undefined}
        : item));
    } catch (error: unknown) {
      setMessages((current) => current.map((item) => item.id === message.id
        ? {...item, actionError: getErrorMessage(error, 'ডেলিভারি সহযোগীর পূর্বরূপ তৈরি করা যায়নি।')}
        : item));
    } finally {
      setPreparingActionId(null);
    }
  }

  async function loadMembers(messageId: string, page: number, append = false) {
    if (!isTenantAdmin) return;

    setMessages((current) => current.map((item) => item.id === messageId
      ? {
        ...item,
        memberList: {
          ...item.memberList,
          rows: item.memberList?.rows ?? [],
          currentPage: item.memberList?.currentPage ?? 0,
          lastPage: item.memberList?.lastPage ?? 1,
          total: item.memberList?.total ?? 0,
          loading: true,
        },
      }
      : item));

    try {
      const {data} = await Axios.get(API.TenantAssistantMembers, {params: {page}});
      if (!data || !Array.isArray(data.data) || typeof data.current_page !== 'number'
        || typeof data.last_page !== 'number' || typeof data.total !== 'number') {
        throw new Error('সদস্যদের তালিকার তথ্য সঠিক নয়।');
      }
      setMessages((current) => current.map((item) => item.id === messageId
        ? {
          ...item,
          memberList: {
            ...item.memberList,
            rows: append ? [...(item.memberList?.rows ?? []), ...data.data] : data.data,
            currentPage: data.current_page,
            lastPage: data.last_page,
            total: data.total,
            loading: false,
          },
        }
        : item));
    } catch (error: unknown) {
      setMessages((current) => current.map((item) => item.id === messageId
        ? {
          ...item,
          memberList: {
            ...item.memberList,
            rows: item.memberList?.rows ?? [],
            currentPage: item.memberList?.currentPage ?? 0,
            lastPage: item.memberList?.lastPage ?? 1,
            total: item.memberList?.total ?? 0,
            loading: false,
            error: getErrorMessage(error, 'সদস্যদের তথ্য লোড করা যায়নি।'),
          },
        }
        : item));
    }
  }

  async function prepareMemberStatus(messageId: string, member: MemberListEntry, status: MemberStatus) {
    if (preparingActionId !== null || member.status === status) return;

    setPreparingActionId(messageId);
    setMessages((current) => current.map((item) => item.id === messageId && item.memberList
      ? {
        ...item,
        memberList: {
          ...item.memberList,
          statusError: undefined,
          statusConfirmed: undefined,
        },
      }
      : item));

    try {
      const {data} = await Axios.post<MemberStatusPreview>(API.TenantAssistantMemberStatusDraft, {
        member_id: member.id,
        status,
      });
      if (!data || typeof data.draft_id !== 'string' || data.member_id !== member.id
        || data.previous_status !== member.status || data.status !== status
        || typeof data.name !== 'string' || typeof data.username !== 'string') {
        throw new Error('সদস্যের অবস্থার পূর্বরূপের তথ্য সঠিক নয়।');
      }
      setMessages((current) => current.map((item) => item.id === messageId && item.memberList
        ? {...item, memberList: {...item.memberList, statusPreview: data, statusError: undefined}}
        : item));
    } catch (error: unknown) {
      setMessages((current) => current.map((item) => item.id === messageId && item.memberList
        ? {...item, memberList: {...item.memberList, statusError: getErrorMessage(error, 'সদস্যের অবস্থার পূর্বরূপ তৈরি করা যায়নি。')}}
        : item));
    } finally {
      setPreparingActionId(null);
    }
  }

  async function confirmMemberStatus(messageId: string) {
    const message = messages.find((item) => item.id === messageId);
    const preview = message?.memberList?.statusPreview;
    if (!preview || confirmingActionId !== null) return;

    setConfirmingActionId(messageId);
    setMessages((current) => current.map((item) => item.id === messageId && item.memberList
      ? {...item, memberList: {...item.memberList, statusError: undefined}}
      : item));

    try {
      const {data} = await Axios.post(
        `${API.TenantAssistantMemberStatusDraft}/${preview.draft_id}/confirm`
      );
      if (data?.status !== preview.status || typeof data.message !== 'string') {
        throw new Error('সদস্যের অবস্থা নিশ্চিতকরণের তথ্য সঠিক নয়।');
      }
      setMessages((current) => current.map((item) => item.id === messageId && item.memberList
        ? {
          ...item,
          memberList: {
            ...item.memberList,
            rows: item.memberList.rows.map((row) => row.id === preview.member_id
              ? {...row, status: preview.status}
              : row),
            statusPreview: undefined,
            statusConfirmed: data.message,
            statusError: undefined,
          },
        }
        : item));
    } catch (error: unknown) {
      setMessages((current) => current.map((item) => item.id === messageId && item.memberList
        ? {...item, memberList: {...item.memberList, statusError: getErrorMessage(error, 'সদস্যের অবস্থা হালনাগাদ করা যায়নি।')}}
        : item));
    } finally {
      setConfirmingActionId(null);
    }
  }

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const content = input.trim();
    if (!content || busy) return;

    const userMessage = createMessage('user', content);
    const history = messages
      .filter((_, index) => index > 0)
      .slice(-7)
      .map(({role, content: messageContent}) => ({
      role,
      content: messageContent,
      }));
    setMessages((current) => [...current, userMessage]);
    setInput('');
    setBusy(true);

    try {
      const assistantEndpoint = isMember
        ? API.AssistantMessage
        : isTenantAdmin
          ? API.TenantAssistantMessage
          : API.PlatformAssistantMessage;
      const {data} = await Axios.post<AssistantReply>(
        assistantEndpoint,
        {
          messages: [...history, {role: 'user', content}],
        }
      );

      if (isMember && data.type === 'meal_order_draft' && data.order_draft?.parcel) {
        try {
          const deliveryResponse = await Axios.get(API.GetDeliveryConfig);
          const charge = Number(deliveryResponse.data?.default_charge);
          if (!Number.isInteger(charge) || charge < 0) {
            throw new Error('ডেলিভারি চার্জের সেটিংস সঠিক নয়।');
          }
          setDeliveryCharge(charge);
          setDeliveryChargeError('');
        } catch (error: unknown) {
          setDeliveryCharge(null);
          setDeliveryChargeError(getErrorMessage(error, 'ডেলিভারি চার্জ লোড করা যায়নি।'));
        }
      }

      const isMemberListRequest = isTenantAdmin
        && data.type === 'action_draft'
        && data.action_draft?.action === 'list_members';
      const memberStatusIntent = isTenantAdmin
        && data.type === 'action_draft'
        && data.action_draft?.action === 'set_member_status'
        ? data.action_draft.status
        : undefined;
      const isMemberStatusRequest = memberStatusIntent === 'active' || memberStatusIntent === 'inactive';
      const deliveryIntent = isTenantAdmin && data.type === 'action_draft'
        ? data.action_draft?.action
        : undefined;
      const hasDeliveryManagementRequest = isDeliveryManagementAction(deliveryIntent);
      const isDeliveryListRequest = hasDeliveryManagementRequest
        && deliveryIntent === 'list_delivery_partners';
      const isDeliveryPartnerAction = hasDeliveryManagementRequest && !isDeliveryListRequest;
      const assistantMessage = createMessage('assistant', data.message, {
          orderDraft: data.type === 'meal_order_draft' ? data.order_draft ?? undefined : undefined,
          reportDraft: data.type === 'report_draft' ? data.report_draft ?? undefined : undefined,
          actionDraft: data.type === 'action_draft'
            && !isMemberListRequest
            && !isMemberStatusRequest
            && !isDeliveryListRequest
            ? data.action_draft ?? undefined
            : undefined,
          memberList: isMemberListRequest || isMemberStatusRequest
            ? {
              rows: [],
              currentPage: 0,
              lastPage: 1,
              total: 0,
              loading: true,
              requestedStatus: isMemberStatusRequest ? memberStatusIntent : undefined,
            }
            : undefined,
          deliveryManagement: hasDeliveryManagementRequest
            ? {
              intent: deliveryIntent,
              partners: [],
              default_charge: 0,
              loading: true,
              selectedPartnerId: null,
              name: '',
              phone: '',
              status: data.action_draft?.status === 'inactive' ? 'inactive' : 'active',
            }
            : undefined,
        });
      setMessages((current) => [...current, assistantMessage]);
      if (isMemberListRequest || isMemberStatusRequest) await loadMembers(assistantMessage.id, 1);
      if (hasDeliveryManagementRequest) await loadDeliveryManagement(assistantMessage.id);
    } catch (error: unknown) {
      const message = getErrorMessage(error, 'অনুরোধটি সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।');
      setMessages((current) => [
        ...current,
        createMessage('assistant', message),
      ]);
      cogoToast.error(message);
    } finally {
      setBusy(false);
    }
  }

  async function confirmOrder(message: ChatMessage) {
    if (!message.orderDraft || submittingOrderId) return;
    if (message.orderDraft.parcel && deliveryCharge === null) return;

    setSubmittingOrderId(message.id);
    setMessages((current) => current.map((item) => (
      item.id === message.id ? {...item, orderError: undefined} : item
    )));

    try {
      const tokenNo = window.localStorage.getItem('token_no');
      if (!tokenNo) throw new Error('আপনার সদস্য সেশন পাওয়া যায়নি। অর্ডার দিতে আবার সাইন ইন করুন।');

      const formData = new FormData();
      formData.append('token_no', tokenNo);
      formData.append('meal_given_date', message.orderDraft.meal_given_date);
      formData.append('lunch', String(message.orderDraft.lunch));
      formData.append('dinner', String(message.orderDraft.dinner));
      formData.append('parcel', message.orderDraft.parcel ? '1' : '0');
      formData.append('notes', message.orderDraft.notes || '');

      const response = await Axios.post(API.OrderDailyMeal, formData);
      if (response.data !== 1) throw new Error('অর্ডারটি নিশ্চিত হয়নি। আবার চেষ্টা করুন।');

      setMessages((current) => current.map((item) => (
        item.id === message.id ? {...item, orderConfirmed: true, orderError: undefined} : item
      )));
    } catch (error: unknown) {
      setMessages((current) => current.map((item) => (
        item.id === message.id
          ? {...item, orderError: getErrorMessage(error, 'অর্ডারটি দেওয়া যায়নি। পর্যালোচনা করে আবার চেষ্টা করুন।')}
          : item
      )));
    } finally {
      setSubmittingOrderId(null);
    }
  }

  async function generateReport(message: ChatMessage) {
    if (!canReport || !message.reportDraft || submittingReportId) return;

    setSubmittingReportId(message.id);
    setMessages((current) => current.map((item) => (
      item.id === message.id ? {...item, reportError: undefined} : item
    )));

    try {
      const {data} = await Axios.post<MemberReport>(
        isMember ? API.AssistantReport : API.TenantAssistantReport,
        message.reportDraft
      );
      setMessages((current) => current.map((item) => (
        item.id === message.id ? {...item, reportResult: data, reportError: undefined} : item
      )));
    } catch (error: unknown) {
      setMessages((current) => current.map((item) => (
        item.id === message.id
          ? {...item, reportError: getErrorMessage(error, 'প্রতিবেদন তৈরি করা যায়নি। আবার চেষ্টা করুন।')}
          : item
      )));
    } finally {
      setSubmittingReportId(null);
    }
  }

  async function prepareAction(message: ChatMessage) {
    if (!message.actionDraft || preparingActionId) return;
    const isBazarCostAction = isTenantAdmin && message.actionDraft.action.endsWith('_bazar_cost');
    const isDeliveryRateAction = isTenantAdmin && message.actionDraft.action === 'update_delivery_rate';
    const isDeliveryPartnerAction = isTenantAdmin && [
      'create_delivery_partner',
      'update_delivery_partner',
      'set_delivery_partner_status',
    ].includes(message.actionDraft.action);
    if (isDeliveryPartnerAction) {
      await prepareDeliveryPartnerAction(message);
      return;
    }
    const isMealSettingsAction = isTenantAdmin
      && ['update_meal_menu', 'update_meal_rate'].includes(message.actionDraft.action);
    const isTenantAdminPlatformNotice = isTenantAdmin
      && message.actionDraft.action === 'send_platform_admin_notice';
    const isTenantStatusAction = isPlatformAdmin
      && message.actionDraft.action === 'set_tenant_status';
    if (isPlatformAdmin && (isTenantStatusAction
      ? selectedTenantStatusTarget === null
      : selectedTenants.length === 0)) {
      setMessages((current) => current.map((item) => (
        item.id === message.id
          ? {
            ...item,
            actionError: isTenantStatusAction
              ? 'একটি ওয়ার্কস্পেস নির্বাচন করুন first.'
              : 'আগে অন্তত একটি সক্রিয় ওয়ার্কস্পেস নির্বাচন করুন।',
          }
          : item
      )));
      return;
    }

    setPreparingActionId(message.id);
    setMessages((current) => current.map((item) => (
      item.id === message.id ? {...item, actionError: undefined} : item
    )));

    try {
      const draftEndpoint = isBazarCostAction
        ? API.TenantAssistantBazarCostDraft
        : isMealSettingsAction
          ? API.TenantAssistantMealSettingsDraft
        : isDeliveryRateAction
          ? API.TenantAssistantDeliveryDraft
        : isTenantAdminPlatformNotice
          ? API.TenantAssistantPlatformNoticeDraft
        : isTenantAdmin
          ? API.TenantAssistantAnnouncementDraft
          : isTenantStatusAction
            ? API.PlatformAssistantTenantStatusDraft
            : API.PlatformAssistantNoticeDraft;
      const {data} = await Axios.post<ActionPreview>(draftEndpoint, {
        ...message.actionDraft,
        ...(isTenantStatusAction
          ? {tenant_id: selectedTenantStatusTarget?.id}
          : isPlatformAdmin ? {tenant_ids: selectedTenants.map((tenant) => tenant.id)} : {}),
      });
      if (!data || typeof data.draft_id !== 'string'
        || (isBazarCostAction
          ? data.action !== message.actionDraft.action
            || data.date !== message.actionDraft.date
            || (['create_bazar_cost', 'update_bazar_cost'].includes(message.actionDraft.action)
              && (data.name !== message.actionDraft.name
                || Number(data.amount) !== Number(message.actionDraft.amount)))
          : isMealSettingsAction
            ? data.action !== message.actionDraft.action
              || !data.previous
              || !data.next
              || (message.actionDraft.action === 'update_meal_menu' && data.day !== message.actionDraft.day)
          : isDeliveryRateAction
            ? data.action !== message.actionDraft.action
              || !Number.isInteger(data.previous?.default_charge)
              || !Number.isInteger(data.next?.default_charge)
          : isTenantStatusAction
            ? data.action !== message.actionDraft.action
              || data.tenant?.id !== selectedTenantStatusTarget?.id
              || data.previous_status !== selectedTenantStatusTarget?.status
              || data.next_status !== message.actionDraft.status
          : !Number.isInteger(data.recipient_count))) {
        throw new Error('কাজের পূর্বরূপের তথ্য সঠিক নয়।');
      }

      setMessages((current) => current.map((item) => (
        item.id === message.id ? {...item, actionPreview: data, actionError: undefined} : item
      )));
    } catch (error: unknown) {
      setMessages((current) => current.map((item) => (
        item.id === message.id
          ? {...item, actionError: getErrorMessage(error, 'কাজের পূর্বরূপ তৈরি করা যায়নি।')}
          : item
      )));
    } finally {
      setPreparingActionId(null);
    }
  }

  async function confirmAction(message: ChatMessage) {
    if (!message.actionPreview || confirmingActionId) return;

    setConfirmingActionId(message.id);
    setMessages((current) => current.map((item) => (
      item.id === message.id ? {...item, actionError: undefined} : item
    )));

    try {
      const isBazarCostAction = isTenantAdmin && message.actionPreview.action.endsWith('_bazar_cost');
      const isDeliveryAction = isTenantAdmin && [
        'update_delivery_rate',
        'create_delivery_partner',
        'update_delivery_partner',
        'set_delivery_partner_status',
      ].includes(message.actionPreview.action);
      const isMealSettingsAction = isTenantAdmin
        && ['update_meal_menu', 'update_meal_rate'].includes(message.actionPreview.action);
      const isTenantAdminPlatformNotice = isTenantAdmin
        && message.actionPreview.action === 'send_platform_admin_notice';
      const isTenantStatusAction = isPlatformAdmin
        && message.actionPreview.action === 'set_tenant_status';
      const draftEndpoint = isBazarCostAction
        ? API.TenantAssistantBazarCostDraft
        : isMealSettingsAction
          ? API.TenantAssistantMealSettingsDraft
        : isDeliveryAction
          ? API.TenantAssistantDeliveryDraft
        : isTenantAdminPlatformNotice
          ? API.TenantAssistantPlatformNoticeDraft
        : isTenantAdmin
          ? API.TenantAssistantAnnouncementDraft
          : isTenantStatusAction
            ? API.PlatformAssistantTenantStatusDraft
            : API.PlatformAssistantNoticeDraft;
      const endpoint = `${draftEndpoint}/${message.actionPreview.draft_id}/confirm`;
      const {data} = await Axios.post(endpoint);
      setMessages((current) => current.map((item) => (
        item.id === message.id
          ? {...item, actionConfirmed: data.message, actionError: undefined}
          : item
      )));
      setSelectedTenants([]);
      setSelectedTenantStatusTarget(null);
    } catch (error: unknown) {
      setMessages((current) => current.map((item) => (
        item.id === message.id
          ? {...item, actionError: getErrorMessage(error, 'নোটিশ পাঠানো যায়নি।')}
          : item
      )));
    } finally {
      setConfirmingActionId(null);
    }
  }

  function toggleSelectedTenant(tenant: TenantOption) {
    setSelectedTenants((current) => current.some((selected) => selected.id === tenant.id)
      ? current.filter((selected) => selected.id !== tenant.id)
      : [...current, tenant]);
  }

  async function togglePaymentHelper() {
    const opening = !paymentHelperOpen;
    setPaymentHelperOpen(opening);
    setPaymentDiagnosisError('');
    if (!opening || paymentOptions.length > 0) return;

    setLoadingPaymentOptions(true);
    try {
      const {data} = await Axios.get<PaymentOption[]>(
        isMember ? API.AssistantPayments : API.TenantAssistantPayments
      );
      if (!Array.isArray(data)) throw new Error('পেমেন্টের তালিকার তথ্য সঠিক নয়।');
      setPaymentOptions(data);
      setSelectedPaymentId(data[0] ? String(data[0].id) : '');
    } catch (error: unknown) {
      setPaymentDiagnosisError(getErrorMessage(error, 'সাম্প্রতিক পেমেন্ট লোড করা যায়নি।'));
    } finally {
      setLoadingPaymentOptions(false);
    }
  }

  async function diagnosePayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedPaymentId || diagnosingPayment) return;

    setDiagnosingPayment(true);
    setPaymentDiagnosisError('');
    try {
      const {data} = await Axios.post(
        isMember ? API.AssistantPaymentDiagnose : API.TenantAssistantPaymentDiagnose,
        {
          payment_id: Number(selectedPaymentId),
          issue_type: paymentIssueType,
        }
      );
      const payment = data.payment as PaymentOption;
      const memberReference = payment.token_no ? ` · সদস্য ${payment.token_no}` : '';
      setMessages((current) => [
        ...current,
        createMessage(
          'assistant',
          `${data.guidance}\n\nপেমেন্ট${memberReference}: ${payment.month} ${payment.year} · ${payment.payment_date} · BDT ${Number(payment.amount).toLocaleString()} · ${payment.status}`,
          {actionLink: {
            to: data.support_path,
            label: isMember ? 'মসজিদ অ্যাডমিনকে বার্তা পাঠান' : 'পেমেন্টের নথি পর্যালোচনা',
          }}
        ),
      ]);
      setPaymentHelperOpen(false);
      cogoToast.success('পেমেন্টের সমস্যা নির্ণয় সম্পন্ন হয়েছে।');
    } catch (error: unknown) {
      const message = getErrorMessage(error, 'এই পেমেন্টের সমস্যা নির্ণয় করা যায়নি।');
      setPaymentDiagnosisError(message);
      cogoToast.error(message);
    } finally {
      setDiagnosingPayment(false);
    }
  }

  if (!aiAssistantEnabled) return null;

  return (
    <div className={`assistant-widget${open ? ' assistant-widget--open' : ''}`}>
      {open && (
        <section
          aria-label="মসজিদ সহকারী"
          className="assistant-widget-panel"
        >
          <header className="assistant-widget-header">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="assistant-widget-header-icon"
              aria-label="সহকারী বন্ধ করুন"
            >
              <span aria-hidden="true">‹</span>
            </button>
            <div className="assistant-widget-profile">
              <span className="assistant-widget-avatar">
                <Image src={supportImageUrl} alt="" width={44} height={44} unoptimized />
                <i aria-hidden="true" />
              </span>
              <div>
                <h2>মসজিদ সহকারী</h2>
                <p><i aria-hidden="true" /> অনলাইনে আছে</p>
              </div>
            </div>
            <div className="assistant-widget-header-actions">
              <button type="button" className="assistant-widget-header-icon" aria-label="মেনু">
                <FontAwesomeIcon icon={faBars} />
              </button>
              <button
                type="button"
                onClick={() => {
                  stopVoiceInput();
                  setOpen(false);
                }}
                className="assistant-widget-close"
                aria-label="সহকারী বন্ধ করুন"
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>
          </header>

          <div className="assistant-widget-notice">
            নিরাপদ সহায়তা · ব্যক্তিগত পেমেন্ট তথ্য লিখবেন না
          </div>

          {!isPlatformAdmin && (
            <div className="shrink-0 border-b border-[var(--border)] px-3 py-2">
              <button
                type="button"
                onClick={togglePaymentHelper}
                className="assistant-payment-link"
                aria-expanded={paymentHelperOpen}
              >
                {isMember ? 'পেমেন্টে সমস্যা? সাম্প্রতিক পেমেন্টের কারণ জানুন' : 'পেমেন্টে সমস্যা? সাম্প্রতিক পেমেন্ট পর্যালোচনা করুন'}
              </button>
              {paymentHelperOpen && (
                <form onSubmit={diagnosePayment} noValidate className="mt-2 grid gap-2">
                  {loadingPaymentOptions ? (
                    <p role="status" className="m-0 text-xs text-[var(--text-secondary)]">সাম্প্রতিক পেমেন্ট লোড হচ্ছে…</p>
                  ) : paymentOptions.length === 0 ? (
                    <p className="m-0 text-xs text-[var(--text-secondary)]">সাম্প্রতিক কোনো পেমেন্টের তথ্য পাওয়া যায়নি।</p>
                  ) : (
                    <>
                      <select
                        value={selectedPaymentId}
                        onChange={(event) => setSelectedPaymentId(event.target.value)}
                        aria-label="সমস্যা নির্ণয়ের জন্য একটি পেমেন্ট নির্বাচন করুন"
                        className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-2 text-xs text-[var(--text-primary)]"
                      >
                        {paymentOptions.map((payment) => (
                          <option key={payment.id} value={payment.id}>
                            {payment.month} {payment.year} · BDT {Number(payment.amount).toLocaleString()} · {payment.status}
                            {payment.token_no ? ` · সদস্য ${payment.token_no}` : ''}
                          </option>
                        ))}
                      </select>
                      <select
                        value={paymentIssueType}
                        onChange={(event) => setPaymentIssueType(event.target.value)}
                        aria-label="পেমেন্টের সমস্যা নির্বাচন করুন"
                        className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-2 text-xs text-[var(--text-primary)]"
                      >
                        <option value="debit_not_reflected">টাকা কেটে নেওয়া হয়েছে, কিন্তু হিসাবে দেখা যাচ্ছে না</option>
                        <option value="pending_too_long">পেমেন্ট এখনও অপেক্ষমাণ</option>
                        <option value="failed_but_debited">পেমেন্ট ব্যর্থ হয়েছে, কিন্তু টাকা কেটে নেওয়া হয়েছে</option>
                        <option value="other">অন্যান্য পেমেন্ট সমস্যা</option>
                      </select>
                      <button
                        type="submit"
                        disabled={diagnosingPayment || !selectedPaymentId}
                        className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-60"
                      >
                        {diagnosingPayment ? 'যাচাই হচ্ছে…' : 'পেমেন্টের সমস্যা নির্ণয় করুন'}
                      </button>
                    </>
                  )}
                  {paymentDiagnosisError && (
                    <p role="alert" className="m-0 text-xs text-rose-600">{paymentDiagnosisError}</p>
                  )}
                </form>
              )}
            </div>
          )}

          <div className="assistant-widget-messages">
            <div
              ref={messagesContainerRef}
              onScroll={updateScrollToLatestVisibility}
              className="assistant-widget-message-list space-y-3"
              aria-live="polite"
            >
            {messages.map((message) => {
              const requestedMemberStatus = message.memberList?.requestedStatus;
              const isMealSettingsPreview = !!message.actionPreview
                && ['update_meal_menu', 'update_meal_rate'].includes(message.actionPreview.action)
                && !!message.actionPreview.previous
                && !!message.actionPreview.next;
              const isDeliverySettingsPreview = !!message.actionPreview
                && [
                  'update_delivery_rate',
                  'create_delivery_partner',
                  'update_delivery_partner',
                  'set_delivery_partner_status',
                ].includes(message.actionPreview.action)
                && !!message.actionPreview.next;
              const isTenantStatusPreview = isPlatformAdmin
                && message.actionPreview?.action === 'set_tenant_status'
                && !!message.actionPreview.tenant;
              const isDeliveryPartnerAction = isDeliveryManagementAction(message.actionDraft?.action)
                && message.actionDraft.action !== 'list_delivery_partners';
              return (
              <div
                key={message.id}
                className={`max-w-[90%] rounded-2xl px-3 py-2 text-sm ${
                  message.role === 'user'
                    ? 'ml-auto bg-emerald-600 text-white'
                    : 'mr-auto bg-[var(--surface-muted)] text-[var(--text-primary)]'
                }`}
              >
                <p className="m-0 whitespace-pre-wrap break-words">{message.content}</p>
                {isTenantAdmin && message.memberList && (
                  <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-[var(--text-primary)]">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <p className="m-0 text-xs font-semibold">
                        {requestedMemberStatus
                          ? `যে সদস্যের অবস্থা ${requestedMemberStatus} করতে চান, তাঁকে নির্বাচন করুন`
                          : 'সদস্যরা'}
                        {message.memberList.total > 0 ? ` (${message.memberList.total})` : ''}
                      </p>
                      {message.memberList.rows.length > 0 && (
                        <button
                          type="button"
                          className="btn btn-outline-success btn-sm whitespace-nowrap px-2 py-1 text-[11px]"
                          onClick={() => void downloadExcelFile({
                            headers: ['নাম / ব্যবহারকারীর নাম', 'টোকেন', 'ইমেইল / ফোন', 'অবস্থা'],
                            rows: message.memberList!.rows.map((member) => [
                              `${member.name}\n${member.username}`,
                              member.token_no,
                              `${member.email || ''}\n${member.phone || ''}`,
                              member.status,
                            ]),
                            fileName: 'members.xlsx',
                            sheetName: 'সদস্যরা',
                          })}
                        >
                          Excel ডাউনলোড করুন
                        </button>
                      )}
                    </div>
                    {message.memberList.error && (
                      <p role="alert" className="mb-2 text-xs text-rose-600">{message.memberList.error}</p>
                    )}
                    {message.memberList.rows.length > 0 && (
                      <div className="max-h-52 overflow-auto">
                        <table className="w-full min-w-[500px] text-left text-[11px]">
                          <thead>
                            <tr className="border-b border-[var(--border)] text-[var(--text-secondary)]">
                              <th className="px-1 py-1 font-medium">নাম / ব্যবহারকারীর নাম</th>
                              <th className="px-1 py-1 font-medium">টোকেন</th>
                              <th className="px-1 py-1 font-medium">ইমেইল / ফোন</th>
                              <th className="px-1 py-1 font-medium">অবস্থা</th>
                              {requestedMemberStatus && (
                                <th className="px-1 py-1 font-medium">করণীয়</th>
                              )}
                            </tr>
                          </thead>
                          <tbody>
                            {message.memberList.rows.map((member) => (
                              <tr key={member.id} className="border-b border-[var(--border)] last:border-0">
                                <td className="px-1 py-1">
                                  <span className="block font-medium">{member.name}</span>
                                  <span className="text-[var(--text-secondary)]">{member.username}</span>
                                </td>
                                <td className="px-1 py-1">{member.token_no}</td>
                                <td className="px-1 py-1">
                                  <span className="block">{member.email}</span>
                                  <span className="text-[var(--text-secondary)]">{member.phone}</span>
                                </td>
                                <td className="px-1 py-1">{member.status}</td>
                                {requestedMemberStatus && (
                                  <td className="px-1 py-1">
                                    {member.status === requestedMemberStatus ? (
                                      <span className="text-[var(--text-secondary)]">আগেই নির্ধারিত</span>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => void prepareMemberStatus(
                                          message.id,
                                          member,
                                          requestedMemberStatus
                                        )}
                                        disabled={preparingActionId !== null || confirmingActionId !== null}
                                        className="whitespace-nowrap rounded border border-emerald-700 px-2 py-1 font-semibold text-emerald-700 disabled:opacity-60"
                                        title={requestedMemberStatus === 'inactive' ? 'নিষ্ক্রিয় করতে নির্বাচন করুন' : 'সক্রিয় করতে নির্বাচন করুন'}
                                      >
                                        <FontAwesomeIcon icon={faCheck} className="mr-1" aria-hidden="true" />
                                        {preparingActionId === message.id
                                          ? 'প্রস্তুত হচ্ছে…'
                                          : requestedMemberStatus === 'inactive'
                                            ? 'নিষ্ক্রিয় করতে নির্বাচন করুন'
                                            : 'সক্রিয় করতে নির্বাচন করুন'}
                                      </button>
                                    )}
                                  </td>
                                )}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                    {message.memberList.rows.length === 0 && !message.memberList.loading && !message.memberList.error && (
                      <p className="m-0 text-xs text-[var(--text-secondary)]">কোনো সদস্য পাওয়া যায়নি।</p>
                    )}
                    <div className="mt-2 flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                      <span>
                        {message.memberList.rows.length > 0
                          ? `মোট ${message.memberList.total} জনের মধ্যে ${message.memberList.rows.length} জন দেখানো হচ্ছে`
                          : message.memberList.loading ? 'সদস্যদের তথ্য লোড হচ্ছে…' : ''}
                      </span>
                      {message.memberList.currentPage < message.memberList.lastPage && (
                        <button
                          type="button"
                          onClick={() => void loadMembers(message.id, message.memberList!.currentPage + 1, true)}
                          disabled={message.memberList.loading}
                          className="font-semibold text-emerald-700 underline disabled:opacity-60"
                        >
                          {message.memberList.loading ? 'লোড হচ্ছে…' : 'আরও দেখুন'}
                        </button>
                      )}
                    </div>
                    {message.memberList.statusError && (
                      <p role="alert" className="mb-0 mt-2 text-xs text-rose-600">{message.memberList.statusError}</p>
                    )}
                    {message.memberList.statusPreview && (
                      <div className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-2 text-xs text-slate-800">
                        <p className="m-0 font-semibold">সদস্যের অবস্থা পরিবর্তন নিশ্চিত করুন</p>
                        <p className="mb-2 mt-1">
                          {message.memberList.statusPreview.name} · টোকেন {message.memberList.statusPreview.token_no}
                          {' — '}{message.memberList.statusPreview.previous_status}
                          {' → '}{message.memberList.statusPreview.status}
                        </p>
                        <p className="mb-2">আপনি এই নির্দিষ্ট পরিবর্তনটি নিশ্চিত না করা পর্যন্ত কিছুই সংরক্ষিত হবে না।</p>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => void confirmMemberStatus(message.id)}
                            disabled={confirmingActionId !== null || preparingActionId !== null}
                            className="flex-1 rounded-lg bg-emerald-600 px-3 py-2 font-semibold text-white disabled:opacity-60"
                          >
                            {confirmingActionId === message.id ? 'প্রয়োগ হচ্ছে…' : 'অবস্থা পরিবর্তন নিশ্চিত করুন'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setMessages((current) => current.map((item) => item.id === message.id && item.memberList
                              ? {...item, memberList: {...item.memberList, statusPreview: undefined}}
                              : item))}
                            disabled={confirmingActionId === message.id}
                            className="rounded-lg border border-[var(--border)] px-3 py-2 font-semibold disabled:opacity-60"
                          >
                            বাতিল
                          </button>
                        </div>
                      </div>
                    )}
                    {message.memberList.statusConfirmed && (
                      <p role="status" className="mb-0 mt-2 text-xs font-semibold text-emerald-700">
                        {message.memberList.statusConfirmed}
                      </p>
                    )}
                  </div>
                )}
                {isTenantAdmin && message.deliveryManagement?.intent === 'list_delivery_partners'
                  && message.deliveryManagement && (
                  <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-[var(--text-primary)]">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <p className="m-0 text-xs font-semibold">
                        ডেলিভারি সহযোগী ({message.deliveryManagement.partners.length})
                      </p>
                      {message.deliveryManagement.partners.length > 0 && (
                        <button
                          type="button"
                          className="btn btn-outline-success btn-sm whitespace-nowrap px-2 py-1 text-[11px]"
                          onClick={() => void downloadExcelFile({
                            headers: ['নাম', 'ফোন', 'অবস্থা'],
                            rows: message.deliveryManagement!.partners.map((partner) => [
                              partner.name,
                              partner.phone,
                              partner.status,
                            ]),
                            fileName: 'delivery-partners.xlsx',
                            sheetName: 'ডেলিভারি সহযোগী',
                          })}
                        >
                          Excel ডাউনলোড করুন
                        </button>
                      )}
                    </div>
                    {!message.deliveryManagement.loading && !message.deliveryManagement.error && (
                      <p className="mb-2 text-xs">
                        নির্ধারিত ডেলিভারি চার্জ: BDT {message.deliveryManagement.default_charge.toLocaleString()}
                      </p>
                    )}
                    {message.deliveryManagement.error && (
                      <p role="alert" className="mb-2 text-xs text-rose-600">{message.deliveryManagement.error}</p>
                    )}
                    {message.deliveryManagement.loading ? (
                      <p role="status" className="m-0 text-xs">ডেলিভারি সহযোগীদের তথ্য লোড হচ্ছে…</p>
                    ) : message.deliveryManagement.partners.length === 0 ? (
                      <p className="m-0 text-xs text-[var(--text-secondary)]">কোনো ডেলিভারি সহযোগী পাওয়া যায়নি।</p>
                    ) : (
                      <div className="max-h-52 overflow-auto">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-[var(--border)] text-[var(--text-secondary)]">
                              <th className="px-1 py-1 font-medium">নাম</th>
                              <th className="px-1 py-1 font-medium">ফোন</th>
                              <th className="px-1 py-1 font-medium">অবস্থা</th>
                            </tr>
                          </thead>
                          <tbody>
                            {message.deliveryManagement.partners.map((partner) => (
                              <tr key={partner.id} className="border-b border-[var(--border)] last:border-0">
                                <td className="px-1 py-1">{partner.name}</td>
                                <td className="px-1 py-1">{partner.phone}</td>
                                <td className="px-1 py-1">{partner.status}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
                {message.actionLink && (
                  <Link to={message.actionLink.to} className="mt-2 inline-block text-xs font-semibold text-emerald-700 underline">
                    {message.actionLink.label}
                  </Link>
                )}
                {isMember && message.orderDraft && (
                  <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-[var(--text-primary)]">
                    <div className="mb-2 flex items-center gap-2 font-semibold">
                      <FontAwesomeIcon icon={faUtensils} aria-hidden="true" />
                      <span>খাবারের অর্ডার পর্যালোচনা</span>
                    </div>
                    <dl className="m-0 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                      <dt className="text-[var(--text-secondary)]">তারিখ</dt>
                      <dd className="m-0 text-right">{message.orderDraft.meal_given_date}</dd>
                      <dt className="text-[var(--text-secondary)]">দুপুরের খাবার</dt>
                      <dd className="m-0 text-right">{message.orderDraft.lunch}</dd>
                      <dt className="text-[var(--text-secondary)]">রাতের খাবার</dt>
                      <dd className="m-0 text-right">{message.orderDraft.dinner}</dd>
                      <dt className="text-[var(--text-secondary)]">পার্সেল</dt>
                      <dd className="m-0 text-right">{message.orderDraft.parcel ? 'হ্যাঁ' : 'না'}</dd>
                      {message.orderDraft.parcel && (
                        <>
                          <dt className="text-[var(--text-secondary)]">ডেলিভারি চার্জ</dt>
                          <dd className="m-0 text-right">
                            {deliveryCharge === null ? 'লোড হচ্ছে…' : `BDT ${deliveryCharge}`}
                          </dd>
                        </>
                      )}
                    </dl>
                    {message.orderDraft.notes && (
                      <p className="mb-0 mt-2 break-words text-xs">নোট: {message.orderDraft.notes}</p>
                    )}
                    {message.orderDraft.parcel && deliveryChargeError && (
                      <p role="alert" className="mb-0 mt-2 text-xs text-rose-600">{deliveryChargeError}</p>
                    )}
                    {message.orderError && (
                      <p role="alert" className="mb-0 mt-2 text-xs text-rose-600">{message.orderError}</p>
                    )}
                    {message.orderConfirmed ? (
                      <p className="mb-0 mt-3 flex items-center gap-2 text-xs font-semibold text-emerald-700">
                        <FontAwesomeIcon icon={faCheck} aria-hidden="true" />
                        অর্ডার করা হয়েছে
                      </p>
                    ) : (
                      <button
                        type="button"
                        onClick={() => confirmOrder(message)}
                        disabled={
                          submittingOrderId !== null ||
                          (message.orderDraft.parcel && deliveryCharge === null)
                        }
                        className="mt-3 w-full rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white disabled:cursor-wait disabled:opacity-60"
                      >
                        {submittingOrderId === message.id ? 'অর্ডার দেওয়া হচ্ছে…' : 'নিশ্চিত করে অর্ডার দিন'}
                      </button>
                    )}
                  </div>
                )}
                {message.actionDraft && (
                  <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-[var(--text-primary)]">
                    <div className="mb-2 font-semibold">
                      {message.actionDraft.action.endsWith('_bazar_cost')
                        ? getActionLabel(message.actionDraft.action)
                        : ['update_meal_menu', 'update_meal_rate'].includes(message.actionDraft.action)
                          ? getActionLabel(message.actionDraft.action)
                        : message.actionDraft.action === 'update_delivery_rate'
                          || isDeliveryManagementAction(message.actionDraft.action)
                          ? getActionLabel(message.actionDraft.action)
                        : isTenantAdmin
                          ? message.actionDraft.action === 'send_platform_admin_notice'
                            ? 'প্ল্যাটফর্ম নোটিশের খসড়া পর্যালোচনা'
                            : 'সদস্যদের ঘোষণার খসড়া পর্যালোচনা'
                          : 'প্ল্যাটফর্ম নোটিশের খসড়া পর্যালোচনা'}
                    </div>
                    {message.actionDraft.title && (
                      <p className="mb-1 text-xs font-semibold">{message.actionDraft.title}</p>
                    )}
                    {message.actionDraft.body && (
                      <p className="mb-3 whitespace-pre-wrap break-words text-xs">{message.actionDraft.body}</p>
                    )}
                    {message.actionDraft.date && (
                      <dl className="mb-3 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                        <dt className="text-[var(--text-secondary)]">তারিখ</dt>
                        <dd className="m-0 text-right">{message.actionDraft.date}</dd>
                        {message.actionDraft.name && (
                          <>
                            <dt className="text-[var(--text-secondary)]">আইটেম</dt>
                            <dd className="m-0 text-right">{message.actionDraft.name}</dd>
                          </>
                        )}
                        {message.actionDraft.amount != null && (
                          <>
                            <dt className="text-[var(--text-secondary)]">পরিমাণ</dt>
                            <dd className="m-0 text-right">BDT {message.actionDraft.amount.toLocaleString()}</dd>
                          </>
                        )}
                      </dl>
                    )}
                    {message.actionDraft.action === 'update_meal_menu' && (
                      <dl className="mb-3 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                        <dt className="text-[var(--text-secondary)]">দিন</dt>
                        <dd className="m-0 text-right">{message.actionDraft.day}</dd>
                        <dt className="text-[var(--text-secondary)]">দুপুরের খাবার</dt>
                        <dd className="m-0 text-right">{message.actionDraft.lunch_item}</dd>
                        <dt className="text-[var(--text-secondary)]">রাতের খাবার</dt>
                        <dd className="m-0 text-right">{message.actionDraft.dinner_item}</dd>
                      </dl>
                    )}
                    {message.actionDraft.action === 'update_meal_rate' && (
                      <dl className="mb-3 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                        {message.actionDraft.lunch_rate != null && (
                          <>
                            <dt className="text-[var(--text-secondary)]">দুপুরের খাবারের মূল্য</dt>
                            <dd className="m-0 text-right">BDT {message.actionDraft.lunch_rate.toLocaleString()}</dd>
                          </>
                        )}
                        {message.actionDraft.dinner_rate != null && (
                          <>
                            <dt className="text-[var(--text-secondary)]">রাতের খাবারের মূল্য</dt>
                            <dd className="m-0 text-right">BDT {message.actionDraft.dinner_rate.toLocaleString()}</dd>
                          </>
                        )}
                        {message.actionDraft.lunch_expiry_time && (
                          <>
                            <dt className="text-[var(--text-secondary)]">দুপুরের খাবারের শেষ সময়</dt>
                            <dd className="m-0 text-right">{message.actionDraft.lunch_expiry_time}</dd>
                          </>
                        )}
                        {message.actionDraft.dinner_expiry_time && (
                          <>
                            <dt className="text-[var(--text-secondary)]">রাতের খাবারের শেষ সময়</dt>
                            <dd className="m-0 text-right">{message.actionDraft.dinner_expiry_time}</dd>
                          </>
                        )}
                      </dl>
                    )}
                    {message.actionDraft.action === 'update_delivery_rate'
                      && message.actionDraft.default_charge != null && (
                      <p className="mb-3 text-xs">
                        অনুরোধ করা ডিফল্ট ডেলিভারি চার্জ: BDT {message.actionDraft.default_charge.toLocaleString()}
                      </p>
                    )}
                    {isDeliveryPartnerAction && message.deliveryManagement && (
                      <div className="mb-3 grid gap-2 rounded-lg bg-[var(--surface-muted)] p-2 text-xs">
                        {message.deliveryManagement.error && (
                          <p role="alert" className="m-0 text-rose-600">{message.deliveryManagement.error}</p>
                        )}
                        {message.deliveryManagement.loading ? (
                          <p role="status" className="m-0">ডেলিভারি সহযোগীদের তথ্য লোড হচ্ছে…</p>
                        ) : (
                          <>
                            {message.actionDraft.action !== 'create_delivery_partner' && (
                              <label className="grid gap-1 font-semibold">
                                সহযোগী নির্বাচন করুন
                                <select
                                  value={message.deliveryManagement.selectedPartnerId ?? ''}
                                  onChange={(event) => selectDeliveryPartner(message.id, event.target.value)}
                                  className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-2 font-normal"
                                >
                                  <option value="">একজন ডেলিভারি সহযোগী নির্বাচন করুন</option>
                                  {message.deliveryManagement.partners.map((partner) => (
                                    <option key={partner.id} value={partner.id}>
                                      {partner.name} · {partner.phone} · {partner.status}
                                    </option>
                                  ))}
                                </select>
                              </label>
                            )}
                            {message.actionDraft.action !== 'set_delivery_partner_status' && (
                              <>
                                <label className="grid gap-1 font-semibold">
                                  সহযোগীর নাম
                                  <input
                                    value={message.deliveryManagement.name}
                                    onChange={(event) => updateDeliveryPartnerForm(message.id, {name: event.target.value})}
                                    maxLength={255}
                                    className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-2 font-normal"
                                  />
                                </label>
                                <label className="grid gap-1 font-semibold">
                                  সহযোগীর ফোন
                                  <input
                                    value={message.deliveryManagement.phone}
                                    onChange={(event) => updateDeliveryPartnerForm(message.id, {phone: event.target.value})}
                                    maxLength={32}
                                    className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-2 font-normal"
                                  />
                                </label>
                                {message.actionDraft.action === 'update_delivery_partner' && (
                                  <label className="grid gap-1 font-semibold">
                                    অবস্থা
                                    <select
                                      value={message.deliveryManagement.status}
                                      onChange={(event) => updateDeliveryPartnerForm(
                                        message.id,
                                        {status: event.target.value as MemberStatus}
                                      )}
                                      className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-2 font-normal"
                                    >
                                      <option value="active">সক্রিয়</option>
                                      <option value="inactive">নিষ্ক্রিয়</option>
                                    </select>
                                  </label>
                                )}
                              </>
                            )}
                            {message.actionDraft.action === 'set_delivery_partner_status' && (
                              <p className="m-0">
                                নির্বাচিত সহযোগীর অবস্থা হবে <b>{message.actionDraft.status}</b>।
                              </p>
                            )}
                            <p className="m-0 text-[var(--text-secondary)]">
                              সহযোগীর নাম ও ফোন নম্বর এই প্রমাণীকৃত অ্যাপ ফর্মের মাধ্যমেই লিখে পাঠানো হবে।
                            </p>
                          </>
                        )}
                      </div>
                    )}
                    {isPlatformAdmin && !message.actionPreview
                      && message.actionDraft.action === 'set_tenant_status' && (
                      <div className="mb-3 grid gap-2">
                        <label className="text-xs font-semibold" htmlFor={`tenant-status-search-${message.id}`}>
                          একটি ওয়ার্কস্পেস নির্বাচন করুন
                        </label>
                        <div className="flex gap-2">
                          <input
                            id={`tenant-status-search-${message.id}`}
                            value={tenantStatusSearch}
                            onChange={(event) => setTenantStatusSearch(event.target.value)}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter') {
                                event.preventDefault();
                                void searchTenantStatusTargets();
                              }
                            }}
                            maxLength={120}
                            placeholder="ওয়ার্কস্পেসের নাম বা স্লাগ দিয়ে খুঁজুন"
                            className="min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-2 py-2 text-xs text-[var(--text-primary)]"
                          />
                          <button
                            type="button"
                            onClick={() => void searchTenantStatusTargets()}
                            disabled={searchingTenantStatus}
                            className="rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-semibold disabled:opacity-60"
                          >
                            {searchingTenantStatus ? 'খোঁজা হচ্ছে…' : 'খুঁজুন'}
                          </button>
                        </div>
                        {tenantStatusSearchError && (
                          <p role="alert" className="m-0 text-xs text-rose-600">{tenantStatusSearchError}</p>
                        )}
                        {tenantStatusOptions.length > 0 && (
                          <div>
                            <div className="max-h-36 overflow-auto rounded-lg border border-[var(--border)] p-2">
                              {tenantStatusOptions.map((tenant) => (
                                <label key={tenant.id} className="flex items-start gap-2 py-1 text-xs">
                                  <input
                                    type="radio"
                                    name={`tenant-status-target-${message.id}`}
                                    checked={selectedTenantStatusTarget?.id === tenant.id}
                                    onChange={() => setSelectedTenantStatusTarget(tenant)}
                                    className="mt-0.5 accent-emerald-600"
                                  />
                                  <span>
                                    {tenant.name} <span className="text-[var(--text-secondary)]">({tenant.slug})</span>
                                    <span className="block text-[var(--text-secondary)]">
                                      বর্তমান অবস্থা: {tenant.status}
                                    </span>
                                  </span>
                                </label>
                              ))}
                            </div>
                            <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                              <span>মোট {tenantStatusTotal}টির মধ্যে {tenantStatusOptions.length}টি দেখানো হচ্ছে</span>
                              {tenantStatusPage < tenantStatusLastPage && (
                                <button
                                  type="button"
                                  onClick={() => void searchTenantStatusTargets(tenantStatusPage + 1, true)}
                                  disabled={searchingTenantStatus}
                                  className="font-semibold text-emerald-700 underline disabled:opacity-60"
                                >
                                  {searchingTenantStatus ? 'লোড হচ্ছে…' : 'আরও ওয়ার্কস্পেস'}
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                        {selectedTenantStatusTarget && (
                          <p className="m-0 text-xs text-[var(--text-secondary)]">
                            নির্বাচিত: {selectedTenantStatusTarget.name}; অনুরোধ করা অবস্থা: {message.actionDraft.status}।
                          </p>
                        )}
                      </div>
                    )}
                    {isPlatformAdmin && !message.actionPreview
                      && message.actionDraft.action !== 'set_tenant_status' && (
                      <div className="mb-3 grid gap-2">
                        <label className="text-xs font-semibold" htmlFor={`tenant-search-${message.id}`}>
                          সক্রিয় ওয়ার্কস্পেস নির্বাচন করুন
                        </label>
                        <div className="flex gap-2">
                          <input
                            id={`tenant-search-${message.id}`}
                            value={tenantSearch}
                            onChange={(event) => setTenantSearch(event.target.value)}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter') {
                                event.preventDefault();
                                void searchNoticeTenants();
                              }
                            }}
                            maxLength={120}
                            placeholder="ওয়ার্কস্পেসের নাম বা স্লাগ দিয়ে খুঁজুন"
                            className="min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-2 py-2 text-xs text-[var(--text-primary)]"
                          />
                          <button
                            type="button"
                            onClick={() => void searchNoticeTenants()}
                            disabled={searchingTenants}
                            className="rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-semibold disabled:opacity-60"
                          >
                            {searchingTenants ? 'খোঁজা হচ্ছে…' : 'খুঁজুন'}
                          </button>
                        </div>
                        {tenantSearchError && (
                          <p role="alert" className="m-0 text-xs text-rose-600">{tenantSearchError}</p>
                        )}
                        {tenantOptions.length > 0 && (
                          <div>
                            <div className="max-h-36 overflow-auto rounded-lg border border-[var(--border)] p-2">
                              {tenantOptions.map((tenant) => (
                                <label key={tenant.id} className="flex items-start gap-2 py-1 text-xs">
                                  <input
                                    type="checkbox"
                                    checked={selectedTenants.some((selected) => selected.id === tenant.id)}
                                    disabled={tenant.active_admin_count === 0}
                                    onChange={() => toggleSelectedTenant(tenant)}
                                    className="mt-0.5 accent-emerald-600"
                                  />
                                  <span>
                                    {tenant.name} <span className="text-[var(--text-secondary)]">({tenant.slug})</span>
                                    <span className="block text-[var(--text-secondary)]">
                                      {tenant.active_admin_count} জন সক্রিয় অ্যাডমিন
                                    </span>
                                  </span>
                                </label>
                              ))}
                            </div>
                            <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                              <span>মোট {tenantSearchTotal}টির মধ্যে {tenantOptions.length}টি দেখানো হচ্ছে</span>
                              {tenantSearchPage < tenantSearchLastPage && (
                                <button
                                  type="button"
                                  onClick={() => void searchNoticeTenants(tenantSearchPage + 1, true)}
                                  disabled={searchingTenants}
                                  className="font-semibold text-emerald-700 underline disabled:opacity-60"
                                >
                                  {searchingTenants ? 'লোড হচ্ছে…' : 'আরও ওয়ার্কস্পেস'}
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                        {selectedTenants.length > 0 && (
                          <p className="m-0 text-xs text-[var(--text-secondary)]">
                            {selectedTenants.length}টি ওয়ার্কস্পেস নির্বাচিত, মোট {selectedTenants.reduce((total, tenant) => total + tenant.active_admin_count, 0)} জন সক্রিয় অ্যাডমিন।
                          </p>
                        )}
                      </div>
                    )}
                    {message.actionError && (
                      <p role="alert" className="mb-2 text-xs text-rose-600">{message.actionError}</p>
                    )}
                    {message.actionPreview && (
                      <div className="mb-3 rounded-lg bg-[var(--surface-muted)] p-2 text-xs">
                        {isTenantStatusPreview ? (
                          <>
                            <p className="m-0 font-semibold">{getActionLabel(message.actionPreview.action)}</p>
                            <p className="mb-0 mt-2">
                              ওয়ার্কস্পেস: {message.actionPreview.tenant?.name} ({message.actionPreview.tenant?.slug})
                            </p>
                            <p className="mb-0 mt-1">
                              অবস্থা: {message.actionPreview.previous_status} → {message.actionPreview.next_status}
                            </p>
                            <p className="mb-0 mt-2">আপনি নিশ্চিত না করা পর্যন্ত কোনো পরিবর্তন সংরক্ষিত হবে না।</p>
                          </>
                        ) : isDeliverySettingsPreview ? (
                          <>
                            <p className="m-0 font-semibold">{getActionLabel(message.actionPreview.action)}</p>
                            <dl className="mb-0 mt-2 grid grid-cols-2 gap-x-3 gap-y-1">
                              {DELIVERY_SETTING_FIELDS.map(({key, label}) => {
                                const previous = message.actionPreview?.previous?.[key];
                                const next = message.actionPreview?.next?.[key];
                                if (previous === undefined && next === undefined) return null;

                                return (
                                  <Fragment key={key}>
                                    <dt className="text-[var(--text-secondary)]">{label}</dt>
                                    <dd className="m-0 text-right">
                                      {previous === undefined ? 'নতুন' : formatDeliverySettingValue(key, previous)}
                                      {' → '}{formatDeliverySettingValue(key, next)}
                                    </dd>
                                  </Fragment>
                                );
                              })}
                            </dl>
                            <p className="mb-0 mt-2">আপনি নিশ্চিত না করা পর্যন্ত কোনো পরিবর্তন সংরক্ষিত হবে না।</p>
                          </>
                        ) : isMealSettingsPreview ? (
                          <>
                            <p className="m-0 font-semibold">{getActionLabel(message.actionPreview.action)}</p>
                            {message.actionPreview.day && (
                              <p className="mb-0 mt-1">দিন: {message.actionPreview.day}</p>
                            )}
                            <dl className="mb-0 mt-2 grid grid-cols-2 gap-x-3 gap-y-1">
                              {MEAL_SETTING_FIELDS.map(({key, label}) => {
                                const previous = message.actionPreview?.previous?.[key];
                                const next = message.actionPreview?.next?.[key];
                                if (previous === undefined && next === undefined) return null;

                                return (
                                  <Fragment key={key}>
                                    <dt className="text-[var(--text-secondary)]">{label}</dt>
                                    <dd className="m-0 text-right">
                                      {formatMealSettingValue(key, previous)} → {formatMealSettingValue(key, next)}
                                    </dd>
                                  </Fragment>
                                );
                              })}
                            </dl>
                            <p className="mb-0 mt-2">আপনি নিশ্চিত না করা পর্যন্ত কোনো পরিবর্তন সংরক্ষিত হবে না।</p>
                          </>
                        ) : message.actionPreview.date ? (
                          <>
                            <p className="m-0 font-semibold">{getActionLabel(message.actionPreview.action)}</p>
                            <dl className="mb-0 mt-2 grid grid-cols-2 gap-x-3 gap-y-1">
                              <dt className="text-[var(--text-secondary)]">তারিখ</dt>
                              <dd className="m-0 text-right">{message.actionPreview.date}</dd>
                              {message.actionPreview.name && (
                                <>
                                  <dt className="text-[var(--text-secondary)]">আইটেম</dt>
                                  <dd className="m-0 text-right">{message.actionPreview.name}</dd>
                                </>
                              )}
                              {message.actionPreview.amount != null && (
                                <>
                                  <dt className="text-[var(--text-secondary)]">পরিমাণ</dt>
                                  <dd className="m-0 text-right">BDT {message.actionPreview.amount.toLocaleString()}</dd>
                                </>
                              )}
                              {message.actionPreview.previous_name && (
                                <>
                                  <dt className="text-[var(--text-secondary)]">আগের আইটেম</dt>
                                  <dd className="m-0 text-right">{message.actionPreview.previous_name}</dd>
                                  <dt className="text-[var(--text-secondary)]">আগের পরিমাণ</dt>
                                  <dd className="m-0 text-right">
                                    BDT {message.actionPreview.previous_amount?.toLocaleString()}
                                  </dd>
                                </>
                              )}
                            </dl>
                            <p className="mb-0 mt-2">আপনি নিশ্চিত না করা পর্যন্ত কোনো পরিবর্তন সংরক্ষিত হবে না।</p>
                          </>
                        ) : (
                          <>
                            <p className="m-0 font-semibold">
                              {message.actionPreview.recipient_count} জন প্রাপক
                              {message.actionPreview.tenant_count !== undefined
                                ? ` জুড়ে ${message.actionPreview.tenant_count}টি ওয়ার্কস্পেসে`
                                  : message.actionPreview.action === 'send_platform_admin_notice'
                                    ? ' (সক্রিয় প্ল্যাটফর্ম অ্যাডমিন)'
                                    : ' (এই ওয়ার্কস্পেসের সক্রিয় সদস্য)'}
                            </p>
                            {message.actionPreview.tenants && (
                              <ul className="mb-0 mt-1 list-disc pl-5">
                                {message.actionPreview.tenants.map((tenant) => (
                                  <li key={tenant.id}>{tenant.name} — {tenant.active_admin_count} জন সক্রিয় অ্যাডমিন</li>
                                ))}
                              </ul>
                            )}
                            <p className="mb-0 mt-2">শুধু প্রদর্শিত বার্তা ও প্রাপকগোষ্ঠী ব্যবহার করা হবে।</p>
                          </>
                        )}
                      </div>
                    )}
                    {message.actionConfirmed ? (
                      <p role="status" className="m-0 text-xs font-semibold text-emerald-700">
                        {message.actionConfirmed}
                      </p>
                    ) : message.actionPreview ? (
                      <button
                        type="button"
                        onClick={() => void confirmAction(message)}
                        disabled={confirmingActionId !== null}
                        className="w-full rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white disabled:cursor-wait disabled:opacity-60"
                      >
                        {confirmingActionId === message.id
                          ? 'প্রয়োগ হচ্ছে…'
                          : isTenantStatusPreview
                            ? `নিশ্চিত করুন: ${message.actionPreview.next_status === 'suspended' ? 'স্থগিতকরণ' : 'পুনরায় সক্রিয়করণ'}`
                          : message.actionPreview.date || message.actionPreview.previous || message.actionPreview.next
                            ? `নিশ্চিত করুন: ${getActionLabel(message.actionPreview.action).toLowerCase()}`
                            : `${message.actionPreview.recipient_count} জন প্রাপককে পাঠানো নিশ্চিত করুন`}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void prepareAction(message)}
                        disabled={
                          preparingActionId !== null
                          || (isPlatformAdmin && (message.actionDraft.action === 'set_tenant_status'
                            ? selectedTenantStatusTarget === null
                            : selectedTenants.length === 0))
                          || (isDeliveryPartnerAction && (!message.deliveryManagement || message.deliveryManagement.loading))
                        }
                        className="w-full rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {preparingActionId === message.id
                          ? 'পূর্বরূপ তৈরি হচ্ছে…'
                          : isTenantAdmin
                            ? message.actionDraft.action.endsWith('_bazar_cost')
                              ? 'খরচের পরিবর্তন পর্যালোচনা'
                              : ['update_meal_menu', 'update_meal_rate'].includes(message.actionDraft.action)
                                ? `পর্যালোচনা: ${getActionLabel(message.actionDraft.action).toLowerCase()}`
                                : message.actionDraft.action === 'update_delivery_rate' || isDeliveryPartnerAction
                                  ? `পর্যালোচনা: ${getActionLabel(message.actionDraft.action).toLowerCase()}`
                                : message.actionDraft.action === 'send_platform_admin_notice'
                                  ? 'প্ল্যাটফর্ম অ্যাডমিনদের প্রাপকগোষ্ঠী পর্যালোচনা'
                                  : 'ঘোষণার প্রাপকগোষ্ঠী পর্যালোচনা'
                            : 'নির্বাচিত প্রাপকদের পর্যালোচনা'}
                      </button>
                    )}
                  </div>
                )}
                {canReport && message.reportDraft && (
                  <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-[var(--text-primary)]">
                    <div className="mb-2 flex items-center gap-2 font-semibold">
                      <span>রিপোর্টের অনুরোধ পর্যালোচনা</span>
                    </div>
                    <p className="mb-2 text-xs">
                      {message.reportDraft.report_type === 'meal_activity'
                        ? 'খাবারের কার্যক্রম'
                        : message.reportDraft.report_type === 'payment_summary'
                          ? 'পেমেন্টের সারসংক্ষেপ'
                          : 'বাজারের খরচ'}
                      {' · '}{message.reportDraft.from_date} থেকে {message.reportDraft.to_date}
                    </p>
                    {message.reportError && (
                      <p role="alert" className="mb-2 text-xs text-rose-600">{message.reportError}</p>
                    )}
                    {message.reportResult ? (
                      <div className="mt-3">
                        <dl className="m-0 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                          {Object.entries(message.reportResult.totals).map(([key, value]) => (
                            <Fragment key={key}>
                              <dt className="capitalize text-[var(--text-secondary)]">{key.replace(/_/g, ' ')}</dt>
                              <dd className="m-0 text-right">{Number(value).toLocaleString()}</dd>
                            </Fragment>
                          ))}
                        </dl>
                        {message.reportResult.rows.length > 0 && (
                          <div className="mt-3">
                            <div className="mb-2 flex justify-end">
                              <button
                                type="button"
                                className="btn btn-outline-success btn-sm whitespace-nowrap px-2 py-1 text-[11px]"
                                onClick={() => {
                                  const keys = Object.keys(message.reportResult!.rows[0]);
                                  void downloadExcelFile({
                                    headers: keys.map((key) => key.replace(/_/g, ' ')),
                                    rows: message.reportResult!.rows.map((row) => Object.values(row)),
                                    fileName: 'assistant-report.xlsx',
                                    sheetName: 'প্রতিবেদন',
                                  });
                                }}
                              >
                                Excel ডাউনলোড করুন
                              </button>
                            </div>
                            <div className="max-h-48 overflow-auto rounded-lg border border-[var(--border)]">
                              <table className="w-full text-left text-[11px]">
                                <thead className="sticky top-0 bg-[var(--surface-muted)]">
                                  <tr>
                                    {Object.keys(message.reportResult.rows[0]).map((key) => (
                                      <th key={key} className="px-2 py-1 font-semibold capitalize">
                                        {key.replace(/_/g, ' ')}
                                      </th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody>
                                  {message.reportResult.rows.map((row, rowIndex) => (
                                    <tr key={rowIndex} className="border-t border-[var(--border)]">
                                      {Object.values(row).map((value, valueIndex) => (
                                        <td key={valueIndex} className="px-2 py-1">
                                          {typeof value === 'number' ? value.toLocaleString() : value}
                                        </td>
                                      ))}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        )}
                        {message.reportResult.rows_truncated && (
                          <p className="mb-0 mt-2 text-[11px] text-[var(--text-secondary)]">
                            প্রথম ৫০০টি গ্রুপ করা সারি দেখানো হচ্ছে।
                          </p>
                        )}
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => generateReport(message)}
                        disabled={submittingReportId !== null}
                        className="mt-2 w-full rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white disabled:cursor-wait disabled:opacity-60"
                      >
                        {submittingReportId === message.id ? 'তৈরি হচ্ছে…' : 'প্রতিবেদন তৈরি করুন'}
                      </button>
                    )}
                  </div>
                )}
              </div>
              );
            })}
            {busy && (
              <div className="m-0 mr-auto rounded-2xl bg-[var(--surface-muted)] px-3 py-2 text-sm text-[var(--text-secondary)]">
                <TypingIndicator label="সহকারী লিখছে" />
              </div>
            )}
            </div>
            {showScrollToLatest && (
              <button
                type="button"
                onClick={scrollToLatestMessage}
                className="assistant-widget-scroll-bottom"
                aria-label="সর্বশেষ বার্তায় যান"
                title="সর্বশেষ বার্তায় যান"
              >
                <FontAwesomeIcon icon={faChevronDown} aria-hidden="true" />
              </button>
            )}
          </div>

          <form onSubmit={sendMessage} noValidate className="assistant-widget-composer">
            {(voiceInputActive || voiceInterimText) && (
              <p role="status" className="mb-3 text-xs text-[var(--text-secondary)]">
                {voiceInputActive ? 'শুনছি…' : 'লেখায় রূপান্তর হচ্ছে…'} {voiceInterimText}
              </p>
            )}
            {voiceInputError && (
              <p role="alert" className="mb-3 text-xs text-rose-600">{voiceInputError}</p>
            )}
            <div className="assistant-widget-compose-row">
            <textarea
              autoFocus
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
              maxLength={2000}
              rows={2}
              placeholder={
                isMember
                  ? 'প্রশ্ন করুন অথবা আপনার অর্ডার সম্পর্কে জানান…'
                  : isPlatformAdmin
                    ? 'ওয়ার্কস্পেস অ্যাডমিনদের জন্য নোটিশের খসড়া তৈরি করতে বলুন…'
                    : 'প্রশ্ন করুন, প্রতিবেদন চান অথবা ঘোষণার খসড়া তৈরি করুন…'
              }
              aria-label="মসজিদ সহকারীকে বার্তা পাঠান"
              disabled={busy}
              className="assistant-widget-textarea"
            />
            <button type="button" className="assistant-widget-tool" aria-label="সংযুক্তি" title="সংযুক্তি">
              <FontAwesomeIcon icon={faPaperclip} />
            </button>
            <button type="button" className="assistant-widget-tool" aria-label="ইমোজি" title="ইমোজি">
              <FontAwesomeIcon icon={faFaceSmile} />
            </button>
            <button
              type="button"
              onClick={toggleVoiceInput}
              disabled={busy}
              aria-label={voiceInputActive ? 'ভয়েস ইনপুট বন্ধ করুন' : 'ভয়েস ইনপুট চালু করুন'}
              aria-pressed={voiceInputActive}
              title={voiceInputActive ? 'ভয়েস ইনপুট বন্ধ করুন' : 'বাংলায় বলুন'}
              className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl text-white disabled:cursor-not-allowed disabled:opacity-50 ${
                voiceInputActive ? 'bg-rose-600 hover:bg-rose-700' : 'bg-slate-600 hover:bg-slate-700'
              }`}
            >
              <FontAwesomeIcon icon={voiceInputActive ? faStop : faMicrophone} />
            </button>
            <button
              type="submit"
              disabled={busy || !input.trim()}
              aria-label="বার্তা পাঠান"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-emerald-600 text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              <FontAwesomeIcon icon={faPaperPlane} />
            </button>
            </div>
          </form>
        </section>
      )}
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded={false}
          aria-label="মসজিদ সহকারী খুলুন"
          className="assistant-widget-launcher"
        >
          <span className="assistant-widget-launcher-image">
            <Image
              src={supportImageUrl}
              alt=""
              width={56}
              height={56}
              unoptimized
              className="h-full w-full object-contain"
            />
          </span>
        </button>
      )}
    </div>
  );
}

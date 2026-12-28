import axios from 'axios';
import { getAccessToken, type UserProfile } from '@/features/auth/auth-store';

export const http = axios.create({
  baseURL: '/api/v1',
  timeout: 45000,
});

http.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token) {
    config.headers = config.headers ?? {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
  code?: string;
}

export interface RoomMember {
  id: number;
  name: string;
  bankName?: string | null;
  accountNumber?: string | null;
  accountHolder?: string | null;
  kakaopayLink?: string | null;
  isHost: boolean;
}

export interface ExpenseItem {
  id?: number;
  name: string;
  amount: number;
  isAlcohol: boolean;
  participantIds: number[];
}

export interface Expense {
  id: number;
  payerMemberId: number;
  payerMemberName: string;
  title: string;
  totalAmount: number;
  currency: string;
  exchangeRate: number;
  krwAmount: number;
  source: 'MANUAL' | 'AI_RECEIPT' | 'AI_TEXT' | string;
  receiptMemo?: string | null;
  receiptImageData?: string | null;
  spentAt: string;
  items: ExpenseItem[];
}

export interface MemberBalance {
  memberId: number;
  memberName: string;
  paidAmount: number;
  owedAmount: number;
  netAmount: number;
}

export interface TransferInstruction {
  fromMemberId: number;
  fromMemberName: string;
  toMemberId: number;
  toMemberName: string;
  exactAmount: number;
  roundedAmount: number;
  truncatedRemainder: number;
  toBankName?: string | null;
  toAccountNumber?: string | null;
  toAccountHolder?: string | null;
  toKakaopayLink?: string | null;
  completed: boolean;
}

export interface SettlementSummary {
  totalSpentKrw: number;
  roundingUnit: number;
  totalTruncatedRemainder: number;
  balances: MemberBalance[];
  transfers: TransferInstruction[];
}

export interface MyRoomSummary {
  code: string;
  name: string;
  memberCount: number;
  totalSpentKrw: number;
  createdAt: string;
}

export interface RoomDetail {
  id: number;
  code: string;
  name: string;
  baseCurrency: string;
  roundingUnit: number;
  remainderMode: string;
  isOwner: boolean;
  createdAt: string;
  members: RoomMember[];
  expenses: Expense[];
  settlement: SettlementSummary;
}

export interface ParsedExpense {
  title: string;
  payerMemberId: number;
  payerMemberName: string;
  totalAmount: number;
  currency: string;
  exchangeRate: number;
  krwAmount: number;
  source: string;
  receiptMemo?: string | null;
  items: ExpenseItem[];
}

export interface AiParseResponse {
  usedGemini: boolean;
  summary: string;
  expenses: ParsedExpense[];
}

export interface UpsertExpensePayload {
  payerMemberId: number;
  title: string;
  totalAmount: number;
  currency: string;
  exchangeRate?: number;
  source?: string;
  receiptMemo?: string | null;
  receiptImageData?: string | null;
  items: {
    name: string;
    amount: number;
    isAlcohol: boolean;
    participantIds: number[];
  }[];
}

export const CURRENCY_META: Record<string, { label: string; symbol: string; defaultFx: number }> = {
  KRW: { label: '원 (KRW)', symbol: '₩', defaultFx: 1 },
  JPY: { label: '엔 (JPY)', symbol: '¥', defaultFx: 9.35 },
  USD: { label: '달러 (USD)', symbol: '$', defaultFx: 1430 },
  EUR: { label: '유로 (EUR)', symbol: '€', defaultFx: 1520 },
  THB: { label: '바트 (THB)', symbol: '฿', defaultFx: 42 },
};

export const authApi = {
  getKakaoAuthorizeUrl: async (redirectUri: string) => {
    const res = await http.get<ApiResponse<{ configured: boolean; url: string }>>('/auth/kakao/authorize-url', {
      params: { redirectUri },
    });
    return res.data.data;
  },
  kakaoLogin: async (code: string, redirectUri: string) => {
    const res = await http.post<ApiResponse<{ accessToken: string; user: UserProfile }>>('/auth/kakao/login', {
      code,
      redirectUri,
    });
    return res.data.data;
  },
  devLogin: async (nickname: string) => {
    const res = await http.post<ApiResponse<{ accessToken: string; user: UserProfile }>>('/auth/dev-login', {
      nickname,
    });
    return res.data.data;
  },
  getMe: async () => {
    const res = await http.get<ApiResponse<UserProfile>>('/auth/me');
    return res.data.data;
  },
  updateMyBank: async (payload: {
    nickname?: string;
    defaultBankName?: string;
    defaultAccountNumber?: string;
    defaultAccountHolder?: string;
    defaultKakaopayLink?: string;
  }) => {
    const res = await http.patch<ApiResponse<UserProfile>>('/auth/me/bank', payload);
    return res.data.data;
  },
};

export const roomApi = {
  getMyRooms: async () => {
    const res = await http.get<ApiResponse<MyRoomSummary[]>>('/rooms/mine');
    return res.data.data;
  },
  deleteRoom: async (code: string) => {
    await http.delete(`/rooms/${code}`);
  },
  createRoom: async (payload: {
    name: string;
    roundingUnit?: number;
    members: { name: string; bankName?: string; accountNumber?: string; accountHolder?: string; isHost?: boolean }[];
  }) => {
    const res = await http.post<ApiResponse<RoomDetail>>('/rooms', payload);
    return res.data.data;
  },
  createSampleRoom: async () => {
    const res = await http.post<ApiResponse<RoomDetail>>('/rooms/sample');
    return res.data.data;
  },
  getRoom: async (code: string) => {
    const res = await http.get<ApiResponse<RoomDetail>>(`/rooms/${code}`);
    return res.data.data;
  },
  updateSettings: async (code: string, payload: { name?: string; roundingUnit?: number; remainderMode?: string }) => {
    const res = await http.patch<ApiResponse<RoomDetail>>(`/rooms/${code}/settings`, payload);
    return res.data.data;
  },
  addMember: async (
    code: string,
    payload: {
      name: string;
      bankName?: string;
      accountNumber?: string;
      accountHolder?: string;
      kakaopayLink?: string;
    }
  ) => {
    const res = await http.post<ApiResponse<RoomDetail>>(`/rooms/${code}/members`, payload);
    return res.data.data;
  },
  updateMember: async (
    code: string,
    memberId: number,
    payload: {
      name: string;
      bankName?: string;
      accountNumber?: string;
      accountHolder?: string;
      kakaopayLink?: string;
    }
  ) => {
    const res = await http.patch<ApiResponse<RoomDetail>>(`/rooms/${code}/members/${memberId}`, payload);
    return res.data.data;
  },
  deleteMember: async (code: string, memberId: number) => {
    const res = await http.delete<ApiResponse<RoomDetail>>(`/rooms/${code}/members/${memberId}`);
    return res.data.data;
  },
  createExpense: async (code: string, payload: UpsertExpensePayload) => {
    const res = await http.post<ApiResponse<RoomDetail>>(`/rooms/${code}/expenses`, payload);
    return res.data.data;
  },
  batchCreateExpenses: async (code: string, expenses: UpsertExpensePayload[]) => {
    const res = await http.post<ApiResponse<RoomDetail>>(`/rooms/${code}/expenses/batch`, { expenses });
    return res.data.data;
  },
  updateExpense: async (code: string, expenseId: number, payload: UpsertExpensePayload) => {
    const res = await http.put<ApiResponse<RoomDetail>>(`/rooms/${code}/expenses/${expenseId}`, payload);
    return res.data.data;
  },
  deleteExpense: async (code: string, expenseId: number) => {
    const res = await http.delete<ApiResponse<RoomDetail>>(`/rooms/${code}/expenses/${expenseId}`);
    return res.data.data;
  },
  toggleTransfer: async (code: string, fromMemberId: number, toMemberId: number, completed: boolean) => {
    const res = await http.post<ApiResponse<RoomDetail>>(`/rooms/${code}/transfers/toggle`, {
      fromMemberId,
      toMemberId,
      completed,
    });
    return res.data.data;
  },
  scanReceipt: async (code: string, imageBase64: string, mimeType: string, note: string) => {
    const res = await http.post<ApiResponse<AiParseResponse>>(`/rooms/${code}/ai/scan-receipt`, {
      imageBase64,
      mimeType,
      note,
    });
    return res.data.data;
  },
  parseText: async (code: string, text: string) => {
    const res = await http.post<ApiResponse<AiParseResponse>>(`/rooms/${code}/ai/parse-text`, { text });
    return res.data.data;
  },
  editExpenseByText: async (
    code: string,
    payload: {
      instruction: string;
      title: string;
      payerMemberId: number;
      items: { name: string; amount: number; isAlcohol: boolean; participantIds: number[] }[];
    }
  ) => {
    const res = await http.post<ApiResponse<AiParseResponse>>(`/rooms/${code}/ai/edit-expense`, payload);
    return res.data.data;
  },
};

export interface RecentRoomItem {
  code: string;
  name: string;
  memberCount: number;
  totalSpentKrw: number;
  visitedAt: string;
}

const RECENT_ROOMS_KEY = 'dapnaepay_recent_rooms_v1';

export function getRecentRooms(): RecentRoomItem[] {
  try {
    const raw = localStorage.getItem(RECENT_ROOMS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveRecentRoom(room: RoomDetail) {
  try {
    const current = getRecentRooms().filter((r) => r.code !== room.code);
    const next: RecentRoomItem[] = [
      {
        code: room.code,
        name: room.name,
        memberCount: room.members.length,
        totalSpentKrw: room.settlement.totalSpentKrw,
        visitedAt: new Date().toISOString(),
      },
      ...current,
    ].slice(0, 8);
    localStorage.setItem(RECENT_ROOMS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export function removeRecentRoom(code: string) {
  try {
    const next = getRecentRooms().filter((r) => r.code !== code);
    localStorage.setItem(RECENT_ROOMS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export function formatKrw(amount: number): string {
  return `${Math.round(amount).toLocaleString('ko-KR')}원`;
}

export function calculatePerMemberOwed(
  items: { amount: number; participantIds: number[] }[],
  members: RoomMember[]
): Map<number, number> {
  const exactMap = new Map<number, number>();
  members.forEach((m) => exactMap.set(m.id, 0));
  let total = 0;

  for (const item of items) {
    const amt = Number(item.amount) || 0;
    total += amt;
    const pIds = item.participantIds.length > 0 ? item.participantIds : members.map((m) => m.id);
    if (pIds.length === 0) continue;
    const share = amt / pIds.length;
    pIds.forEach((pid) => {
      exactMap.set(pid, (exactMap.get(pid) ?? 0) + share);
    });
  }

  const floored = new Map<number, number>();
  const remainders = new Map<number, number>();
  let sumFloored = 0;

  for (const m of members) {
    const exact = exactMap.get(m.id) ?? 0;
    let fl = Math.floor(exact);
    let frac = exact - fl;
    if (frac >= 0.9999) {
      fl += 1;
      frac = 0;
    } else if (frac <= 0.0001) {
      frac = 0;
    }
    floored.set(m.id, fl);
    remainders.set(m.id, frac);
    sumFloored += fl;
  }

  const leftover = Math.round(total) - sumFloored;
  if (leftover > 0 && members.length > 0) {
    const sorted = [...members].sort((a, b) => (remainders.get(b.id) ?? 0) - (remainders.get(a.id) ?? 0));
    for (let i = 0; i < leftover; i++) {
      const id = sorted[i % sorted.length].id;
      floored.set(id, (floored.get(id) ?? 0) + 1);
    }
  }
  return floored;
}

export const KOREAN_BANKS = [
  '토스뱅크',
  '카카오뱅크',
  'KB국민은행',
  '신한은행',
  '우리은행',
  '하나은행',
  'NH농협은행',
  'IBK기업은행',
  '케이뱅크',
  '새마을금고',
  '우체국',
  '신협',
  '부산은행',
  'iM뱅크',
  'SC제일은행',
];

export function normalizeKoreanBank(raw?: string | null): string {
  if (!raw) return '';
  const t = raw.trim();
  if (!t) return '';
  if (/토스/i.test(t)) return '토스뱅크';
  if (/카카오|카뱅/i.test(t)) return '카카오뱅크';
  if (/국민|kb/i.test(t)) return 'KB국민은행';
  if (/신한/i.test(t)) return '신한은행';
  if (/우리/i.test(t)) return '우리은행';
  if (/하나/i.test(t)) return '하나은행';
  if (/농협|nh/i.test(t)) return 'NH농협은행';
  if (/기업|ibk/i.test(t)) return 'IBK기업은행';
  if (/케이|kbank/i.test(t)) return '케이뱅크';
  if (/새마을/i.test(t)) return '새마을금고';
  if (/우체국/i.test(t)) return '우체국';
  if (/신협/i.test(t)) return '신협';
  if (/부산/i.test(t)) return '부산은행';
  if (/대구|im/i.test(t)) return 'iM뱅크';
  return t;
}

export function buildTossSendUrl(bankName: string, accountNumber: string, amount: number): string {
  const bank = normalizeKoreanBank(bankName);
  const cleanAccount = accountNumber.replace(/[^0-9]/g, '');
  const safeAmount = Math.max(0, Math.round(amount));
  return `supertoss://send?amount=${safeAmount}&bank=${encodeURIComponent(bank)}&accountNo=${cleanAccount}&origin=qr`;
}

export function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
}

export async function compressImageToBase64(file: File, maxDim = 1280): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('이미지를 읽지 못했습니다.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('이미지 디코딩에 실패했습니다.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ base64: String(reader.result), mimeType: file.type || 'image/jpeg' });
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        resolve({ base64: dataUrl, mimeType: 'image/jpeg' });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

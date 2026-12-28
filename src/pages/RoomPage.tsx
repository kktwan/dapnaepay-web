import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ScanLine,
  Wand2,
  Plus,
  Link2,
  Copy,
  Check,
  CheckCircle2,
  ReceiptText,
  Users,
  Wallet,
  Trash2,
  ChevronDown,
  ChevronUp,
  Wine,
  ArrowRight,
  Building2,
  Share2,
  Home,
  Image as ImageIcon,
  ArrowUpRight,
  ShieldCheck,
} from 'lucide-react';
import { Button, Badge, Card, ConfirmDialog, Modal, useToast } from '@/core/ui/primitives';
import {
  buildTossSendUrl,
  calculatePerMemberOwed,
  CURRENCY_META,
  formatKrw,
  isMobileDevice,
  roomApi,
  saveRecentRoom,
  type Expense,
  type RoomDetail,
  type RoomMember,
} from '@/features/api/client';
import { ReceiptScanModal } from '@/features/expense/ReceiptScanModal';
import { AiTextExpenseModal } from '@/features/expense/AiTextExpenseModal';
import { ManualExpenseModal } from '@/features/expense/ManualExpenseModal';
import { MemberModal } from '@/features/member/MemberModal';

type MobileTab = 'expenses' | 'settlement' | 'members';

export function RoomPage() {
  const { code = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [mobileTab, setMobileTab] = useState<MobileTab>('expenses');
  const [scanOpen, setScanOpen] = useState(false);
  const [aiTextOpen, setAiTextOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<RoomMember | null>(null);
  const [expandedExpenses, setExpandedExpenses] = useState<Record<number, boolean>>({});
  const [expandedMemberId, setExpandedMemberId] = useState<number | null>(null);
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [viewingReceipt, setViewingReceipt] = useState<{ title: string; image: string } | null>(null);
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    onConfirm: () => void;
  }>({ open: false, title: '', description: '', onConfirm: () => {} });

  const { data: room, isLoading, isError } = useQuery({
    queryKey: ['room', code],
    queryFn: () => roomApi.getRoom(code),
    enabled: Boolean(code),
  });

  const updateRoomCache = useCallback(
    (updated: RoomDetail) => {
      queryClient.setQueryData(['room', code], updated);
      saveRecentRoom(updated);
    },
    [code, queryClient]
  );

  useEffect(() => {
    if (room) saveRecentRoom(room);
  }, [room]);

  // Real-time SSE sync across devices (minimal dependency [code] to prevent reconnect loops)
  const refetchRef = useRef<() => void>(() => {});
  refetchRef.current = () => {
    queryClient.invalidateQueries({ queryKey: ['room', code] });
  };

  useEffect(() => {
    if (!code) return;
    const es = new EventSource(`/api/v1/rooms/${code}/sse`);
    es.addEventListener('room-updated', () => {
      refetchRef.current();
    });
    return () => {
      es.close();
    };
  }, [code]);

  const memberNameMap = useMemo(() => {
    const map = new Map<number, string>();
    room?.members.forEach((m) => map.set(m.id, m.name));
    return map;
  }, [room]);

  const expensesWithRound = useMemo(() => {
    if (!room) return [];
    const chronological = [...room.expenses].sort((a, b) => {
      const ta = new Date(a.spentAt).getTime();
      const tb = new Date(b.spentAt).getTime();
      if (ta !== tb) return ta - tb;
      return a.id - b.id;
    });
    const numbered = chronological.map((exp, idx) => ({
      expense: exp,
      round: idx + 1,
    }));
    return sortOrder === 'asc' ? numbered : [...numbered].reverse();
  }, [room, sortOrder]);

  const formatSpentTime = (iso: string) => {
    try {
      const d = new Date(iso);
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      const hh = String(d.getHours()).padStart(2, '0');
      const mi = String(d.getMinutes()).padStart(2, '0');
      return `${mm}/${dd} ${hh}:${mi}`;
    } catch {
      return '';
    }
  };

  const handleCopyRoomLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast('정산방 링크를 복사했어요! 단톡방에 붙여넣기 하세요.', 'success');
    } catch {
      toast('링크 복사에 실패했습니다.', 'error');
    }
  };

  const handleCopyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast(`${label} 복사 완료!`, 'success');
    } catch {
      toast('복사에 실패했습니다.', 'error');
    }
  };

  const handleRoundingChange = async (unit: number) => {
    if (!room || room.roundingUnit === unit) return;
    // Optimistic update for instant UI feedback
    queryClient.setQueryData<RoomDetail>(['room', code], (old) =>
      old ? { ...old, roundingUnit: unit } : old
    );
    try {
      const updated = await roomApi.updateSettings(code, { roundingUnit: unit });
      updateRoomCache(updated);
      toast(unit === 1 ? '1원 단위로 정확히 계산합니다.' : `${unit}원 미만 절삭으로 변경했습니다.`, 'info');
    } catch {
      queryClient.invalidateQueries({ queryKey: ['room', code] });
      toast('절삭 설정 변경에 실패했습니다.', 'error');
    }
  };

  const handleToggleTransfer = async (fromId: number, toId: number, nextCompleted: boolean) => {
    try {
      const updated = await roomApi.toggleTransfer(code, fromId, toId, nextCompleted);
      updateRoomCache(updated);
      toast(nextCompleted ? '송금 완료로 표시했어요!' : '송금 대기로 되돌렸어요.', 'success');
    } catch {
      toast('송금 상태 변경에 실패했습니다.', 'error');
    }
  };

  const handleDeleteExpense = (expense: Expense) => {
    setConfirmState({
      open: true,
      title: '지출 내역을 삭제할까요?',
      description: `"${expense.title}" (${formatKrw(expense.krwAmount)}) 내역이 삭제되고 정산표가 즉시 다시 계산됩니다.`,
      onConfirm: async () => {
        setConfirmState((prev) => ({ ...prev, open: false }));
        try {
          const updated = await roomApi.deleteExpense(code, expense.id);
          updateRoomCache(updated);
          toast('지출 내역을 삭제했습니다.', 'success');
        } catch {
          toast('지출 삭제에 실패했습니다.', 'error');
        }
      },
    });
  };

  const handleDeleteMember = (member: RoomMember) => {
    setConfirmState({
      open: true,
      title: `${member.name}님을 방에서 제거할까요?`,
      description: '해당 참여자가 결제한 지출도 함께 정리될 수 있습니다.',
      onConfirm: async () => {
        setConfirmState((prev) => ({ ...prev, open: false }));
        try {
          const updated = await roomApi.deleteMember(code, member.id);
          updateRoomCache(updated);
          toast(`${member.name}님을 제거했습니다.`, 'success');
        } catch {
          toast('최소 1명의 참여자가 필요하거나 삭제할 수 없습니다.', 'error');
        }
      },
    });
  };

  const handleTossSend = async (bankName: string, accountNumber: string, amount: number, recipientName: string) => {
    const url = buildTossSendUrl(bankName, accountNumber, amount);
    if (isMobileDevice()) {
      window.location.href = url;
      toast(`${recipientName}님에게 ${formatKrw(amount)} 토스 송금을 여는 중...`, 'info');
    } else {
      await handleCopyText(`${bankName} ${accountNumber}`.trim(), `${recipientName}님 계좌`);
      toast('토스 원탭 송금은 모바일에서 바로 열려요! PC에서는 계좌를 복사해 뒀어요.', 'info');
    }
  };

  const handleCopyKakaoSummary = async () => {
    if (!room) return;
    const { settlement } = room;
    const chronological = [...room.expenses].sort((a, b) => {
      const ta = new Date(a.spentAt).getTime();
      const tb = new Date(b.spentAt).getTime();
      return ta !== tb ? ta - tb : a.id - b.id;
    });
    const lines: string[] = [
      `💸 [${room.name}] 답내페이 정산 요약`,
      `총 지출: ${formatKrw(settlement.totalSpentKrw)} (${room.members.length}명)`,
      settlement.roundingUnit > 1 ? `※ ${settlement.roundingUnit}원 단위 절삭 적용` : '※ 1원 단위 정확 정산',
    ];
    if (chronological.length > 0) {
      lines.push('', '🧾 지출 내역');
      chronological.forEach((e, idx) => {
        lines.push(`• ${idx + 1}차 ${e.title} : ${formatKrw(e.krwAmount)} (${e.payerMemberName} 결제)`);
      });
    }
    lines.push('', '📌 송금 안내 (최소 송금)');
    if (settlement.transfers.length === 0) {
      lines.push('• 정산할 송금 내역이 없습니다! 🎉');
    } else {
      for (const t of settlement.transfers) {
        const status = t.completed ? '✅ 완료' : '⏳ 대기';
        const acct = t.toAccountNumber
          ? ` (${[t.toBankName, t.toAccountNumber, t.toAccountHolder].filter(Boolean).join(' ')})`
          : '';
        lines.push(`• ${t.fromMemberName} → ${t.toMemberName} : ${formatKrw(t.roundedAmount)} [${status}]${acct}`);
      }
    }
    lines.push('', `🔗 상세 내역 & 송금 체크: ${window.location.href}`);
    await handleCopyText(lines.join('\n'), '카톡 정산 요약');
  };

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="text-sm font-medium text-slate-500">정산방을 불러오는 중...</div>
      </div>
    );
  }

  if (isError || !room) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-50 p-4 text-center">
        <div className="text-lg font-bold text-slate-900">정산방을 찾을 수 없습니다.</div>
        <p className="text-sm text-slate-500">링크가 올바른지 확인하거나 새 정산방을 만들어 보세요.</p>
        <Button onClick={() => navigate('/')}>
          <Home className="h-4 w-4" /> 홈으로 돌아가기
        </Button>
      </div>
    );
  }

  const isOwner = room.isOwner;
  const completedCount = room.settlement.transfers.filter((t) => t.completed).length;
  const totalTransfers = room.settlement.transfers.length;

  return (
    <div className="min-h-screen bg-[#FAFAFA] pb-24 lg:pb-12">
      {/* Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-zinc-900 text-white hover:bg-zinc-800 cursor-pointer focus:outline-none"
              title="답내페이 홈"
            >
              <ReceiptText className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-sm sm:text-[15px] font-bold tracking-tight text-zinc-950">{room.name}</h1>
                <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-medium text-zinc-600">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  LIVE
                </span>
              </div>
              <div className="text-[11px] tabular-nums text-zinc-500">
                총 {formatKrw(room.settlement.totalSpentKrw)} · {room.members.length}명
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={handleCopyRoomLink}>
              <Link2 className="h-3.5 w-3.5 text-zinc-500" />
              <span className="hidden sm:inline">링크 공유</span>
            </Button>
            {isOwner && (
              <Button
                variant="default"
                size="sm"
                onClick={() => {
                  setEditingExpense(null);
                  setManualOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>지출 추가</span>
              </Button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl px-4 py-5">
        {/* Guest Read-Only Settlement Banner */}
        {!isOwner && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-emerald-200/80 bg-emerald-50/70 px-4 py-2.5 text-xs text-emerald-900">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>
                <strong>정산 참여 모드</strong> · 영수증 확인, 토스 송금, 송금 완료 체크만 가능해요. (지출·계좌 수정은 방장 전용)
              </span>
            </div>
          </div>
        )}

        {/* Desktop Member Strip */}
        <div className="mb-5 hidden lg:flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-500 mr-1">참여자</span>
            {room.members.map((m) => (
              <button
                key={m.id}
                type="button"
                disabled={!isOwner}
                onClick={() => {
                  if (!isOwner) return;
                  setEditingMember(m);
                  setMemberModalOpen(true);
                }}
                className={`inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-800 transition-colors ${
                  isOwner ? 'hover:border-slate-400 hover:bg-white cursor-pointer' : 'cursor-default'
                }`}
                title={isOwner ? '클릭해 계좌 정보 수정' : undefined}
              >
                {m.isHost && <span className="text-[10px] font-bold text-violet-600">방장</span>}
                <span>{m.name}</span>
                {m.accountNumber && <Building2 className="h-3 w-3 text-emerald-600" />}
              </button>
            ))}
          </div>
          {isOwner && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setEditingMember(null);
                setMemberModalOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" /> 참여자 추가
            </Button>
          )}
        </div>

        <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
          {/* LEFT COLUMN: Expenses */}
          <section
            className={`lg:col-span-7 space-y-4 ${mobileTab === 'expenses' ? 'block' : 'hidden lg:block'}`}
          >
            {/* AI Action Strip (Calm Monochrome shadcn Cards — Host Only) */}
            {isOwner && (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setScanOpen(true)}
                  className="group flex items-center gap-3 rounded-2xl border border-zinc-200/90 bg-white p-3.5 text-left hover:border-zinc-400 hover:bg-zinc-50/50 transition-all cursor-pointer focus:outline-none shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-900 text-white group-hover:scale-[1.03] transition-transform">
                    <ScanLine className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold text-zinc-950">영수증 AI 스캔</div>
                    <div className="mt-0.5 truncate text-[11px] text-zinc-500">사진으로 메뉴·주류 자동 분리</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setAiTextOpen(true)}
                  className="group flex items-center gap-3 rounded-2xl border border-zinc-200/90 bg-white p-3.5 text-left hover:border-zinc-400 hover:bg-zinc-50/50 transition-all cursor-pointer focus:outline-none shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-900 group-hover:scale-[1.03] transition-transform">
                    <Wand2 className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold text-zinc-950">AI 자연어 입력</div>
                    <div className="mt-0.5 truncate text-[11px] text-zinc-500">말로 1차·2차·차등 한 번에</div>
                  </div>
                </button>
              </div>
            )}

            {/* Expense List Header */}
            <div className="flex items-center justify-between pt-1">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-slate-900">
                  지출 내역 <span className="ml-1 text-slate-400 font-medium">{room.expenses.length}건</span>
                </h2>
                {room.expenses.length > 1 && (
                  <div className="inline-flex rounded-lg bg-slate-200/70 p-0.5 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setSortOrder('asc')}
                      className={`rounded-md px-2 py-0.5 cursor-pointer transition-colors ${
                        sortOrder === 'asc' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
                      }`}
                    >
                      1차부터
                    </button>
                    <button
                      type="button"
                      onClick={() => setSortOrder('desc')}
                      className={`rounded-md px-2 py-0.5 cursor-pointer transition-colors ${
                        sortOrder === 'desc' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
                      }`}
                    >
                      최신순
                    </button>
                  </div>
                )}
              </div>
              {isOwner && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingExpense(null);
                    setManualOpen(true);
                  }}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  + 금액 직접 입력
                </button>
              )}
            </div>

            {room.expenses.length === 0 ? (
              <Card className="p-8 text-center">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-zinc-100 text-zinc-400">
                  <ReceiptText className="h-5 w-5" />
                </div>
                <div className="mt-3 text-sm font-semibold text-zinc-900">아직 등록된 지출이 없어요</div>
                <p className="mt-1 text-xs text-zinc-500">
                  위에서 영수증을 찍거나, 자연어로 편하게 입력해 첫 지출을 추가해 보세요!
                </p>
              </Card>
            ) : (
              <div className="space-y-3">
                {expensesWithRound.map(({ expense: exp, round }) => {
                  const isExpanded = Boolean(expandedExpenses[exp.id]);
                  const hasSplitDiff =
                    exp.items.length > 1 ||
                    (exp.items[0] && exp.items[0].participantIds.length < room.members.length);

                  // Compute per-member subtotal for this specific expense (matches backend exact calculator)
                  const expenseMemberOwed = calculatePerMemberOwed(exp.items, room.members);

                  const metaTags: string[] = [formatSpentTime(exp.spentAt), `${exp.payerMemberName} 결제`];
                  if (exp.source === 'AI_RECEIPT') metaTags.push('AI 영수증');
                  else if (exp.source === 'AI_TEXT') metaTags.push('AI 입력');
                  if (hasSplitDiff) metaTags.push('차등');

                  return (
                    <Card
                      key={exp.id}
                      className="overflow-hidden border-slate-200/80 transition-all hover:border-slate-300"
                    >
                      <div className="p-4 sm:p-5">
                        {/* Clean Header Row (Click card header to edit when host) */}
                        <div
                          onClick={() => {
                            if (!isOwner) return;
                            setEditingExpense(exp);
                            setManualOpen(true);
                          }}
                          className={`flex items-start justify-between gap-3 ${
                            isOwner ? 'cursor-pointer group' : ''
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="inline-flex h-5 items-center rounded-md bg-zinc-900 px-1.5 text-[11px] font-bold text-white tabular-nums shrink-0">
                                {round}차
                              </span>
                              <h3 className="truncate text-[15px] font-bold tracking-tight text-zinc-950 group-hover:underline underline-offset-4 decoration-zinc-300">
                                {exp.title}
                              </h3>
                              {exp.currency !== 'KRW' && (
                                <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 text-[11px] font-medium text-zinc-600 tabular-nums shrink-0">
                                  {CURRENCY_META[exp.currency]?.symbol || exp.currency}{' '}
                                  {Number(exp.totalAmount).toLocaleString()}
                                </span>
                              )}
                            </div>

                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-zinc-400">
                              {metaTags.map((tag, i) => (
                                <span key={i} className="inline-flex items-center gap-1.5">
                                  {i > 0 && <span className="text-zinc-300">·</span>}
                                  <span
                                    className={
                                      i === 1
                                        ? 'font-medium text-zinc-600'
                                        : tag === 'AI 영수증' || tag === 'AI 입력'
                                          ? 'font-medium text-zinc-800'
                                          : ''
                                    }
                                  >
                                    {tag}
                                  </span>
                                </span>
                              ))}
                            </div>

                            {exp.receiptMemo && (
                              <p className="mt-2 rounded-lg bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-600 leading-snug">
                                {exp.receiptMemo}
                              </p>
                            )}
                          </div>

                          <div className="text-right shrink-0">
                            <div className="text-base sm:text-lg font-extrabold tracking-tight tabular-nums text-zinc-950">
                              {formatKrw(exp.krwAmount)}
                            </div>
                            <div className="mt-1.5 flex items-center justify-end gap-1">
                              {exp.receiptImageData && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setViewingReceipt({ title: exp.title, image: exp.receiptImageData! });
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer focus:outline-none"
                                  title="영수증 원본 보기"
                                >
                                  <ImageIcon className="h-3 w-3 text-zinc-500" /> 영수증
                                </button>
                              )}
                              {isOwner && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteExpense(exp);
                                  }}
                                  className="rounded-lg p-1.5 text-zinc-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer focus:outline-none"
                                  title="삭제"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Expandable Receipt Breakdown */}
                        <div className="mt-3.5 pt-3 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedExpenses((prev) => ({ ...prev, [exp.id]: !prev[exp.id] }))
                            }
                            className="flex w-full items-center justify-between rounded-lg py-0.5 text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer focus:outline-none"
                          >
                            <span>분담 상세 · {exp.items.length}개 항목</span>
                            <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                              {isExpanded ? '접기' : '펼치기'}
                              {isExpanded ? (
                                <ChevronUp className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5" />
                              )}
                            </span>
                          </button>

                          {isExpanded && (
                            <div className="mt-2.5 overflow-hidden rounded-xl border border-slate-100 bg-slate-50/60">
                              <div className="divide-y divide-slate-100">
                                {exp.items.map((item, idx) => {
                                  const pIds =
                                    item.participantIds.length > 0
                                      ? item.participantIds
                                      : room.members.map((m) => m.id);
                                  const excludedNames = room.members
                                    .filter((m) => !pIds.includes(m.id))
                                    .map((m) => m.name);
                                  const perPerson = Math.round(item.amount / pIds.length);
                                  const isAll = excludedNames.length === 0;

                                  return (
                                    <div
                                      key={item.id ?? idx}
                                      className="flex items-center justify-between gap-3 bg-white/80 px-3.5 py-2.5"
                                    >
                                      <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-1.5">
                                          <span className="truncate text-xs font-semibold text-slate-800">
                                            {item.name}
                                          </span>
                                          {item.isAlcohol && (
                                            <span className="inline-flex items-center gap-0.5 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 shrink-0">
                                              <Wine className="h-2.5 w-2.5" /> 주류
                                            </span>
                                          )}
                                        </div>
                                        <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px]">
                                          {isAll ? (
                                            <span className="text-slate-400">전원 ({pIds.length}명)</span>
                                          ) : excludedNames.length <= 2 ? (
                                            <span className="font-medium text-rose-500">
                                              {excludedNames.join(', ')} 제외 · {pIds.length}명
                                            </span>
                                          ) : (
                                            <span className="font-medium text-slate-600">
                                              {pIds.map((id) => memberNameMap.get(id) || '?').join(', ')}
                                            </span>
                                          )}
                                        </div>
                                      </div>

                                      <div className="text-right shrink-0">
                                        <div className="text-xs font-bold tabular-nums text-slate-900">
                                          {formatKrw(item.amount)}
                                        </div>
                                        <div className="text-[10px] tabular-nums text-slate-400">
                                          인당 {formatKrw(perPerson)}
                                        </div>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>

                              {/* Per-expense Member Subtotal Strip */}
                              <div className="border-t border-slate-200/70 bg-slate-50 px-3.5 py-2.5">
                                <div className="mb-1.5 text-[10px] font-semibold text-slate-400">
                                  이 지출 인별 부담액 (1원 단위 정확 합산)
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                  {room.members.map((m) => {
                                    const owed = expenseMemberOwed.get(m.id) ?? 0;
                                    return (
                                      <span
                                        key={m.id}
                                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200/80 bg-white px-2 py-1 text-[11px] tabular-nums"
                                      >
                                        <span className="font-medium text-slate-600">{m.name}</span>
                                        <span className="font-bold text-slate-900">{formatKrw(owed)}</span>
                                      </span>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </section>

          {/* RIGHT COLUMN: Minimum Cash Flow Settlement */}
          <section
            className={`lg:col-span-5 space-y-4 lg:sticky lg:top-20 ${
              mobileTab === 'settlement' ? 'block' : 'hidden lg:block'
            }`}
          >
            <Card className="overflow-hidden border-zinc-200/80">
              {/* Calm Fintech Header + Progress Bar */}
              <div className="border-b border-zinc-100 bg-white px-5 pt-5 pb-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-[15px] font-bold tracking-tight text-zinc-950">정산표</h2>
                      {totalTransfers > 0 && (
                        <span
                          className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-medium ${
                            completedCount === totalTransfers
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-zinc-100 text-zinc-600'
                          }`}
                        >
                          {completedCount}/{totalTransfers} 완료
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-zinc-500">최소 송금 횟수로 자동 합산됐어요</p>
                  </div>

                  {/* Compact Rounding Pills (Host can toggle; guest sees read-only badge) */}
                  {isOwner ? (
                    <div className="inline-flex rounded-lg bg-zinc-100 p-0.5">
                      {[
                        { unit: 100, label: '100원' },
                        { unit: 10, label: '10원' },
                        { unit: 1, label: '1원' },
                      ].map((opt) => (
                        <button
                          key={opt.unit}
                          type="button"
                          onClick={() => handleRoundingChange(opt.unit)}
                          className={`rounded-md px-2 py-1 text-[11px] font-medium transition-all cursor-pointer focus:outline-none ${
                            room.roundingUnit === opt.unit
                              ? 'bg-white text-zinc-950 shadow-2xs font-semibold'
                              : 'text-zinc-500 hover:text-zinc-800'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <Badge variant="outline">
                      {room.roundingUnit > 1 ? `${room.roundingUnit}원 절삭` : '1원 정확히'}
                    </Badge>
                  )}
                </div>

                {totalTransfers > 0 && (
                  <div className="h-1 w-full overflow-hidden rounded-full bg-zinc-100">
                    <div
                      className="h-full rounded-full bg-zinc-900 transition-all duration-300"
                      style={{ width: `${Math.round((completedCount / totalTransfers) * 100)}%` }}
                    />
                  </div>
                )}

                {room.settlement.totalTruncatedRemainder > 0 && (
                  <p className="text-[11px] text-zinc-400">
                    {room.roundingUnit}원 미만 절삭 자투리{' '}
                    <span className="font-medium text-zinc-600">
                      {formatKrw(room.settlement.totalTruncatedRemainder)}
                    </span>
                    은 받는 분 부담
                  </p>
                )}
              </div>

              {/* Clean Single-Level Divide-Y Transfer Rows */}
              <div className="bg-white">
                {room.settlement.transfers.length === 0 ? (
                  <div className="p-8 text-center">
                    <div className="text-sm font-semibold text-zinc-700">송금할 금액이 없어요 🎉</div>
                    <p className="mt-1 text-xs text-zinc-500">지출을 추가하면 자동으로 계산됩니다.</p>
                  </div>
                ) : (
                  <div className="divide-y divide-zinc-100">
                    {room.settlement.transfers.map((t) => {
                      const key = `${t.fromMemberId}-${t.toMemberId}`;
                      const hasAccount = Boolean(t.toAccountNumber);
                      return (
                        <div
                          key={key}
                          className={`px-5 py-4 transition-colors ${
                            t.completed ? 'bg-zinc-50/70' : 'bg-white'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-xs font-bold text-zinc-700">
                                {t.fromMemberName.slice(0, 1)}
                              </span>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 text-[14px] font-semibold text-zinc-950">
                                  <span>{t.fromMemberName}</span>
                                  <ArrowRight className="h-3.5 w-3.5 text-zinc-400" />
                                  <span>{t.toMemberName}</span>
                                </div>
                                {hasAccount ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleCopyText(
                                        `${t.toBankName || ''} ${t.toAccountNumber}`.trim(),
                                        `${t.toMemberName}님 계좌`
                                      )
                                    }
                                    className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-zinc-800 cursor-pointer focus:outline-none"
                                  >
                                    <span>
                                      {t.toBankName} {t.toAccountNumber}
                                    </span>
                                    <Copy className="h-3 w-3" />
                                  </button>
                                ) : isOwner ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const target = room.members.find((m) => m.id === t.toMemberId) || null;
                                      setEditingMember(target);
                                      setMemberModalOpen(true);
                                    }}
                                    className="mt-0.5 text-[11px] font-medium text-zinc-500 underline underline-offset-2 hover:text-zinc-900 cursor-pointer focus:outline-none"
                                  >
                                    {t.toMemberName}님 계좌 등록하기
                                  </button>
                                ) : (
                                  <span className="mt-0.5 block text-[11px] text-zinc-400">
                                    계좌 미등록 (방장에게 문의)
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <div
                                className={`text-[17px] font-bold tracking-tight tabular-nums ${
                                  t.completed ? 'text-zinc-400 line-through' : 'text-zinc-950'
                                }`}
                              >
                                {formatKrw(t.roundedAmount)}
                              </div>
                              {t.truncatedRemainder > 0 && (
                                <div className="text-[10px] tabular-nums text-zinc-400">
                                  원금 {formatKrw(t.exactAmount)}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="mt-3 flex items-center gap-2 pl-10">
                            {!t.completed && hasAccount && t.toBankName && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleTossSend(
                                    t.toBankName!,
                                    t.toAccountNumber!,
                                    t.roundedAmount,
                                    t.toMemberName
                                  )
                                }
                                className="flex-1 inline-flex h-8 items-center justify-center gap-1 rounded-lg bg-[#E8F3FF] px-3 text-xs font-semibold text-[#1B64DA] hover:bg-[#D5E8FF] transition-colors cursor-pointer focus:outline-none"
                              >
                                토스로 송금 <ArrowUpRight className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {!t.completed && t.toKakaopayLink && (
                              <a
                                href={t.toKakaopayLink}
                                target="_blank"
                                rel="noreferrer"
                                className="flex-1 inline-flex h-8 items-center justify-center gap-1 rounded-lg bg-[#FEF3C7] px-3 text-xs font-semibold text-[#92400E] hover:bg-[#FDE68A] transition-colors"
                              >
                                카카오페이 <ArrowUpRight className="h-3.5 w-3.5" />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => handleToggleTransfer(t.fromMemberId, t.toMemberId, !t.completed)}
                              className={`inline-flex h-8 items-center justify-center gap-1 rounded-lg px-3 text-xs font-medium transition-colors cursor-pointer focus:outline-none ${
                                t.completed
                                  ? 'w-full bg-emerald-50 text-emerald-700 border border-emerald-200/80 hover:bg-emerald-100/70'
                                  : hasAccount && t.toBankName
                                    ? 'border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                                    : 'w-full bg-zinc-900 text-white hover:bg-zinc-800'
                              }`}
                            >
                              {t.completed ? (
                                <>
                                  <CheckCircle2 className="h-3.5 w-3.5" /> 송금 완료
                                </>
                              ) : (
                                <>
                                  <Check className="h-3.5 w-3.5" /> 송금 체크
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Calm Footer Action */}
                <div className="border-t border-zinc-100 bg-zinc-50/60 p-3.5">
                  <Button variant="outline" className="w-full h-9 rounded-xl bg-white" onClick={handleCopyKakaoSummary}>
                    <Share2 className="h-3.5 w-3.5 text-zinc-500" /> 카톡 정산 요약 복사
                  </Button>
                </div>
              </div>
            </Card>

            {/* Per-member Breakdown (Clickable Personal Receipt Accordion) */}
            <Card className="p-5 space-y-3 border-slate-200/80">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-bold text-slate-800">참여자별 정산 계산서</h3>
                  <p className="text-[11px] text-slate-400">이름을 눌러 차수별 계산 근거를 확인하세요</p>
                </div>
                {room.roundingUnit > 1 && (
                  <span className="text-[11px] text-slate-400">{room.roundingUnit}원 절삭</span>
                )}
              </div>
              <div className="space-y-2">
                {room.settlement.balances.map((b) => {
                  const roundedNet = room.settlement.transfers.reduce((acc, t) => {
                    if (t.toMemberId === b.memberId) return acc + t.roundedAmount;
                    if (t.fromMemberId === b.memberId) return acc - t.roundedAmount;
                    return acc;
                  }, 0);
                  const displayNet = room.roundingUnit > 1 ? roundedNet : b.netAmount;
                  const isOpen = expandedMemberId === b.memberId;

                  const chronological = [...room.expenses].sort((a, bExp) => {
                    const ta = new Date(a.spentAt).getTime();
                    const tb = new Date(bExp.spentAt).getTime();
                    return ta !== tb ? ta - tb : a.id - bExp.id;
                  });

                  return (
                    <div
                      key={b.memberId}
                      className="overflow-hidden rounded-xl border border-slate-100 bg-slate-50/80 transition-all"
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedMemberId(isOpen ? null : b.memberId)}
                        className="flex w-full items-center justify-between px-3 py-2.5 text-left hover:bg-slate-100/70 transition-colors cursor-pointer focus:outline-none"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white border border-slate-200 text-xs font-bold text-slate-700">
                            {b.memberName.slice(0, 1)}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1 text-xs font-bold text-slate-900">
                              <span>{b.memberName}</span>
                              {isOpen ? (
                                <ChevronUp className="h-3 w-3 text-slate-400" />
                              ) : (
                                <ChevronDown className="h-3 w-3 text-slate-400" />
                              )}
                            </div>
                            <div className="text-[11px] text-slate-400 tabular-nums">
                              결제 {formatKrw(b.paidAmount)} · 부담 {formatKrw(b.owedAmount)}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold tabular-nums ${
                            displayNet > 0
                              ? 'bg-emerald-50 text-emerald-700'
                              : displayNet < 0
                                ? 'bg-rose-50 text-rose-600'
                                : 'bg-slate-100 text-slate-400'
                          }`}
                        >
                          {displayNet > 0
                            ? `+${formatKrw(displayNet)} 받음`
                            : displayNet < 0
                              ? `${formatKrw(Math.abs(displayNet))} 보냄`
                              : '0원'}
                        </span>
                      </button>

                      {isOpen && (
                        <div className="border-t border-slate-200/70 bg-white px-3.5 py-3 space-y-2 text-xs">
                          <div className="space-y-1.5">
                            {chronological.map((exp, idx) => {
                              const owedMap = calculatePerMemberOwed(exp.items, room.members);
                              const myOwed = owedMap.get(b.memberId) ?? 0;
                              const isMyPay = exp.payerMemberId === b.memberId;
                              return (
                                <div key={exp.id} className="flex items-center justify-between gap-2 text-[11px]">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 shrink-0">
                                      {idx + 1}차
                                    </span>
                                    <span className="truncate font-medium text-slate-700">{exp.title}</span>
                                    {isMyPay && (
                                      <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 shrink-0">
                                        직접 결제
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-right tabular-nums shrink-0">
                                    <span className="text-slate-600">부담 {formatKrw(myOwed)}</span>
                                    {isMyPay && (
                                      <span className="ml-1.5 font-semibold text-emerald-600">
                                        (결제 -{formatKrw(exp.krwAmount)})
                                      </span>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          <div className="border-t border-dashed border-slate-200 pt-2 space-y-1 text-[11px] tabular-nums">
                            <div className="flex justify-between text-slate-500">
                              <span>전체 부담액 합계</span>
                              <span className="font-semibold text-slate-800">{formatKrw(b.owedAmount)}</span>
                            </div>
                            <div className="flex justify-between text-slate-500">
                              <span>먼저 결제한 금액 (자동 상계)</span>
                              <span className="font-semibold text-emerald-600">-{formatKrw(b.paidAmount)}</span>
                            </div>
                            <div className="flex justify-between pt-1 border-t border-slate-100 text-xs font-bold">
                              <span className="text-slate-900">
                                최종 정산 {room.roundingUnit > 1 ? `(${room.roundingUnit}원 절삭)` : ''}
                              </span>
                              <span
                                className={
                                  displayNet > 0
                                    ? 'text-emerald-600'
                                    : displayNet < 0
                                      ? 'text-rose-600'
                                      : 'text-slate-500'
                                }
                              >
                                {displayNet > 0
                                  ? `+${formatKrw(displayNet)} 받음`
                                  : displayNet < 0
                                    ? `${formatKrw(Math.abs(displayNet))} 보냄`
                                    : '0원'}
                              </span>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </Card>
          </section>

          {/* MOBILE ONLY: Members Tab */}
          <section className={`lg:hidden space-y-3 ${mobileTab === 'members' ? 'block' : 'hidden'}`}>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">참여자 및 계좌 ({room.members.length}명)</h2>
              {isOwner && (
                <Button
                  size="sm"
                  onClick={() => {
                    setEditingMember(null);
                    setMemberModalOpen(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" /> 추가
                </Button>
              )}
            </div>
            <div className="space-y-2.5">
              {room.members.map((m) => (
                <Card key={m.id} className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                      {m.name}
                      {m.isHost && <Badge variant="ai">방장</Badge>}
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      {m.accountNumber
                        ? `${m.bankName || ''} ${m.accountNumber} ${m.accountHolder ? `(${m.accountHolder})` : ''}`
                        : '계좌 정보 미등록'}
                    </div>
                  </div>
                  {isOwner && (
                    <div className="flex items-center gap-1">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setEditingMember(m);
                          setMemberModalOpen(true);
                        }}
                      >
                        계좌 설정
                      </Button>
                      {room.members.length > 1 && (
                        <Button variant="ghost" size="icon" onClick={() => handleDeleteMember(m)}>
                          <Trash2 className="h-4 w-4 text-slate-400 hover:text-rose-600" />
                        </Button>
                      )}
                    </div>
                  )}
                </Card>
              ))}
            </div>
          </section>
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed bottom-0 inset-x-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-md lg:hidden">
        <div className="grid grid-cols-3 h-16">
          {[
            { id: 'expenses' as MobileTab, label: '지출 내역', icon: ReceiptText },
            { id: 'settlement' as MobileTab, label: '정산표', icon: Wallet },
            { id: 'members' as MobileTab, label: '참여자', icon: Users },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = mobileTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMobileTab(tab.id)}
                className={`flex flex-col items-center justify-center gap-1 text-[11px] font-semibold cursor-pointer focus:outline-none ${
                  active ? 'text-zinc-950' : 'text-zinc-400'
                }`}
              >
                <Icon className="h-5 w-5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals */}
      <ReceiptScanModal
        open={scanOpen}
        onClose={() => setScanOpen(false)}
        roomCode={code}
        members={room.members}
        onSuccess={updateRoomCache}
      />

      <AiTextExpenseModal
        open={aiTextOpen}
        onClose={() => setAiTextOpen(false)}
        roomCode={code}
        members={room.members}
        onSuccess={updateRoomCache}
      />

      <ManualExpenseModal
        open={manualOpen}
        onClose={() => {
          setManualOpen(false);
          setEditingExpense(null);
        }}
        roomCode={code}
        members={room.members}
        editingExpense={editingExpense}
        onSuccess={updateRoomCache}
      />

      <MemberModal
        open={memberModalOpen}
        onClose={() => {
          setMemberModalOpen(false);
          setEditingMember(null);
        }}
        roomCode={code}
        editingMember={editingMember}
        onSuccess={updateRoomCache}
      />

      <Modal
        open={Boolean(viewingReceipt)}
        onClose={() => setViewingReceipt(null)}
        title={viewingReceipt ? `${viewingReceipt.title} · 원본 영수증` : '원본 영수증'}
        maxWidth="max-w-xl"
      >
        {viewingReceipt && (
          <div className="flex justify-center rounded-xl bg-slate-950/5 p-2">
            <img
              src={viewingReceipt.image}
              alt={viewingReceipt.title}
              className="max-h-[75vh] w-auto rounded-lg object-contain"
            />
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={confirmState.open}
        title={confirmState.title}
        description={confirmState.description}
        confirmText="삭제"
        destructive
        onConfirm={confirmState.onConfirm}
        onCancel={() => setConfirmState((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}

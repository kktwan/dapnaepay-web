import { useRef, useState } from 'react';
import { ScanLine, Sparkles, Upload, Wine, Loader2, Eye, EyeOff, Plus, Trash2, Wand2 } from 'lucide-react';
import { AmountInput, Button, Input, Modal, useToast } from '@/core/ui/primitives';
import {
  calculatePerMemberOwed,
  compressImageToBase64,
  formatKrw,
  roomApi,
  type ParsedExpense,
  type RoomDetail,
  type RoomMember,
} from '@/features/api/client';

export function ReceiptScanModal({
  open,
  onClose,
  roomCode,
  members,
  onSuccess,
}: {
  open: boolean;
  onClose: () => void;
  roomCode: string;
  members: RoomMember[];
  onSuccess: (updated: RoomDetail) => void;
}) {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>('image/jpeg');
  const [note, setNote] = useState('');
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showReceipt, setShowReceipt] = useState(false);
  const [aiInstruction, setAiInstruction] = useState('');
  const [aiEditing, setAiEditing] = useState(false);
  const [draft, setDraft] = useState<ParsedExpense | null>(null);
  const [aiSummary, setAiSummary] = useState('');

  const reset = () => {
    setPreviewUrl(null);
    setNote('');
    setDraft(null);
    setAiSummary('');
    setShowReceipt(false);
    setAiInstruction('');
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageToBase64(file, 1100);
      setPreviewUrl(compressed.base64);
      setMimeType(compressed.mimeType);
      setDraft(null);
    } catch {
      toast('이미지를 불러오지 못했습니다.', 'error');
    }
  };

  const handleScan = async () => {
    if (!previewUrl) {
      toast('먼저 영수증 사진을 선택해 주세요.', 'info');
      return;
    }
    setScanning(true);
    try {
      const res = await roomApi.scanReceipt(roomCode, previewUrl, mimeType, note);
      setAiSummary(res.summary);
      if (res.expenses.length > 0) {
        setDraft(res.expenses[0]);
      }
      toast(res.usedGemini ? 'AI가 영수증을 분석했습니다!' : '초안을 생성했습니다. 금액을 확인해 주세요.', 'success');
    } catch {
      toast('영수증 분석 중 오류가 발생했습니다.', 'error');
    } finally {
      setScanning(false);
    }
  };

  const toggleItemMember = (itemIdx: number, memberId: number) => {
    if (!draft) return;
    const nextItems = draft.items.map((it, idx) => {
      if (idx !== itemIdx) return it;
      const exists = it.participantIds.includes(memberId);
      const nextIds = exists
        ? it.participantIds.filter((id) => id !== memberId)
        : [...it.participantIds, memberId];
      return { ...it, participantIds: nextIds.length > 0 ? nextIds : [memberId] };
    });
    setDraft({ ...draft, items: nextItems });
  };

  const handleAiEditDraft = async () => {
    if (!draft || !aiInstruction.trim()) return;
    setAiEditing(true);
    try {
      const res = await roomApi.editExpenseByText(roomCode, {
        instruction: aiInstruction.trim(),
        title: draft.title,
        payerMemberId: draft.payerMemberId,
        items: draft.items.map((it) => ({
          name: it.name,
          amount: Number(it.amount) || 0,
          isAlcohol: it.isAlcohol,
          participantIds: it.participantIds,
        })),
      });
      if (res.expenses[0]) {
        setDraft(res.expenses[0]);
        setAiSummary(res.summary);
        setAiInstruction('');
        toast(res.summary || 'AI가 영수증 항목을 수정했습니다!', 'success');
      }
    } catch {
      toast('AI 수정에 실패했습니다.', 'error');
    } finally {
      setAiEditing(false);
    }
  };

  const handleSave = async () => {
    if (!draft) return;
    setSaving(true);
    try {
      const sum = draft.items.reduce((acc, it) => acc + (Number(it.amount) || 0), 0);
      const updated = await roomApi.createExpense(roomCode, {
        payerMemberId: draft.payerMemberId,
        title: draft.title || '영수증 지출',
        totalAmount: sum > 0 ? sum : draft.krwAmount,
        currency: 'KRW',
        exchangeRate: 1,
        source: 'AI_RECEIPT',
        receiptMemo: draft.receiptMemo || note || '영수증 AI 스캔',
        receiptImageData: previewUrl,
        items: draft.items.map((it) => ({
          name: it.name,
          amount: Number(it.amount) || 0,
          isAlcohol: it.isAlcohol,
          participantIds: it.participantIds,
        })),
      });
      toast('영수증 지출과 원본 사진이 저장되었습니다!', 'success');
      onSuccess(updated);
      handleClose();
    } catch {
      toast('지출 등록에 실패했습니다.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const draftSum = draft ? draft.items.reduce((acc, it) => acc + (Number(it.amount) || 0), 0) : 0;
  const liveMemberTotals = draft ? calculatePerMemberOwed(draft.items, members) : new Map<number, number>();

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="영수증 AI 스캔"
      description={draft ? aiSummary || '추출된 항목을 확인하고 등록해 주세요.' : '영수증 사진에서 메뉴와 주류를 자동 추출해요.'}
      maxWidth="max-w-2xl"
      headerAction={
        draft && previewUrl ? (
          <Button type="button" variant="outline" size="sm" onClick={() => setShowReceipt((v) => !v)}>
            {showReceipt ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {showReceipt ? '원본 접기' : '원본 영수증'}
          </Button>
        ) : undefined
      }
      footer={
        draft ? (
          <div className="flex items-center justify-between gap-3">
            <div className="text-xs text-zinc-500">
              합계 <span className="ml-1 text-sm font-bold tabular-nums text-zinc-950">{formatKrw(draftSum)}</span>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" onClick={() => setDraft(null)}>
                다시 스캔
              </Button>
              <Button onClick={handleSave} disabled={saving}>
                {saving ? '등록 중...' : '지출 등록'}
              </Button>
            </div>
          </div>
        ) : undefined
      }
    >
      <div className="space-y-4">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
        />

        {!draft ? (
          <>
            <div
              onClick={() => fileInputRef.current?.click()}
              className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-300 bg-zinc-50/70 p-7 text-center hover:border-zinc-500 hover:bg-zinc-100/60 transition-all cursor-pointer"
            >
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt="영수증 미리보기"
                  className="max-h-60 rounded-xl object-contain shadow-sm"
                />
              ) : (
                <>
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-zinc-900 text-white">
                    <ScanLine className="h-5 w-5" />
                  </div>
                  <div className="mt-3 text-sm font-semibold text-zinc-900">
                    영수증 사진 촬영 또는 앨범에서 선택
                  </div>
                  <p className="mt-1 text-xs text-zinc-500">한국어 · 일본어 · 영어 영수증 모두 지원해요</p>
                </>
              )}
            </div>

            {previewUrl && (
              <div className="flex justify-end">
                <Button variant="ghost" size="sm" onClick={() => fileInputRef.current?.click()}>
                  <Upload className="h-3.5 w-3.5" /> 다른 사진 고르기
                </Button>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-500">
                AI에게 전달할 메모 (선택)
              </label>
              <Input
                placeholder="예: 멤버A 결제, 멤버B이는 술 안 마심"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>

            <Button size="lg" className="w-full" onClick={handleScan} disabled={!previewUrl || scanning}>
              {scanning ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> AI가 영수증을 읽는 중...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" /> AI로 영수증 분석하기
                </>
              )}
            </Button>
          </>
        ) : (
          <div className="space-y-4">
            {showReceipt && previewUrl && (
              <div className="flex justify-center rounded-xl border border-zinc-200 bg-zinc-50 p-2.5">
                <img src={previewUrl} alt="영수증 원본" className="max-h-72 rounded-lg object-contain" />
              </div>
            )}

            {/* Monochrome AI Command Bar */}
            <div className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50/80 px-2.5 py-2">
              <Wand2 className="h-4 w-4 text-zinc-500 shrink-0 ml-1" />
              <input
                type="text"
                className="h-7 flex-1 bg-transparent text-[13px] text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
                placeholder='말로 바로 수정 (예: "멤버B이는 소롱포랑 술 빼줘", "결제자 멤버C로")'
                value={aiInstruction}
                onChange={(e) => setAiInstruction(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAiEditDraft();
                  }
                }}
              />
              <Button
                type="button"
                variant="default"
                size="sm"
                onClick={handleAiEditDraft}
                disabled={aiEditing || !aiInstruction.trim()}
              >
                {aiEditing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'AI 수정'}
              </Button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-500">가게 / 지출명</label>
                <Input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-500">결제자</label>
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {members.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setDraft({ ...draft, payerMemberId: m.id, payerMemberName: m.name })}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium border transition-colors cursor-pointer focus:outline-none ${
                        draft.payerMemberId === m.id
                          ? 'bg-zinc-900 text-white border-zinc-900'
                          : 'bg-white text-zinc-600 border-zinc-200 hover:bg-zinc-50'
                      }`}
                    >
                      {m.name}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              {/* Live Per-Member Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-3 py-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-medium text-zinc-400 mr-1">인별 부담</span>
                  {members.map((m) => (
                    <span
                      key={m.id}
                      className="inline-flex items-center gap-1 rounded-md bg-white border border-zinc-200/80 px-2 py-0.5 text-[11px] tabular-nums"
                    >
                      <span className="text-zinc-500">{m.name}</span>
                      <span className="font-semibold text-zinc-950">
                        {formatKrw(liveMemberTotals.get(m.id) ?? 0)}
                      </span>
                    </span>
                  ))}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 px-2 text-[11px]"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      items: [
                        ...draft.items,
                        { name: '', amount: 0, isAlcohol: false, participantIds: members.map((m) => m.id) },
                      ],
                    })
                  }
                >
                  <Plus className="h-3 w-3" /> 추가
                </Button>
              </div>

              {/* Clean Borderless-feel Table */}
              <div className="rounded-xl border border-zinc-200/90 bg-white divide-y divide-zinc-100 overflow-hidden">
                {draft.items.map((item, idx) => {
                  const pCount = item.participantIds.length || members.length;
                  const perPerson = pCount > 0 ? Math.round((Number(item.amount) || 0) / pCount) : 0;
                  return (
                    <div key={idx} className="px-3 py-2.5 hover:bg-zinc-50/60 transition-colors space-y-1.5">
                      <div className="flex items-center gap-2">
                        <span className="w-5 text-[11px] font-medium text-zinc-400 tabular-nums shrink-0">
                          {idx + 1}
                        </span>
                        <input
                          type="text"
                          className="h-8 flex-1 rounded-lg border border-transparent bg-transparent px-2 text-[13px] font-medium text-zinc-900 placeholder:text-zinc-400 hover:bg-zinc-100/70 focus:border-zinc-300 focus:bg-white focus:outline-none transition-colors"
                          placeholder="항목명"
                          value={item.name}
                          onChange={(e) => {
                            const next = [...draft.items];
                            next[idx] = { ...item, name: e.target.value };
                            setDraft({ ...draft, items: next });
                          }}
                        />
                        {item.isAlcohol && (
                          <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 shrink-0">
                            <Wine className="h-2.5 w-2.5" /> 주류
                          </span>
                        )}
                        <AmountInput
                          minimal
                          className="w-28 shrink-0"
                          value={item.amount}
                          onChange={(val) => {
                            const next = [...draft.items];
                            next[idx] = { ...item, amount: val };
                            setDraft({ ...draft, items: next });
                          }}
                        />
                        {draft.items.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setDraft({ ...draft, items: draft.items.filter((_, i) => i !== idx) })
                            }
                            className="rounded-md p-1 text-zinc-300 hover:bg-rose-50 hover:text-rose-600 cursor-pointer shrink-0 focus:outline-none"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 pl-7">
                        <div className="flex flex-wrap items-center gap-1">
                          {members.map((m) => {
                            const active = item.participantIds.includes(m.id);
                            return (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => toggleItemMember(idx, m.id)}
                                className={`inline-flex items-center gap-0.5 rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer focus:outline-none ${
                                  active
                                    ? 'bg-zinc-900 text-white'
                                    : 'bg-zinc-100 text-zinc-400 line-through hover:text-zinc-600'
                                }`}
                              >
                                {m.name}
                              </button>
                            );
                          })}
                        </div>
                        <span className="text-[11px] tabular-nums text-zinc-400">
                          인당 {formatKrw(perPerson)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

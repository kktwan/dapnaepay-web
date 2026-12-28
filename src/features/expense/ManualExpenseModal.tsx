import { useEffect, useState } from 'react';
import { Check, Plus, Trash2, Eye, EyeOff, Wine, Wand2, Loader2 } from 'lucide-react';
import { AmountInput, Button, Input, Modal, useToast } from '@/core/ui/primitives';
import {
  calculatePerMemberOwed,
  CURRENCY_META,
  formatKrw,
  roomApi,
  type Expense,
  type RoomDetail,
  type RoomMember,
} from '@/features/api/client';

const CURRENCY_PILLS: { code: string; label: string }[] = [
  { code: 'KRW', label: '₩ 원' },
  { code: 'JPY', label: '¥ 엔' },
  { code: 'USD', label: '$ 달러' },
  { code: 'EUR', label: '€ 유로' },
  { code: 'THB', label: '฿ 바트' },
];

export function ManualExpenseModal({
  open,
  onClose,
  roomCode,
  members,
  editingExpense,
  onSuccess,
}: {
  open: boolean;
  onClose: () => void;
  roomCode: string;
  members: RoomMember[];
  editingExpense?: Expense | null;
  onSuccess: (updated: RoomDetail) => void;
}) {
  const { toast } = useToast();

  const [title, setTitle] = useState('');
  const [totalAmount, setTotalAmount] = useState<number>(0);
  const [currency, setCurrency] = useState('KRW');
  const [exchangeRate, setExchangeRate] = useState('1');
  const [payerId, setPayerId] = useState<number>(members[0]?.id ?? 0);
  const [memo, setMemo] = useState('');
  const [splitMode, setSplitMode] = useState<'EQUAL' | 'CUSTOM'>('EQUAL');
  const [selectedIds, setSelectedIds] = useState<number[]>(members.map((m) => m.id));
  const [customItems, setCustomItems] = useState<
    { name: string; amount: number; isAlcohol: boolean; participantIds: number[] }[]
  >([]);
  const [showReceipt, setShowReceipt] = useState(false);
  const [aiInstruction, setAiInstruction] = useState('');
  const [aiEditing, setAiEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setShowReceipt(false);
    setAiInstruction('');
    const allIds = members.map((m) => m.id);
    if (editingExpense) {
      setTitle(editingExpense.title);
      setTotalAmount(Number(editingExpense.totalAmount) || 0);
      setCurrency(editingExpense.currency || 'KRW');
      setExchangeRate(String(editingExpense.exchangeRate || 1));
      setPayerId(editingExpense.payerMemberId);
      setMemo(editingExpense.receiptMemo || '');
      if (editingExpense.items.length > 1) {
        setSplitMode('CUSTOM');
        setCustomItems(
          editingExpense.items.map((it) => ({
            name: it.name,
            amount: Number(it.amount) || 0,
            isAlcohol: it.isAlcohol,
            participantIds: it.participantIds,
          }))
        );
      } else {
        setSplitMode('EQUAL');
        setSelectedIds(editingExpense.items[0]?.participantIds ?? allIds);
        setCustomItems([
          {
            name: editingExpense.items[0]?.name || editingExpense.title,
            amount: Number(editingExpense.krwAmount) || 0,
            isAlcohol: false,
            participantIds: editingExpense.items[0]?.participantIds ?? allIds,
          },
        ]);
      }
    } else {
      setTitle('');
      setTotalAmount(0);
      setCurrency('KRW');
      setExchangeRate('1');
      setPayerId(members[0]?.id ?? 0);
      setMemo('');
      setSplitMode('EQUAL');
      setSelectedIds(allIds);
      setCustomItems([
        { name: '식사 / 기본', amount: 0, isAlcohol: false, participantIds: allIds },
        { name: '주류', amount: 0, isAlcohol: true, participantIds: allIds },
      ]);
    }
  }, [open, editingExpense, members]);

  const numericFx = Number(exchangeRate) || 1;
  const krwPreview = Math.round(totalAmount * numericFx);
  const customSum = customItems.reduce((acc, it) => acc + (Number(it.amount) || 0), 0);
  const liveCustomTotals = calculatePerMemberOwed(customItems, members);

  const handleCurrencyChange = (nextCurrency: string) => {
    const nextFx = CURRENCY_META[nextCurrency]?.defaultFx ?? 1;
    if (totalAmount > 0 && nextCurrency !== currency) {
      const currentKrw = totalAmount * numericFx;
      const converted =
        nextCurrency === 'USD' || nextCurrency === 'EUR'
          ? Math.round((currentKrw / nextFx) * 100) / 100
          : Math.round(currentKrw / nextFx);
      setTotalAmount(converted);
    }
    setCurrency(nextCurrency);
    setExchangeRate(String(nextFx));
  };

  const toggleEqualMember = (id: number) => {
    setSelectedIds((prev) => {
      const exists = prev.includes(id);
      const next = exists ? prev.filter((x) => x !== id) : [...prev, id];
      return next.length > 0 ? next : [id];
    });
  };

  const handleAiEdit = async () => {
    if (!aiInstruction.trim()) {
      toast('수정할 내용을 자연어로 입력해 주세요.', 'info');
      return;
    }
    const currentItems =
      splitMode === 'CUSTOM'
        ? customItems
        : [
            {
              name: title.trim() || '전체',
              amount: krwPreview,
              isAlcohol: false,
              participantIds: selectedIds,
            },
          ];

    setAiEditing(true);
    try {
      const res = await roomApi.editExpenseByText(roomCode, {
        instruction: aiInstruction.trim(),
        title: title.trim(),
        payerMemberId: payerId,
        items: currentItems,
      });
      const updated = res.expenses[0];
      if (updated) {
        setTitle(updated.title);
        setPayerId(updated.payerMemberId);
        if (res.summary) setMemo(res.summary);
        if (updated.items.length > 1 || splitMode === 'CUSTOM') {
          setSplitMode('CUSTOM');
          setCustomItems(
            updated.items.map((it) => ({
              name: it.name,
              amount: Number(it.amount) || 0,
              isAlcohol: it.isAlcohol,
              participantIds: it.participantIds,
            }))
          );
        } else if (updated.items.length === 1) {
          setTotalAmount(Number(updated.items[0].amount) || 0);
          setSelectedIds(updated.items[0].participantIds);
        }
        setAiInstruction('');
        toast(res.summary || 'AI가 수정 내용을 반영했습니다!', 'success');
      }
    } catch {
      toast('AI 수정에 실패했습니다. 잠시 후 다시 시도해 주세요.', 'error');
    } finally {
      setAiEditing(false);
    }
  };

  const handleSubmit = async () => {
    if (!title.trim()) {
      toast('지출 제목을 입력해 주세요.', 'info');
      return;
    }

    const itemsPayload =
      splitMode === 'EQUAL'
        ? [
            {
              name: title.trim(),
              amount: krwPreview,
              isAlcohol: false,
              participantIds: selectedIds,
            },
          ]
        : customItems
            .filter((it) => (Number(it.amount) || 0) > 0)
            .map((it) => ({
              name: it.name.trim() || '항목',
              amount: Number(it.amount) || 0,
              isAlcohol: it.isAlcohol,
              participantIds: it.participantIds.length > 0 ? it.participantIds : members.map((m) => m.id),
            }));

    const finalTotal =
      splitMode === 'EQUAL'
        ? totalAmount
        : itemsPayload.reduce((acc, it) => acc + it.amount, 0);

    if (finalTotal <= 0) {
      toast('금액을 0보다 크게 입력해 주세요.', 'info');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        payerMemberId: payerId,
        title: title.trim(),
        totalAmount: splitMode === 'EQUAL' ? totalAmount : finalTotal,
        currency: splitMode === 'EQUAL' ? currency : 'KRW',
        exchangeRate: splitMode === 'EQUAL' ? numericFx : 1,
        source: editingExpense?.source || 'MANUAL',
        receiptMemo: memo.trim() || null,
        items: itemsPayload,
      };
      const updated = editingExpense
        ? await roomApi.updateExpense(roomCode, editingExpense.id, payload)
        : await roomApi.createExpense(roomCode, payload);
      toast(editingExpense ? '지출을 수정했습니다.' : '지출을 등록했습니다.', 'success');
      onSuccess(updated);
      onClose();
    } catch {
      toast('지출 저장에 실패했습니다.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const displayTotal = splitMode === 'EQUAL' ? krwPreview : customSum;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingExpense ? '지출 수정' : '지출 직접 입력'}
      description={editingExpense ? '항목을 직접 고치거나 AI에게 말로 수정해 보세요.' : '간편 N빵 또는 항목별 차등 정산을 등록해요.'}
      maxWidth="max-w-2xl"
      headerAction={
        editingExpense?.receiptImageData ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowReceipt((v) => !v)}
          >
            {showReceipt ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {showReceipt ? '영수증 접기' : '원본 영수증'}
          </Button>
        ) : undefined
      }
      footer={
        <div className="flex items-center justify-between gap-3">
          <div className="text-xs text-zinc-500">
            합계{' '}
            <span className="ml-1 text-sm font-bold tabular-nums text-zinc-950">
              {formatKrw(displayTotal)}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              취소
            </Button>
            <Button type="button" onClick={handleSubmit} disabled={saving}>
              {saving ? '저장 중...' : editingExpense ? '수정 완료' : '지출 등록'}
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {showReceipt && editingExpense?.receiptImageData && (
          <div className="flex justify-center rounded-xl border border-zinc-200 bg-zinc-50 p-2.5">
            <img
              src={editingExpense.receiptImageData}
              alt="원본 영수증"
              className="max-h-72 rounded-lg object-contain"
            />
          </div>
        )}

        {/* Sleek Monochrome AI Command Bar */}
        {editingExpense && (
          <div className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50/80 px-2.5 py-2">
            <Wand2 className="h-4 w-4 text-zinc-500 shrink-0 ml-1" />
            <input
              type="text"
              className="h-7 flex-1 bg-transparent text-[13px] text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
              placeholder='AI로 한 번에 수정 (예: "멤버B이는 소롱포 빼줘", "결제자 멤버A으로")'
              value={aiInstruction}
              onChange={(e) => setAiInstruction(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAiEdit();
                }
              }}
            />
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={handleAiEdit}
              disabled={aiEditing || !aiInstruction.trim()}
            >
              {aiEditing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'AI 적용'}
            </Button>
          </div>
        )}

        {/* Title & Payer */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-500">지출 내용</label>
            <Input
              placeholder="예: 1차 삼겹살, 카페, 택시비"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-500">결제한 사람</label>
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {members.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPayerId(m.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium border transition-all cursor-pointer focus:outline-none ${
                    payerId === m.id
                      ? 'bg-zinc-900 text-white border-zinc-900 shadow-2xs'
                      : 'bg-white text-zinc-600 border-zinc-200 hover:bg-zinc-50'
                  }`}
                >
                  {m.name}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Mode Segmented Control */}
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-zinc-100 p-1">
          <button
            type="button"
            onClick={() => setSplitMode('EQUAL')}
            className={`rounded-lg py-1.5 text-xs font-semibold transition-all cursor-pointer focus:outline-none ${
              splitMode === 'EQUAL' ? 'bg-white text-zinc-950 shadow-2xs' : 'text-zinc-500 hover:text-zinc-800'
            }`}
          >
            간편 N빵
          </button>
          <button
            type="button"
            onClick={() => setSplitMode('CUSTOM')}
            className={`rounded-lg py-1.5 text-xs font-semibold transition-all cursor-pointer focus:outline-none ${
              splitMode === 'CUSTOM' ? 'bg-white text-zinc-950 shadow-2xs' : 'text-zinc-500 hover:text-zinc-800'
            }`}
          >
            항목별 차등 정산 ({customItems.length})
          </button>
        </div>

        {splitMode === 'EQUAL' ? (
          <div className="space-y-4">
            {/* Currency Pill Bar (Zero native select!) */}
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-500">통화</label>
              <div className="flex flex-wrap gap-1.5">
                {CURRENCY_PILLS.map((c) => (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => handleCurrencyChange(c.code)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-medium border transition-colors cursor-pointer focus:outline-none ${
                      currency === c.code
                        ? 'border-zinc-900 bg-zinc-900 text-white'
                        : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-500">결제 금액</label>
              <AmountInput
                className="[&_input]:h-10 [&_input]:text-base"
                value={totalAmount || ''}
                suffix={CURRENCY_META[currency]?.symbol === '₩' ? '원' : CURRENCY_META[currency]?.symbol || ''}
                placeholder={currency === 'KRW' ? '60,000' : '45'}
                allowDecimal={currency === 'USD' || currency === 'EUR'}
                onChange={(val) => setTotalAmount(val)}
              />
            </div>

            {currency !== 'KRW' && (
              <div className="flex items-center justify-between rounded-xl border border-zinc-200/80 bg-zinc-50 px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-2">
                  <span className="text-zinc-500">환율 1 {currency} =</span>
                  <Input
                    type="number"
                    step="0.01"
                    className="h-7 w-24 text-right text-xs bg-white"
                    value={exchangeRate}
                    onChange={(e) => setExchangeRate(e.target.value)}
                  />
                  <span className="text-zinc-500">원</span>
                </div>
                <span className="font-bold tabular-nums text-zinc-900">≈ {formatKrw(krwPreview)}</span>
              </div>
            )}

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-medium text-zinc-500">
                  함께 나눌 사람 ({selectedIds.length}명)
                </label>
                {krwPreview > 0 && selectedIds.length > 0 && (
                  <span className="text-xs font-semibold tabular-nums text-zinc-900">
                    인당 약 {formatKrw(Math.round(krwPreview / selectedIds.length))}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {members.map((m) => {
                  const active = selectedIds.includes(m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => toggleEqualMember(m.id)}
                      className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium border transition-all cursor-pointer focus:outline-none ${
                        active
                          ? 'bg-zinc-900 text-white border-zinc-900'
                          : 'bg-white text-zinc-400 border-zinc-200 line-through hover:text-zinc-600'
                      }`}
                    >
                      {active && <Check className="h-3 w-3" />}
                      {m.name}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Clean Live Per-Member Strip */}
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
                      {formatKrw(liveCustomTotals.get(m.id) ?? 0)}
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
                  setCustomItems((prev) => [
                    ...prev,
                    { name: '', amount: 0, isAlcohol: false, participantIds: members.map((m) => m.id) },
                  ])
                }
              >
                <Plus className="h-3 w-3" /> 항목 추가
              </Button>
            </div>

            {/* Clean Notion/shadcn Borderless-feel Item Table */}
            <div className="rounded-xl border border-zinc-200/90 bg-white divide-y divide-zinc-100 overflow-hidden">
              {customItems.map((it, idx) => {
                const pCount = it.participantIds.length || members.length;
                const perPerson = pCount > 0 ? Math.round((Number(it.amount) || 0) / pCount) : 0;
                return (
                  <div key={idx} className="px-3 py-2.5 hover:bg-zinc-50/60 transition-colors space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="w-5 text-[11px] font-medium text-zinc-400 tabular-nums shrink-0">
                        {idx + 1}
                      </span>
                      <input
                        type="text"
                        className="h-8 flex-1 rounded-lg border border-transparent bg-transparent px-2 text-[13px] font-medium text-zinc-900 placeholder:text-zinc-400 hover:bg-zinc-100/70 focus:border-zinc-300 focus:bg-white focus:outline-none transition-colors"
                        placeholder="항목명 (예: 소롱포, 주류)"
                        value={it.name}
                        onChange={(e) => {
                          const next = [...customItems];
                          next[idx] = { ...it, name: e.target.value };
                          setCustomItems(next);
                        }}
                      />
                      {it.isAlcohol && (
                        <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 shrink-0">
                          <Wine className="h-2.5 w-2.5" /> 주류
                        </span>
                      )}
                      <AmountInput
                        minimal
                        className="w-28 shrink-0"
                        value={it.amount || ''}
                        placeholder="0"
                        onChange={(val) => {
                          const next = [...customItems];
                          next[idx] = { ...it, amount: val };
                          setCustomItems(next);
                        }}
                      />
                      {customItems.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setCustomItems((prev) => prev.filter((_, i) => i !== idx))}
                          className="rounded-md p-1 text-zinc-300 hover:bg-rose-50 hover:text-rose-600 cursor-pointer shrink-0 focus:outline-none"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pl-7">
                      <div className="flex flex-wrap items-center gap-1">
                        {members.map((m) => {
                          const active = it.participantIds.includes(m.id);
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => {
                                const next = [...customItems];
                                const exists = it.participantIds.includes(m.id);
                                const ids = exists
                                  ? it.participantIds.filter((x) => x !== m.id)
                                  : [...it.participantIds, m.id];
                                next[idx] = { ...it, participantIds: ids.length > 0 ? ids : [m.id] };
                                setCustomItems(next);
                              }}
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
        )}

        <div>
          <label className="mb-1.5 block text-xs font-medium text-zinc-500">메모 (선택)</label>
          <Input placeholder="예: 2차부터 멤버C 합류" value={memo} onChange={(e) => setMemo(e.target.value)} />
        </div>
      </div>
    </Modal>
  );
}

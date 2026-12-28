import { useState } from 'react';
import { Sparkles, Loader2, Beer, Check, MessageSquareText } from 'lucide-react';
import { Button, Modal, Textarea, Badge, useToast } from '@/core/ui/primitives';
import {
  formatKrw,
  roomApi,
  type ParsedExpense,
  type RoomDetail,
  type RoomMember,
} from '@/features/api/client';

const SAMPLE_PROMPTS = [
  '1차 삼겹살 148,000원 멤버A 결제인데 멤버B이는 술 25,000원 빼줘. 2차 노래방 6만원 멤버C 결제인데 멤버D이는 1차만 하고 갔어.',
  '카페 24,000원 멤버B 결제 전원 N빵, 택시비 18,000원 멤버A 결제 (멤버A, 멤버C만 탑승)',
];

export function AiTextExpenseModal({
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
  const [text, setText] = useState('');
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [summary, setSummary] = useState('');
  const [parsedList, setParsedList] = useState<ParsedExpense[]>([]);

  const handleClose = () => {
    setParsedList([]);
    setSummary('');
    onClose();
  };

  const handleParse = async () => {
    if (!text.trim()) {
      toast('정산할 내용을 편하게 적어 주세요.', 'info');
      return;
    }
    setParsing(true);
    try {
      const res = await roomApi.parseText(roomCode, text.trim());
      setSummary(res.summary);
      setParsedList(res.expenses);
      toast(`${res.expenses.length}건의 지출로 정리했어요!`, 'success');
    } catch {
      toast('AI 분석에 실패했습니다.', 'error');
    } finally {
      setParsing(false);
    }
  };

  const toggleParticipant = (expIdx: number, itemIdx: number, memberId: number) => {
    setParsedList((prev) =>
      prev.map((exp, ei) => {
        if (ei !== expIdx) return exp;
        return {
          ...exp,
          items: exp.items.map((it, ii) => {
            if (ii !== itemIdx) return it;
            const exists = it.participantIds.includes(memberId);
            const next = exists
              ? it.participantIds.filter((id) => id !== memberId)
              : [...it.participantIds, memberId];
            return { ...it, participantIds: next.length > 0 ? next : [memberId] };
          }),
        };
      })
    );
  };

  const handleSaveAll = async () => {
    if (parsedList.length === 0) return;
    setSaving(true);
    try {
      const updated = await roomApi.batchCreateExpenses(
        roomCode,
        parsedList.map((exp) => ({
          payerMemberId: exp.payerMemberId,
          title: exp.title,
          totalAmount: exp.totalAmount,
          currency: exp.currency,
          exchangeRate: exp.exchangeRate,
          source: 'AI_TEXT',
          receiptMemo: exp.receiptMemo || 'AI 자연어 정산',
          items: exp.items.map((it) => ({
            name: it.name,
            amount: it.amount,
            isAlcohol: it.isAlcohol,
            participantIds: it.participantIds,
          })),
        }))
      );
      toast(`${parsedList.length}건의 지출이 한 번에 등록되었습니다!`, 'success');
      onSuccess(updated);
      setText('');
      handleClose();
    } catch {
      toast('지출 일괄 등록에 실패했습니다.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="AI 자연어 정산 입력"
      description="카톡 말투 그대로 적으면 1차·2차·중도합류·술 제외까지 자동으로 나눠줘요."
      maxWidth="max-w-xl"
    >
      <div className="space-y-4">
        {parsedList.length === 0 ? (
          <>
            <div>
              <Textarea
                rows={4}
                placeholder="예: 1차 삼겹살 148,000원 멤버A 결제인데 멤버B이는 술 25,000원 빼줘. 2차 노래방 6만원 멤버C 결제인데 멤버D이는 1차만 하고 갔어."
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-500">예시 문장 바로 채우기</div>
              <div className="flex flex-col gap-1.5">
                {SAMPLE_PROMPTS.map((sample, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setText(sample)}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-left text-xs text-slate-600 hover:border-violet-300 hover:bg-violet-50/40 transition-colors cursor-pointer"
                  >
                    <MessageSquareText className="mr-1.5 inline h-3.5 w-3.5 text-violet-500" />
                    {sample}
                  </button>
                ))}
              </div>
            </div>

            <Button variant="ai" size="lg" className="w-full" onClick={handleParse} disabled={parsing}>
              {parsing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> AI가 정산 규칙을 분석 중...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" /> AI로 자동 분류하기
                </>
              )}
            </Button>
          </>
        ) : (
          <div className="space-y-3.5">
            {summary && (
              <div className="rounded-xl border border-violet-200 bg-violet-50/70 px-3.5 py-2.5 text-xs text-violet-800">
                <Sparkles className="mr-1 inline h-3.5 w-3.5" />
                {summary}
              </div>
            )}

            <div className="space-y-3">
              {parsedList.map((exp, expIdx) => (
                <div key={expIdx} className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-slate-900">{exp.title}</div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        결제자: <span className="font-semibold text-slate-800">{exp.payerMemberName}</span>
                        {exp.receiptMemo ? ` · ${exp.receiptMemo}` : ''}
                      </div>
                    </div>
                    <div className="text-sm font-bold text-slate-900">{formatKrw(exp.krwAmount)}</div>
                  </div>

                  <div className="space-y-2">
                    {exp.items.map((item, itemIdx) => (
                      <div key={itemIdx} className="rounded-lg bg-slate-50 p-2.5 space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <div className="flex items-center gap-1.5 font-medium text-slate-800">
                            {item.name}
                            {item.isAlcohol && (
                              <Badge variant="amber">
                                <Beer className="h-3 w-3" /> 주류
                              </Badge>
                            )}
                          </div>
                          <span className="font-semibold text-slate-900">{formatKrw(item.amount)}</span>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {members.map((m) => {
                            const active = item.participantIds.includes(m.id);
                            return (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => toggleParticipant(expIdx, itemIdx, m.id)}
                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium border cursor-pointer ${
                                  active
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                    : 'bg-white text-slate-400 border-slate-200 line-through'
                                }`}
                              >
                                {active && <Check className="h-2.5 w-2.5" />}
                                {m.name}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex gap-2 pt-1">
              <Button variant="outline" className="flex-1" onClick={() => setParsedList([])}>
                다시 입력
              </Button>
              <Button variant="default" className="flex-1" onClick={handleSaveAll} disabled={saving}>
                {saving ? '등록 중...' : `${parsedList.length}건 한 번에 등록`}
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

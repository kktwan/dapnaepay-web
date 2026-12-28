import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { Button, Input, Modal, useToast } from '@/core/ui/primitives';
import { roomApi, type RoomDetail, type RoomMember } from '@/features/api/client';

const BANK_PRESETS: { name: string; short: string; color: string }[] = [
  { name: '토스뱅크', short: '토스', color: '#0064FF' },
  { name: '카카오뱅크', short: '카뱅', color: '#EAB308' },
  { name: 'KB국민은행', short: 'KB국민', color: '#D97706' },
  { name: '신한은행', short: '신한', color: '#2563EB' },
  { name: '우리은행', short: '우리', color: '#0284C7' },
  { name: '하나은행', short: '하나', color: '#0D9488' },
  { name: 'NH농협은행', short: 'NH농협', color: '#16A34A' },
  { name: 'IBK기업은행', short: 'IBK기업', color: '#1D4ED8' },
  { name: '케이뱅크', short: '케이', color: '#4F46E5' },
  { name: '새마을금고', short: '새마을', color: '#0EA5E9' },
  { name: '우체국', short: '우체국', color: '#DC2626' },
  { name: '신협', short: '신협', color: '#0369A1' },
];

export function MemberModal({
  open,
  onClose,
  roomCode,
  editingMember,
  onSuccess,
}: {
  open: boolean;
  onClose: () => void;
  roomCode: string;
  editingMember?: RoomMember | null;
  onSuccess: (updated: RoomDetail) => void;
}) {
  const { toast } = useToast();
  const [name, setName] = useState('');
  const [bankName, setBankName] = useState('');
  const [customBankMode, setCustomBankMode] = useState(false);
  const [accountNumber, setAccountNumber] = useState('');
  const [accountHolder, setAccountHolder] = useState('');
  const [kakaopayLink, setKakaopayLink] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingMember) {
      const b = editingMember.bankName || '';
      setName(editingMember.name);
      setBankName(b);
      setCustomBankMode(Boolean(b) && !BANK_PRESETS.some((p) => p.name === b));
      setAccountNumber(editingMember.accountNumber || '');
      setAccountHolder(editingMember.accountHolder || '');
      setKakaopayLink(editingMember.kakaopayLink || '');
    } else {
      setName('');
      setBankName('');
      setCustomBankMode(false);
      setAccountNumber('');
      setAccountHolder('');
      setKakaopayLink('');
    }
  }, [open, editingMember]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast('이름을 입력해 주세요.', 'info');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        bankName: bankName.trim() || undefined,
        accountNumber: accountNumber.trim() || undefined,
        accountHolder: accountHolder.trim() || undefined,
        kakaopayLink: kakaopayLink.trim() || undefined,
      };
      const updated = editingMember
        ? await roomApi.updateMember(roomCode, editingMember.id, payload)
        : await roomApi.addMember(roomCode, payload);
      toast(editingMember ? '참여자 · 송금 정보를 저장했습니다.' : '참여자를 추가했습니다.', 'success');
      onSuccess(updated);
      onClose();
    } catch {
      toast('저장에 실패했습니다.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingMember ? `${editingMember.name} 계좌 · 송금 설정` : '참여자 추가'}
      description="계좌를 등록해 두면 모바일에서 토스 원탭 송금이 바로 열려요."
      maxWidth="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">이름</label>
            <Input placeholder="예: 멤버A" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">예금주 (선택)</label>
            <Input
              placeholder="예: 멤버A"
              value={accountHolder}
              onChange={(e) => setAccountHolder(e.target.value)}
            />
          </div>
        </div>

        {/* Toss-style Bank Grid Picker (no ugly native datalist!) */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="text-xs font-semibold text-slate-700">은행 선택</label>
            <button
              type="button"
              onClick={() => {
                setCustomBankMode((v) => !v);
                if (!customBankMode) setBankName('');
              }}
              className="text-[11px] font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              {customBankMode ? '은행 목록에서 선택' : '직접 입력'}
            </button>
          </div>

          {customBankMode ? (
            <Input
              placeholder="은행명 직접 입력 (예: 부산은행, iM뱅크)"
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
            />
          ) : (
            <div className="grid grid-cols-3 gap-1.5">
              {BANK_PRESETS.map((bank) => {
                const selected = bankName === bank.name;
                return (
                  <button
                    key={bank.name}
                    type="button"
                    onClick={() => setBankName(selected ? '' : bank.name)}
                    className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium transition-all cursor-pointer ${
                      selected
                        ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: selected ? '#ffffff' : bank.color }}
                    />
                    <span className="truncate">{bank.short}</span>
                    {selected && <Check className="ml-auto h-3 w-3 shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">계좌번호</label>
          <Input
            placeholder="숫자만 입력해도 돼요 (예: 1000-1234-5678)"
            value={accountNumber}
            onChange={(e) => setAccountNumber(e.target.value)}
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            카카오페이 송금 링크 (선택)
          </label>
          <Input
            placeholder="https://qr.kakaopay.com/..."
            value={kakaopayLink}
            onChange={(e) => setKakaopayLink(e.target.value)}
          />
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="outline" onClick={onClose}>
            취소
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? '저장 중...' : '저장하기'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

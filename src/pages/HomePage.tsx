import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  Sparkles,
  ScanLine,
  Wand2,
  ArrowRight,
  Plus,
  X,
  Clock,
  Trash2,
  ReceiptText,
  ShieldCheck,
  LogOut,
  Crown,
} from 'lucide-react';
import { Button, Card, Input, Badge, ConfirmDialog, Modal, useToast } from '@/core/ui/primitives';
import {
  authApi,
  roomApi,
  getRecentRooms,
  removeRecentRoom,
  formatKrw,
  type MyRoomSummary,
  type RecentRoomItem,
} from '@/features/api/client';
import {
  clearStoredAuth,
  getAccessToken,
  getStoredUser,
  setStoredUser,
  type UserProfile,
} from '@/features/auth/auth-store';

export function HomePage() {
  const navigate = useNavigate();
  const { toast } = useToast();

  const [user, setUser] = useState<UserProfile | null>(() => getStoredUser());
  const [myRooms, setMyRooms] = useState<MyRoomSummary[]>([]);
  const [recentRooms, setRecentRooms] = useState<RecentRoomItem[]>(() => getRecentRooms());

  const [roomName, setRoomName] = useState('');
  const [memberInput, setMemberInput] = useState('');
  const [members, setMembers] = useState<string[]>(() =>
    user?.nickname ? [user.nickname] : ['멤버A', '멤버B']
  );
  const [roundingUnit, setRoundingUnit] = useState<number>(100);
  const [hostBank, setHostBank] = useState(user?.defaultBankName || '');
  const [hostAccount, setHostAccount] = useState(user?.defaultAccountNumber || '');
  const [loggingIn, setLoggingIn] = useState(false);
  const [creating, setCreating] = useState(false);
  const [creatingSample, setCreatingSample] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<MyRoomSummary | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [editNickname, setEditNickname] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) return;
    authApi
      .getMe()
      .then((profile) => {
        setUser(profile);
        setStoredUser(profile);
        setHostBank((prev) => prev || profile.defaultBankName || '');
        setHostAccount((prev) => prev || profile.defaultAccountNumber || '');
        setMembers((prev) => (prev.length === 0 ? [profile.nickname] : prev));
        return roomApi.getMyRooms();
      })
      .then((rooms) => setMyRooms(rooms))
      .catch(() => {
        clearStoredAuth();
        setUser(null);
      });
  }, []);

  // Deduplicate: hide rooms already listed in "내가 만든 정산방"
  const otherRecentRooms = useMemo(() => {
    const ownedCodes = new Set(myRooms.map((r) => r.code));
    return recentRooms.filter((r) => !ownedCodes.has(r.code));
  }, [myRooms, recentRooms]);

  const handleKakaoLogin = async () => {
    setLoggingIn(true);
    try {
      const redirectUri = `${window.location.origin}/oauth/callback/kakao`;
      const res = await authApi.getKakaoAuthorizeUrl(redirectUri);
      if (res.configured && res.url) {
        window.location.href = res.url;
      } else {
        toast('카카오 로그인 설정이 필요합니다.', 'error');
        setLoggingIn(false);
      }
    } catch {
      toast('카카오 로그인 연결에 실패했습니다.', 'error');
      setLoggingIn(false);
    }
  };

  const handleLogout = () => {
    clearStoredAuth();
    setUser(null);
    setMyRooms([]);
    toast('로그아웃되었습니다.', 'info');
  };

  const handleSaveNickname = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editNickname.trim()) return;
    setSavingProfile(true);
    try {
      const updated = await authApi.updateMyBank({ nickname: editNickname.trim() });
      setUser(updated);
      setStoredUser(updated);
      setMembers((prev) => (prev.length > 0 ? [updated.nickname, ...prev.slice(1)] : [updated.nickname]));
      setProfileOpen(false);
      toast(`이름을 "${updated.nickname}"(으)로 변경했어요!`, 'success');
    } catch {
      toast('이름 변경에 실패했습니다.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const addMemberChip = () => {
    const raw = memberInput.trim();
    if (!raw) return;
    const parts = raw
      .split(/[,，\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const next = [...members];
    for (const p of parts) {
      if (!next.includes(p)) next.push(p);
    }
    setMembers(next);
    setMemberInput('');
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      toast('방장 로그인이 필요합니다.', 'info');
      return;
    }
    const title = roomName.trim() || '오늘의 모임 정산';
    const finalMembers = members.length > 0 ? members : [user.nickname];
    setCreating(true);
    try {
      const room = await roomApi.createRoom({
        name: title,
        roundingUnit,
        members: finalMembers.map((name, idx) => ({
          name,
          isHost: idx === 0,
          bankName: idx === 0 ? hostBank.trim() || undefined : undefined,
          accountNumber: idx === 0 ? hostAccount.trim() || undefined : undefined,
          accountHolder: idx === 0 ? user.defaultAccountHolder || name : undefined,
        })),
      });
      toast('정산방이 만들어졌습니다! 링크를 단톡방에 공유해 보세요.', 'success');
      navigate(`/r/${room.code}`);
    } catch {
      toast('정산방 생성에 실패했습니다. 다시 로그인해 주세요.', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleCreateSample = async () => {
    setCreatingSample(true);
    try {
      const room = await roomApi.createSampleRoom();
      toast('샘플 정산방을 열었습니다!', 'success');
      navigate(`/r/${room.code}`);
    } catch {
      toast('샘플 방 생성에 실패했습니다.', 'error');
    } finally {
      setCreatingSample(false);
    }
  };

  const handleConfirmDeleteRoom = async () => {
    if (!deleteTarget) return;
    const code = deleteTarget.code;
    setDeleteTarget(null);
    try {
      await roomApi.deleteRoom(code);
      setMyRooms((prev) => prev.filter((r) => r.code !== code));
      removeRecentRoom(code);
      setRecentRooms(getRecentRooms());
      toast('정산방을 삭제했습니다.', 'success');
    } catch {
      toast('정산방 삭제에 실패했습니다.', 'error');
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFAFA]">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-zinc-900 text-white">
              <ReceiptText className="h-4 w-4" />
            </div>
            <span className="text-[15px] font-bold tracking-tight text-zinc-950">답내페이</span>
            <Badge variant="ai">AI</Badge>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={handleCreateSample} disabled={creatingSample}>
              <Sparkles className="h-3.5 w-3.5 text-zinc-500" />
              {creatingSample ? '여는 중...' : '샘플 방 체험'}
            </Button>
            {user && (
              <div className="flex items-center gap-1 rounded-full border border-zinc-200 bg-zinc-50 pl-2.5 pr-1 py-1">
                <button
                  type="button"
                  onClick={() => {
                    setEditNickname(user.nickname);
                    setProfileOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-800 hover:text-zinc-950 cursor-pointer focus:outline-none"
                  title="클릭해 내 이름 변경"
                >
                  <Crown className="h-3.5 w-3.5 text-amber-500" />
                  <span>{user.nickname}</span>
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="rounded-full p-1 text-zinc-400 hover:bg-zinc-200 hover:text-zinc-700 cursor-pointer focus:outline-none"
                  title="로그아웃"
                >
                  <LogOut className="h-3 w-3" />
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6 sm:py-12">
        <div className="grid gap-6 lg:grid-cols-12 lg:items-start lg:gap-8">
          {/* Action Column FIRST on mobile so Login / Create Room is immediately visible! */}
          <div className="order-1 lg:order-2 lg:col-span-7 space-y-5">
            {/* Compact Mobile Headline */}
            <div className="lg:hidden space-y-1.5">
              <h1 className="text-2xl font-bold tracking-tight text-zinc-950 leading-snug">
                영수증 찍고, 말 한 줄로 끝내는 모임 정산
              </h1>
              <p className="text-xs text-zinc-500">
                방장은 안전하게 관리하고, 친구는 링크로 비로그인 1초 송금해요.
              </p>
            </div>

            {!user ? (
              <Card className="p-5 sm:p-7 space-y-5">
                <div>
                  <div className="inline-flex items-center gap-1.5 rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-semibold text-zinc-700 mb-2">
                    <Crown className="h-3 w-3 text-amber-500" /> 방장 전용 시작하기
                  </div>
                  <h2 className="text-base sm:text-lg font-bold tracking-tight text-zinc-950">
                    정산방을 만들려면 방장 로그인이 필요해요
                  </h2>
                  <p className="mt-1 text-xs text-zinc-500 leading-relaxed">
                    방장 본인만 계좌와 지출을 수정할 수 있게 안전하게 보호해 드려요.
                    <br />
                    <strong className="text-zinc-800">링크를 받는 친구들은 로그인 없이</strong> 바로 토스 송금할 수 있습니다.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleKakaoLogin}
                  disabled={loggingIn}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#FEE500] text-sm font-bold text-[#191919] hover:bg-[#F5DC00] active:scale-[0.99] transition-all cursor-pointer shadow-xs focus:outline-none"
                >
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M12 3C6.48 3 2 6.48 2 10.77c0 2.75 1.83 5.16 4.59 6.53l-.95 3.49c-.08.3.26.54.52.37l4.15-2.75c.55.07 1.11.11 1.69.11 5.52 0 10-3.48 10-7.75S17.52 3 12 3z" />
                  </svg>
                  {loggingIn ? '로그인 연결 중...' : '카카오로 3초 방장 로그인'}
                </button>
              </Card>
            ) : (
              <>
                <Card className="p-5 sm:p-6">
                  <div className="mb-5 flex items-start justify-between gap-2">
                    <div>
                      <h2 className="text-base sm:text-lg font-bold tracking-tight text-zinc-950">새 정산방 만들기</h2>
                      <p className="mt-0.5 text-xs text-zinc-500">
                        계좌를 한 번 입력해 두면 다음 정산방부터 자동으로 채워져요.
                      </p>
                    </div>
                    <Badge variant="emerald">방장 인증됨</Badge>
                  </div>

                  <form onSubmit={handleCreateRoom} className="space-y-4">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-zinc-500">모임 · 여행 이름</label>
                      <Input
                        placeholder="예: 성수동 불금 모임, 오사카 3박 4일"
                        value={roomName}
                        onChange={(e) => setRoomName(e.target.value)}
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-zinc-500">
                        참여자 ({members.length}명)
                      </label>
                      <div className="flex gap-2">
                        <Input
                          placeholder="이름 입력 후 Enter (쉼표로 여러 명 가능)"
                          value={memberInput}
                          onChange={(e) => setMemberInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              addMemberChip();
                            }
                          }}
                        />
                        <Button type="button" variant="secondary" onClick={addMemberChip}>
                          <Plus className="h-4 w-4" /> 추가
                        </Button>
                      </div>
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {members.map((name, idx) => (
                          <span
                            key={name}
                            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs font-medium text-zinc-800"
                          >
                            {idx === 0 && <span className="text-[10px] font-bold text-zinc-500">방장</span>}
                            {name}
                            <button
                              type="button"
                              onClick={() => setMembers((prev) => prev.filter((m) => m !== name))}
                              className="ml-0.5 text-zinc-400 hover:text-zinc-700 cursor-pointer focus:outline-none"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-zinc-500">
                          방장 계좌 은행 (자동 저장)
                        </label>
                        <Input
                          placeholder="예: 토스뱅크, 카카오뱅크"
                          value={hostBank}
                          onChange={(e) => setHostBank(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-zinc-500">
                          방장 계좌번호 (자동 저장)
                        </label>
                        <Input
                          placeholder="예: 1000-1234-5678"
                          value={hostAccount}
                          onChange={(e) => setHostAccount(e.target.value)}
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-zinc-500">원단위 절삭 기본값</label>
                      <div className="grid grid-cols-3 gap-1 rounded-xl bg-zinc-100 p-1">
                        {[
                          { unit: 100, label: '100원 절삭' },
                          { unit: 10, label: '10원 절삭' },
                          { unit: 1, label: '1원 정확히' },
                        ].map((opt) => (
                          <button
                            key={opt.unit}
                            type="button"
                            onClick={() => setRoundingUnit(opt.unit)}
                            className={`rounded-lg py-1.5 text-xs font-semibold transition-all cursor-pointer focus:outline-none ${
                              roundingUnit === opt.unit
                                ? 'bg-white text-zinc-950 shadow-2xs'
                                : 'text-zinc-500 hover:text-zinc-800'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <Button type="submit" size="lg" className="w-full rounded-xl" disabled={creating}>
                      {creating ? '정산방 만드는 중...' : '정산방 만들고 시작하기'}
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </form>
                </Card>

                {/* Host's Owned Rooms (DB synced) */}
                {myRooms.length > 0 && (
                  <Card className="p-4 sm:p-5">
                    <div className="mb-3 flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-800">
                        <Crown className="h-3.5 w-3.5 text-amber-500" />
                        내가 만든 정산방 ({myRooms.length})
                      </div>
                      <span className="text-[11px] text-zinc-400">계정에 영구 보관</span>
                    </div>
                    <div className="space-y-2">
                      {myRooms.map((r) => (
                        <div
                          key={r.code}
                          onClick={() => navigate(`/r/${r.code}`)}
                          className="flex items-center justify-between rounded-xl border border-zinc-100 bg-zinc-50/70 px-3.5 py-2.5 hover:border-zinc-300 hover:bg-white transition-all cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="truncate text-sm font-semibold text-zinc-950">{r.name}</div>
                            <div className="mt-0.5 text-xs tabular-nums text-zinc-500">
                              {r.memberCount}명 · 총 {formatKrw(r.totalSpentKrw)}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Badge variant="outline" className="font-mono text-[10px]">
                              {r.code}
                            </Badge>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setDeleteTarget(r);
                              }}
                              className="rounded-lg p-1.5 text-zinc-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer focus:outline-none"
                              title="정산방 삭제"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </Card>
                )}
              </>
            )}

            {/* Other Visited Rooms (Deduplicated against myRooms!) */}
            {otherRecentRooms.length > 0 && (
              <Card className="p-4 sm:p-5">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-700">
                    <Clock className="h-3.5 w-3.5 text-zinc-400" />
                    최근 참여한 정산방
                  </div>
                  <span className="text-[11px] text-zinc-400">이 기기 기록</span>
                </div>
                <div className="space-y-2">
                  {otherRecentRooms.map((r) => (
                    <div
                      key={r.code}
                      onClick={() => navigate(`/r/${r.code}`)}
                      className="flex items-center justify-between rounded-xl border border-zinc-100 bg-zinc-50/70 px-3.5 py-2.5 hover:border-zinc-300 hover:bg-white transition-all cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-zinc-950">{r.name}</div>
                        <div className="mt-0.5 text-xs tabular-nums text-zinc-500">
                          {r.memberCount}명 · 총 {formatKrw(r.totalSpentKrw)}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Badge variant="outline" className="font-mono text-[10px]">
                          {r.code}
                        </Badge>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeRecentRoom(r.code);
                            setRecentRooms(getRecentRooms());
                          }}
                          className="rounded-lg p-1.5 text-zinc-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer focus:outline-none"
                          title="목록에서 제거"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            )}
          </div>

          {/* Feature Intro Column (Left on Desktop, Below Login on Mobile) */}
          <div className="order-2 lg:order-1 lg:col-span-5 space-y-6">
            <div className="hidden lg:block space-y-3">
              <Badge variant="outline" className="px-2.5 py-1 text-xs">
                <ShieldCheck className="h-3 w-3" /> 방장은 안전하게 보호 · 친구는 비로그인 1초 송금
              </Badge>
              <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 leading-tight">
                영수증 찍고, 말 한 줄로
                <br />
                끝내는 모임 정산
              </h1>
              <p className="text-sm text-zinc-500 leading-relaxed">
                방장만 로그인해 영수증과 계좌를 안전하게 관리하고, 단톡방 친구들은 링크만 눌러 비로그인으로 바로 토스 송금해요.
              </p>
            </div>

            <div className="grid gap-2.5">
              <div className="flex items-start gap-3 rounded-2xl border border-zinc-200/80 bg-white p-3.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-900">
                  <ScanLine className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-[13px] font-semibold text-zinc-950">영수증 AI 스캔 & 원본 보관</div>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    사진만 올리면 메뉴와 주류를 자동 분류하고, 친구들도 원본 영수증을 함께 확인할 수 있어요.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3 rounded-2xl border border-zinc-200/80 bg-white p-3.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-900">
                  <Wand2 className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-[13px] font-semibold text-zinc-950">자연어 한 줄 등록 · 수정</div>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    “멤버B는 소롱포랑 술 빼줘”, “멤버C는 반액만” 말로 입력하면 복잡한 차등 정산도 바로 반영됩니다.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3 rounded-2xl border border-zinc-200/80 bg-white p-3.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-900">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-[13px] font-semibold text-zinc-950">방장 전용 계좌 잠금</div>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    링크로 들어온 참여자는 계좌나 금액을 수정할 수 없고, 안전하게 송금과 완료 체크만 할 수 있어요.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      <Modal
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        title="내 표시 이름 변경"
        description="정산방에서 방장으로 표시될 이름을 원하는 대로 설정할 수 있어요."
        maxWidth="max-w-sm"
      >
        <form onSubmit={handleSaveNickname} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-500">이름</label>
            <Input
              placeholder="예: 멤버A"
              value={editNickname}
              onChange={(e) => setEditNickname(e.target.value)}
              required
              autoFocus
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setProfileOpen(false)}>
              취소
            </Button>
            <Button type="submit" disabled={savingProfile}>
              {savingProfile ? '저장 중...' : '저장'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="정산방을 삭제할까요?"
        description={
          deleteTarget
            ? `"${deleteTarget.name}" 정산방과 모든 영수증·정산 내역이 영구 삭제됩니다.`
            : ''
        }
        confirmText="삭제"
        destructive
        onConfirm={handleConfirmDeleteRoom}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Loader2 } from 'lucide-react';
import { useToast } from '@/core/ui/primitives';
import { authApi } from '@/features/api/client';
import { setStoredAuth } from '@/features/auth/auth-store';

export function KakaoCallbackPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { toast } = useToast();

  useEffect(() => {
    const code = params.get('code');
    if (!code) {
      toast('카카오 로그인 인가 코드가 없습니다.', 'error');
      navigate('/', { replace: true });
      return;
    }

    const redirectUri = `${window.location.origin}/oauth/callback/kakao`;
    authApi
      .kakaoLogin(code, redirectUri)
      .then((res) => {
        setStoredAuth(res.accessToken, res.user);
        toast(`${res.user.nickname}님, 환영해요!`, 'success');
        navigate('/', { replace: true });
      })
      .catch(() => {
        toast('카카오 로그인에 실패했습니다. 잠시 후 다시 시도해 주세요.', 'error');
        navigate('/', { replace: true });
      });
  }, [params, navigate, toast]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50">
      <Loader2 className="h-6 w-6 animate-spin text-slate-700" />
      <div className="text-sm font-medium text-slate-600">카카오 로그인 처리 중...</div>
    </div>
  );
}

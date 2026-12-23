import React, { useState } from 'react';
import { CHARACTERS, SERVERS } from '../data/items';
import {
  loginWithEmail,
  loginWithGoogle,
  logoutPlayer,
  registerWithEmail,
  requestPasswordReset,
} from '../services/firebase';
import { CharacterId, PlayerProfile, ServerId } from '../types/game';
import { User } from 'firebase/auth';
import { Globe, LogOut, Sparkles, UserCheck, Mail, Lock, ArrowRight } from 'lucide-react';

interface AuthLobbyProps {
  user: User | null;
  profile: PlayerProfile | null;
  loadingAuth: boolean;
  onEnterWorld: (displayName: string, characterId: CharacterId, serverId: ServerId) => Promise<void>;
}

export const AuthLobby: React.FC<AuthLobbyProps> = ({ user, profile, loadingAuth, onEnterWorld }) => {
  const [authTab, setAuthTab] = useState<'login' | 'register' | 'reset'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState(profile?.displayName || user?.displayName || '');
  const [characterId, setCharacterId] = useState<CharacterId>(profile?.characterId || 'gardener_green');
  const [serverId, setServerId] = useState<ServerId>(profile?.lastServerId || 'green-valley');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [errorCode, setErrorCode] = useState<string | null>(null);

  const formatAuthError = (err: unknown): { code: string; message: string } => {
    const raw = err instanceof Error ? err.message : String(err || 'Authentication error.');
    const match = raw.match(/\((auth\/[^)]+)\)/);
    const code = match ? match[1] : '';

    switch (code) {
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return {
          code,
          message:
            'Email hoặc mật khẩu không đúng, hoặc email này chưa được đăng ký (nếu bạn từng đăng nhập bằng Google, hãy bấm "Continue with Google Account").',
        };
      case 'auth/email-already-in-use':
        return {
          code,
          message: 'Email này đã được đăng ký rồi. Hãy chuyển sang tab Login để đăng nhập hoặc bấm Forgot password.',
        };
      case 'auth/weak-password':
        return {
          code,
          message: 'Mật khẩu quá yếu. Vui lòng nhập ít nhất 6 ký tự.',
        };
      case 'auth/invalid-email':
        return {
          code,
          message: 'Địa chỉ email không hợp lệ. Vui lòng kiểm tra lại.',
        };
      case 'auth/operation-not-allowed':
        return {
          code,
          message:
            'Đăng nhập Email/Password chưa được bật trong Firebase Console. Bạn hãy dùng "Continue with Google Account" ở trên, hoặc bật Email/Password trong Firebase Authentication > Sign-in method.',
        };
      case 'auth/popup-closed-by-user':
      case 'auth/cancelled-popup-request':
        return {
          code,
          message: 'Cửa sổ đăng nhập Google đã bị đóng trước khi hoàn tất. Vui lòng thử lại.',
        };
      case 'auth/account-exists-with-different-credential':
        return {
          code,
          message: 'Tài khoản này đã tồn tại với phương thức đăng nhập khác. Hãy thử đăng nhập bằng Google.',
        };
      case 'auth/too-many-requests':
        return {
          code,
          message: 'Bạn đã thử quá nhiều lần. Vui lòng đợi vài phút rồi thử lại hoặc đặt lại mật khẩu.',
        };
      default:
        return {
          code,
          message: raw.replace('Firebase: ', ''),
        };
    }
  };

  React.useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName);
      setCharacterId(profile.characterId);
      setServerId(profile.lastServerId);
    } else if (user?.displayName && !displayName) {
      setDisplayName(user.displayName.slice(0, 24));
    }
  }, [profile, user]);

  const handleGoogleSignIn = async () => {
    setError(null);
    setErrorCode(null);
    setNotice(null);
    setBusy(true);
    try {
      await loginWithGoogle();
    } catch (err: unknown) {
      const formatted = formatAuthError(err);
      setErrorCode(formatted.code);
      setError(formatted.message);
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setErrorCode(null);
    setNotice(null);
    setBusy(true);
    try {
      if (authTab === 'login') {
        await loginWithEmail(email.trim(), password);
      } else if (authTab === 'register') {
        if (displayName.trim().length < 2) {
          throw new Error('Vui lòng nhập Tên nhân vật (ít nhất 2 ký tự).');
        }
        await registerWithEmail(email.trim(), password, displayName.trim());
      } else {
        await requestPasswordReset(email.trim());
        setNotice('Đã gửi email đặt lại mật khẩu! Vui lòng kiểm tra hộp thư (cả mục Spam).');
        setAuthTab('login');
      }
    } catch (err: unknown) {
      const formatted = formatAuthError(err);
      setErrorCode(formatted.code);
      setError(formatted.message);
    } finally {
      setBusy(false);
    }
  };

  const handleEnter = async () => {
    const cleanName = (displayName || user?.displayName || 'Gardener').trim().slice(0, 24);
    if (cleanName.length < 2) {
      setError('Please choose a Gardener Name (at least 2 characters).');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await onEnterWorld(cleanName, characterId, serverId);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not load world save.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative min-h-screen w-full overflow-y-auto bg-[#0d1912] text-[#f5f3ec] flex items-center justify-center p-4 md:p-8">
      {/* Background Banner Image with Scrim */}
      <img
        src="/src/assets/images/garden_world_banner_pixel_1797649051714.jpg"
        alt="English Garden pixel art village panorama"
        referrerPolicy="no-referrer"
        className="fixed inset-0 w-full h-full object-cover opacity-40 pointer-events-none pixelated"
      />
      <div className="fixed inset-0 bg-gradient-to-t from-[#0b150f] via-[#0b150f]/80 to-[#0b150f]/60 pointer-events-none" />

      <div className="relative z-10 w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Hero Intro Card */}
        <div className="lg:col-span-5 bg-[#122219]/90 border border-emerald-900/60 rounded-2xl p-6 md:p-8 flex flex-col justify-between shadow-2xl">
          <div>
            <p className="text-xs font-medium tracking-wide text-emerald-300 mb-2">
              2D Cozy Gardening · Survival · English Learning
            </p>
            <h1 className="font-display text-3xl md:text-4xl font-bold text-[#faf7ef] leading-tight text-balance">
              English Garden
            </h1>
            <p className="text-sm text-emerald-200/80 mt-1 font-medium">The World of Gardening</p>

            <div className="mt-5 rounded-xl overflow-hidden border border-emerald-800/50 bg-[#0d1811] aspect-video">
              <img
                src="/src/assets/images/garden_world_banner_pixel_1797649051714.jpg"
                alt="English Garden cozy pixel countryside"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover pixelated"
              />
            </div>

            <div className="mt-5 space-y-2.5 text-sm text-stone-300">
              <p>Cultivate 10 crops in your private garden, chop timber in the forest, and manage your energy & day-night cycle.</p>
              <p>Visit 10 themed English Houses, master IPA vocabulary, and practice real conversations with AI NPC tutors.</p>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-emerald-900/60 flex items-center justify-between text-xs text-stone-400">
            <span>World Size: 5200 × 4000</span>
            <span>4 Live Servers</span>
          </div>
        </div>

        {/* Right Auth / Character / Server Panel */}
        <div className="lg:col-span-7 bg-[#14251b]/95 border border-emerald-900/60 rounded-2xl p-6 md:p-8 shadow-2xl flex flex-col justify-between">
          {loadingAuth ? (
            <div className="flex-1 flex flex-col items-center justify-center py-16 text-emerald-200">
              <div className="w-8 h-8 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin mb-3" />
              <p className="text-sm">Connecting to English Garden servers...</p>
            </div>
          ) : !user ? (
            <div>
              <div className="flex items-center justify-between mb-6">
                <h2 className="font-display text-2xl font-bold text-white">
                  {authTab === 'login' ? 'Sign In to Play' : authTab === 'register' ? 'Create Account' : 'Reset Password'}
                </h2>
                <div className="flex items-center gap-1 p-1 bg-[#0d1912] rounded-lg border border-emerald-900/60">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab('login');
                      setError(null);
                    }}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      authTab === 'login' ? 'bg-emerald-600 text-white' : 'text-stone-300 hover:text-white'
                    }`}
                  >
                    Login
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab('register');
                      setError(null);
                    }}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      authTab === 'register' ? 'bg-emerald-600 text-white' : 'text-stone-300 hover:text-white'
                    }`}
                  >
                    Register
                  </button>
                </div>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleSignIn}
                className="w-full py-3 px-4 rounded-xl bg-white text-slate-900 font-semibold text-sm hover:bg-stone-100 transition-colors flex items-center justify-center gap-2.5 shadow-sm disabled:opacity-60"
              >
                <Sparkles className="w-4 h-4 text-emerald-600" />
                <span>Continue with Google Account</span>
              </button>

              <div className="my-5 flex items-center gap-3 text-xs text-stone-400">
                <div className="flex-1 h-px bg-emerald-900/70" />
                <span>or with email</span>
                <div className="flex-1 h-px bg-emerald-900/70" />
              </div>

              <form onSubmit={handleEmailSubmit} className="space-y-4">
                {authTab === 'register' && (
                  <div>
                    <label className="block text-xs font-medium text-emerald-200 mb-1.5">Gardener Name</label>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="e.g. AlexGardener"
                      maxLength={24}
                      required
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#0d1912] border border-emerald-800/70 text-sm text-white focus:outline-none focus:border-emerald-400"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-emerald-200 mb-1.5">Email Address</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-stone-400 absolute left-3.5 top-3" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      required
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#0d1912] border border-emerald-800/70 text-sm text-white focus:outline-none focus:border-emerald-400"
                    />
                  </div>
                </div>

                {authTab !== 'reset' && (
                  <div>
                    <label className="block text-xs font-medium text-emerald-200 mb-1.5">Password</label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-stone-400 absolute left-3.5 top-3" />
                      <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="At least 6 characters"
                        minLength={6}
                        required
                        className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#0d1912] border border-emerald-800/70 text-sm text-white focus:outline-none focus:border-emerald-400"
                      />
                    </div>
                  </div>
                )}

                {error && (
                  <div className="p-3.5 rounded-xl bg-red-950/70 border border-red-700/60 text-xs text-red-200 leading-relaxed space-y-2">
                    <p>{error}</p>
                    {errorCode === 'auth/invalid-credential' && authTab === 'login' && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setAuthTab('register');
                            setError(null);
                            setErrorCode(null);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white font-semibold"
                        >
                          Đăng ký email này (Register)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAuthTab('reset');
                            setError(null);
                            setErrorCode(null);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-red-900/70 hover:bg-red-800 text-red-100 font-medium"
                        >
                          Quên mật khẩu?
                        </button>
                      </div>
                    )}
                  </div>
                )}
                {notice && (
                  <div className="p-3 rounded-xl bg-emerald-950/70 border border-emerald-600/60 text-xs text-emerald-200">
                    {notice}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm transition-colors disabled:opacity-60"
                >
                  {busy
                    ? 'Please wait...'
                    : authTab === 'login'
                      ? 'Sign In'
                      : authTab === 'register'
                        ? 'Create Account'
                        : 'Send Reset Email'}
                </button>
              </form>

              <div className="mt-4 flex items-center justify-between text-xs text-stone-400">
                {authTab !== 'reset' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab('reset');
                      setError(null);
                    }}
                    className="hover:text-emerald-300 underline underline-offset-2"
                  >
                    Forgot password?
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab('login');
                      setError(null);
                    }}
                    className="hover:text-emerald-300 underline underline-offset-2"
                  >
                    Back to Sign In
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-4 pb-4 border-b border-emerald-900/60">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-emerald-600/20 border border-emerald-500/40 flex items-center justify-center shrink-0">
                    <UserCheck className="w-5 h-5 text-emerald-300" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs text-emerald-300">Signed in as</p>
                    <p className="text-sm font-semibold text-white truncate">{user.email || user.displayName}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => logoutPlayer()}
                  className="px-3 py-1.5 rounded-lg bg-[#0d1912] border border-emerald-800/60 text-xs text-stone-300 hover:text-white flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Logout</span>
                </button>
              </div>

              {/* Display Name */}
              <div>
                <label className="block text-xs font-medium text-emerald-200 mb-1.5">Gardener Name</label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  maxLength={24}
                  placeholder="Enter your name"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0d1912] border border-emerald-800/70 text-sm text-white focus:outline-none focus:border-emerald-400"
                />
              </div>

              {/* Character Selection */}
              <div>
                <label className="block text-xs font-medium text-emerald-200 mb-2">Choose Your Character</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {CHARACTERS.map((char) => {
                    const active = characterId === char.id;
                    return (
                      <button
                        key={char.id}
                        type="button"
                        onClick={() => setCharacterId(char.id)}
                        className={`p-3 rounded-xl border text-left transition-all ${
                          active
                            ? 'bg-emerald-900/50 border-emerald-400 shadow-sm'
                            : 'bg-[#0d1912] border-emerald-900/60 hover:border-emerald-700'
                        }`}
                      >
                        <div className="flex items-center gap-2 mb-1.5">
                          <span
                            className="w-6 h-6 rounded-full border-2 border-white/40 inline-block shrink-0"
                            style={{ backgroundColor: char.shirt }}
                          />
                          <span className="text-sm font-semibold text-white capitalize truncate">{char.name}</span>
                        </div>
                        <p className="text-[11px] text-stone-400 leading-snug">{char.role}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Server Selection */}
              <div>
                <label className="block text-xs font-medium text-emerald-200 mb-2">Select Multiplayer Server</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {SERVERS.map((srv) => {
                    const active = serverId === srv.id;
                    return (
                      <button
                        key={srv.id}
                        type="button"
                        onClick={() => setServerId(srv.id)}
                        className={`p-3 rounded-xl border text-left transition-all flex items-start gap-3 ${
                          active
                            ? 'bg-emerald-900/50 border-emerald-400'
                            : 'bg-[#0d1912] border-emerald-900/60 hover:border-emerald-700'
                        }`}
                      >
                        <Globe className="w-4 h-4 mt-0.5 shrink-0" style={{ color: srv.themeColor }} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-white">{srv.name}</span>
                            <span className="text-[11px] text-stone-400">· {srv.capacity}</span>
                          </div>
                          <p className="text-[11px] text-stone-400 truncate">{srv.subtitle}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-red-950/70 border border-red-700/60 text-xs text-red-200">{error}</div>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={handleEnter}
                className="w-full py-3.5 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <span>{busy ? 'Loading Your Garden...' : 'Enter English Garden'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

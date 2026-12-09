import React, { useEffect, useState } from 'react';
import type { BotMetaInfo } from '../data/botData';
import { isValidPhoneInput } from '../engine/gameRules';
import {
  lookupBotAccount,
  registerBotAccount,
  requestBotOtp,
  verifyBotOtp,
  type LookupAccountResult,
} from '../services/botApi';
import { AstralBrandMark, GoldIcon } from './Icons';

interface LoginViewProps {
  botApiUrl: string;
  meta?: BotMetaInfo;
  initialNeedsRegistration?: boolean;
  onAuthComplete: () => Promise<void>;
  onCancel?: () => void;
  onOpenSettings?: () => void;
  onToast: (msg: string) => void;
}

type AuthMode = 'login' | 'signup';
type LoginStep = 1 | 2 | 3;
type SignupStep = 1 | 2 | 3;

export function LoginView({
  botApiUrl,
  meta,
  initialNeedsRegistration = false,
  onAuthComplete,
  onCancel,
  onOpenSettings,
  onToast,
}: LoginViewProps) {
  const [mode, setMode] = useState<AuthMode>(initialNeedsRegistration ? 'signup' : 'login');
  const [loginStep, setLoginStep] = useState<LoginStep>(1);
  const [signupStep, setSignupStep] = useState<SignupStep>(initialNeedsRegistration ? 3 : 1);

  const [usernameInput, setUsernameInput] = useState('');
  const [foundAccount, setFoundAccount] = useState<LookupAccountResult | null>(null);
  const [phoneInput, setPhoneInput] = useState('');
  const [otpDigits, setOtpDigits] = useState('');
  const [sentNotice, setSentNotice] = useState('');

  const [regName, setRegName] = useState('');
  const [regClassId, setRegClassId] = useState('');
  const [regRaceId, setRegRaceId] = useState('');

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (initialNeedsRegistration) {
      setMode('signup');
      setSignupStep(3);
    }
  }, [initialNeedsRegistration]);

  useEffect(() => {
    if (meta?.classes?.length && !regClassId) {
      setRegClassId(meta.classes[0].id);
    }
    if (meta?.races?.length && !regRaceId) {
      setRegRaceId(meta.races[0].id);
    }
  }, [meta, regClassId, regRaceId]);

  const selectedClass = meta?.classes.find((c) => c.id === regClassId);
  const selectedRace = meta?.races.find((r) => r.id === regRaceId);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setErrorMsg(null);
    setOtpDigits('');
    if (next === 'login') setLoginStep(1);
    else setSignupStep(1);
  };

  /* ── Sign In Step 1: Lookup by username or character name ─────────────── */
  const handleFindAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const typed = usernameInput.trim().replace(/^@/, '');
    setErrorMsg(null);
    if (typed.length < 2) {
      setErrorMsg('Enter your username or character name.');
      return;
    }
    try {
      setBusy(true);
      const found = await lookupBotAccount(botApiUrl, typed);
      setFoundAccount(found);
      setLoginStep(2);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not find that account.');
    } finally {
      setBusy(false);
    }
  };

  /* ── Sign In Step 2 / Sign Up Step 1: Send 6-digit OTP to WhatsApp ────── */
  const handleRequestOtp = async (targetMode: AuthMode) => {
    setErrorMsg(null);
    if (targetMode === 'login') {
      if (!foundAccount?.handle) {
        setLoginStep(1);
        setErrorMsg('Search for your username again.');
        return;
      }
    } else if (!isValidPhoneInput(phoneInput)) {
      setErrorMsg('Enter a valid WhatsApp phone number including country code.');
      return;
    }

    try {
      setBusy(true);
      const out = await requestBotOtp(
        botApiUrl,
        targetMode === 'login'
          ? { handle: foundAccount!.handle }
          : { phone: phoneInput.trim() }
      );
      const masked = out.maskedPhone ?? foundAccount?.maskedPhone ?? null;
      setSentNotice(
        masked
          ? `A 6-digit code was sent to ${masked} on WhatsApp.`
          : 'A 6-digit code was sent to your linked WhatsApp DM.'
      );
      setOtpDigits('');
      onToast(out.message ?? 'Verification code sent to your WhatsApp DM.');
      if (targetMode === 'login') setLoginStep(3);
      else setSignupStep(2);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not send verification code.';
      setErrorMsg(msg);
      if (/expired|handle/i.test(msg) && targetMode === 'login') {
        setLoginStep(1);
      }
    } finally {
      setBusy(false);
    }
  };

  /* ── Sign In Step 3 / Sign Up Step 2: Verify 6-digit OTP ──────────────── */
  const handleVerifyOtp = async (e: React.FormEvent, targetMode: AuthMode) => {
    e.preventDefault();
    const code = otpDigits.replace(/\D/g, '').slice(0, 6);
    setErrorMsg(null);
    if (code.length !== 6) {
      setErrorMsg('Enter all 6 digits from your WhatsApp DM.');
      return;
    }
    try {
      setBusy(true);
      const out = await verifyBotOtp(
        botApiUrl,
        targetMode === 'login'
          ? { handle: foundAccount?.handle }
          : { phone: phoneInput.trim() },
        code
      );
      if (out.needsRegistration) {
        setMode('signup');
        setSignupStep(3);
        onToast('Number verified. Create your character to continue.');
        return;
      }
      await onAuthComplete();
      onToast('Signed in to Astral Fantasy.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setBusy(false);
    }
  };

  /* ── Sign Up Step 3: Create character ────────────────────────────────── */
  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = regName.trim();
    setErrorMsg(null);
    if (cleanName.length < 2) {
      setErrorMsg('Choose a character name (at least 2 characters).');
      return;
    }
    try {
      setBusy(true);
      await registerBotAccount(botApiUrl, {
        name: cleanName,
        classId: regClassId || 'warrior',
        raceId: regRaceId || 'human',
      });
      await onAuthComplete();
      onToast(`Welcome to Astral Fantasy, ${cleanName}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not create character.');
    } finally {
      setBusy(false);
    }
  };

  const botWaLink = meta?.botNumber
    ? `https://wa.me/${String(meta.botNumber).replace(/\D/g, '')}?text=${encodeURIComponent((meta.prefix || '.') + 'menu')}`
    : meta?.supportGroupLink ?? null;

  return (
    <div className="relative w-full min-h-[calc(100vh-5.5rem)] flex items-start lg:items-center overflow-hidden">
      {/* Full-bleed Ambient Artwork smoothly alpha-masked into the canvas — zero cutoff seams */}
      <div
        className="pointer-events-none select-none absolute inset-x-0 top-0 h-[380px] sm:h-[440px] lg:inset-y-0 lg:left-0 lg:right-auto lg:w-[66%] lg:h-full"
        aria-hidden="true"
      >
        <div
          className="w-full h-full"
          style={{
            WebkitMaskImage:
              'linear-gradient(180deg, rgba(0,0,0,0.68) 0%, #000 18%, #000 40%, rgba(0,0,0,0.36) 66%, transparent 88%)',
            maskImage:
              'linear-gradient(180deg, rgba(0,0,0,0.68) 0%, #000 18%, #000 40%, rgba(0,0,0,0.36) 66%, transparent 88%)',
          }}
        >
          <img
            src="/assets/login-art.jpg"
            alt=""
            className="w-full h-full object-cover object-[50%_18%] opacity-85 lg:[mask-image:linear-gradient(90deg,rgba(0,0,0,0.5)_0%,#000_22%,#000_62%,transparent_96%)]"
          />
        </div>
        {/* Soft readability scrim behind hero copy — fades smoothly to transparent, never cuts off canvas */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 95% 65% at 50% 42%, color-mix(in srgb, var(--bg) 42%, transparent) 0%, transparent 78%)',
          }}
        />
      </div>

      <div className="relative z-10 w-full max-w-5xl mx-auto px-5 sm:px-8 pt-14 md:pt-6 pb-8 lg:py-12 grid grid-cols-1 lg:grid-cols-[1.05fr_0.95fr] gap-6 lg:gap-14 items-end lg:items-center">
        {/* Editorial Artwork Copy — floats directly over the faded backdrop */}
        <div className="flex flex-col justify-end min-h-[245px] sm:min-h-[290px] lg:min-h-[460px]">
          <div className="space-y-2 pt-28 sm:pt-36 lg:pt-44">
            <div className="inline-flex items-center gap-2 text-[length:var(--fs-2xs)] font-bold uppercase tracking-[0.14em] text-[var(--gold-ink)]">
              <AstralBrandMark className="w-6 h-6 shrink-0" />
              <span>WhatsApp Bot Sync</span>
            </div>
            <h1 className="text-2xl sm:text-4xl font-extrabold text-[var(--ink)] leading-tight dark:drop-shadow-[0_2px_14px_rgba(0,0,0,0.65)]">
              Your hunter profile, live from WhatsApp
            </h1>
            <p className="text-xs sm:text-sm text-[var(--ink)]/75 leading-relaxed max-w-md">
              Sign in with your character name or phone number to manage your inventory, equipment, spins, and standings.
            </p>
          </div>
        </div>

        {/* Interactive Auth Controls — synced directly on the background canvas */}
        <div className="flex flex-col justify-between gap-6">
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex p-1 rounded-full bg-[var(--surface)] backdrop-blur-sm border border-[var(--border-soft)] shrink-0" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'login'}
                  onClick={() => switchMode('login')}
                  className={`px-3 sm:px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    mode === 'login' ? 'gold-fill' : 'text-[var(--muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signup'}
                  onClick={() => switchMode('signup')}
                  className={`px-3 sm:px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    mode === 'signup' ? 'gold-fill' : 'text-[var(--muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  Sign Up
                </button>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                {onOpenSettings && (
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="inline-flex items-center gap-1 text-[length:var(--fs-2xs)] sm:text-xs font-semibold text-[var(--gold-ink)] whitespace-nowrap shrink-0 hover:underline cursor-pointer"
                  >
                    <GoldIcon name="sliders" className="w-3.5 h-3.5 shrink-0" />
                    App Settings
                  </button>
                )}
                {onCancel && (
                  <button
                    type="button"
                    onClick={onCancel}
                    aria-label="Continue browsing without signing in"
                    className="text-[length:var(--fs-2xs)] sm:text-xs font-semibold text-[var(--muted)] hover:text-[var(--ink)] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Browse as guest
                  </button>
                )}
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-2xl bg-[#1a0d0c] border border-[var(--bad)]/40 px-4 py-3 text-xs font-semibold text-[#f2a8a2]"
              >
                {errorMsg}
              </div>
            )}

            {/* ── SIGN IN FLOW ── */}
            {mode === 'login' && loginStep === 1 && (
              <form onSubmit={handleFindAccount} className="space-y-4">
                <div>
                  <h2 className="text-xl font-extrabold">Sign in with your name</h2>
                  <p className="text-xs text-[var(--muted)] mt-1">
                    Enter your Astral username or character name to find your WhatsApp account.
                  </p>
                </div>

                <div className="space-y-2">
                  <label htmlFor="login-username" className="block text-xs font-semibold text-[var(--muted)]">
                    Username or Character Name
                  </label>
                  <input
                    id="login-username"
                    type="text"
                    autoComplete="username"
                    autoCapitalize="off"
                    spellCheck={false}
                    value={usernameInput}
                    onChange={(e) => setUsernameInput(e.target.value)}
                    placeholder="e.g. Jasyne"
                    className="w-full px-4 py-3 rounded-xl bg-[var(--panel)]/75 backdrop-blur-sm border border-[var(--line)] text-sm text-[var(--ink)] placeholder:text-[var(--muted)]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="btn-gold w-full py-3 text-sm cursor-pointer disabled:opacity-50"
                >
                  {busy ? 'Searching...' : 'Find my account'}
                </button>
              </form>
            )}

            {mode === 'login' && loginStep === 2 && foundAccount && (
              <div className="space-y-5">
                <div>
                  <h2 className="text-xl font-extrabold">Is this you?</h2>
                  <p className="text-xs text-[var(--muted)] mt-1">
                    Confirm your character before we send a WhatsApp verification code.
                  </p>
                </div>

                <div className="rounded-2xl bg-[var(--card)] border border-[var(--border-soft)] p-4 flex items-center gap-4">
                  <div className="w-14 h-14 rounded-full overflow-hidden shrink-0 bg-[#0c0c0c] flex items-center justify-center font-extrabold text-lg text-[var(--gold-ink)]">
                    {foundAccount.avatarUrl ? (
                      <img
                        src={foundAccount.avatarUrl}
                        alt={foundAccount.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      foundAccount.name.charAt(0).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-extrabold text-base truncate">{foundAccount.name}</div>
                    <div className="text-xs text-[var(--muted)] mt-0.5 truncate">
                      {[
                        foundAccount.username ? `@${foundAccount.username}` : null,
                        foundAccount.level ? `Level ${foundAccount.level}` : null,
                        foundAccount.rank?.title ?? null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  </div>
                </div>

                <p className="text-xs text-[var(--muted)] leading-relaxed">
                  The 6-digit code goes to{' '}
                  <strong className="text-[var(--ink)]">
                    {foundAccount.maskedPhone ?? 'the WhatsApp DM linked to this character'}
                  </strong>
                  .
                </p>

                <div className="space-y-3">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleRequestOtp('login')}
                    className="btn-gold w-full py-3 text-sm cursor-pointer disabled:opacity-50"
                  >
                    {busy ? 'Sending code...' : 'Send the code'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFoundAccount(null);
                      setErrorMsg(null);
                      setLoginStep(1);
                    }}
                    className="btn-outline-gold w-full py-3 text-xs cursor-pointer"
                  >
                    That&apos;s not me
                  </button>
                </div>
              </div>
            )}

            {mode === 'login' && loginStep === 3 && (
              <form onSubmit={(e) => handleVerifyOtp(e, 'login')} className="space-y-5">
                <div>
                  <h2 className="text-xl font-extrabold">Enter the code</h2>
                  <p className="text-xs text-[var(--muted)] mt-1">{sentNotice}</p>
                </div>

                <div className="space-y-2">
                  <label htmlFor="login-otp-code" className="block text-xs font-semibold text-[var(--muted)]">
                    6-Digit WhatsApp Code
                  </label>
                  <input
                    id="login-otp-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={otpDigits}
                    onChange={(e) => setOtpDigits(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="w-full px-4 py-3 rounded-xl bg-[var(--panel)]/75 backdrop-blur-sm border border-[var(--line)] text-center text-xl font-extrabold tracking-[0.35em] text-[var(--gold-ink)] tabular-nums"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="btn-gold w-full py-3 text-sm cursor-pointer disabled:opacity-50"
                >
                  {busy ? 'Verifying...' : 'Verify and sign in'}
                </button>

                <div className="flex items-center justify-between text-xs text-[var(--muted)]">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleRequestOtp('login')}
                    className="hover:text-[var(--gold-ink)] font-semibold cursor-pointer"
                  >
                    Resend code
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setLoginStep(1);
                    }}
                    className="hover:text-[var(--ink)] font-semibold cursor-pointer"
                  >
                    Use a different username
                  </button>
                </div>
              </form>
            )}

            {/* ── SIGN UP FLOW ── */}
            {mode === 'signup' && signupStep === 1 && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleRequestOtp('signup');
                }}
                className="space-y-4"
              >
                <div>
                  <h2 className="text-xl font-extrabold">Join Astral Fantasy</h2>
                  <p className="text-xs text-[var(--muted)] mt-1">
                    Verify your WhatsApp number, then build your character.
                  </p>
                </div>

                {botWaLink && (
                  <div className="rounded-2xl bg-[var(--card)] border border-[var(--border-soft)] p-4 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-[var(--gold-ink)]">
                      <GoldIcon name="chat" className="w-4 h-4" />
                      <span>Step 1: Say hi to the bot first</span>
                    </div>
                    <p className="text-xs text-[var(--muted)] leading-relaxed">
                      WhatsApp only allows the bot to DM you after you message it first.
                    </p>
                    <a
                      href={botWaLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 text-xs font-bold text-[var(--gold-ink)] hover:underline"
                    >
                      Open WhatsApp Bot →
                    </a>
                  </div>
                )}

                <div className="space-y-2">
                  <label htmlFor="signup-phone" className="block text-xs font-semibold text-[var(--muted)]">
                    WhatsApp Number (with country code)
                  </label>
                  <input
                    id="signup-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="e.g. 2348012345678"
                    className="w-full px-4 py-3 rounded-xl bg-[var(--panel)]/75 backdrop-blur-sm border border-[var(--line)] text-sm text-[var(--ink)] placeholder:text-[var(--muted)]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="btn-gold w-full py-3 text-sm cursor-pointer disabled:opacity-50"
                >
                  {busy ? 'Sending code...' : 'Send me a code'}
                </button>
              </form>
            )}

            {mode === 'signup' && signupStep === 2 && (
              <form onSubmit={(e) => handleVerifyOtp(e, 'signup')} className="space-y-5">
                <div>
                  <h2 className="text-xl font-extrabold">Enter the code</h2>
                  <p className="text-xs text-[var(--muted)] mt-1">{sentNotice}</p>
                </div>

                <div className="space-y-2">
                  <label htmlFor="signup-otp-code" className="block text-xs font-semibold text-[var(--muted)]">
                    6-Digit WhatsApp Code
                  </label>
                  <input
                    id="signup-otp-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={otpDigits}
                    onChange={(e) => setOtpDigits(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="w-full px-4 py-3 rounded-xl bg-[var(--panel)]/75 backdrop-blur-sm border border-[var(--line)] text-center text-xl font-extrabold tracking-[0.35em] text-[var(--gold-ink)] tabular-nums"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="btn-gold w-full py-3 text-sm cursor-pointer disabled:opacity-50"
                >
                  {busy ? 'Verifying...' : 'Verify number'}
                </button>

                <div className="flex items-center justify-between text-xs text-[var(--muted)]">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleRequestOtp('signup')}
                    className="hover:text-[var(--gold-ink)] font-semibold cursor-pointer"
                  >
                    Resend code
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setSignupStep(1);
                    }}
                    className="hover:text-[var(--ink)] font-semibold cursor-pointer"
                  >
                    Use another number
                  </button>
                </div>
              </form>
            )}

            {mode === 'signup' && signupStep === 3 && (
              <form onSubmit={handleRegister} className="space-y-4">
                <div>
                  <h2 className="text-xl font-extrabold">Build your character</h2>
                  <p className="text-xs text-[var(--muted)] mt-1">
                    Choose your name, class, and race to enter Astral Fantasy.
                  </p>
                </div>

                <div className="space-y-2">
                  <label htmlFor="reg-name" className="block text-xs font-semibold text-[var(--muted)]">
                    Character Name
                  </label>
                  <input
                    id="reg-name"
                    type="text"
                    maxLength={20}
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="What should the leaderboard call you?"
                    className="w-full px-4 py-3 rounded-xl bg-[var(--panel)]/75 backdrop-blur-sm border border-[var(--line)] text-sm text-[var(--ink)]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <label htmlFor="reg-class" className="block text-xs font-semibold text-[var(--muted)]">
                      Class
                    </label>
                    <select
                      id="reg-class"
                      value={regClassId}
                      onChange={(e) => setRegClassId(e.target.value)}
                      className="w-full px-3 py-3 rounded-xl bg-[var(--panel)]/75 backdrop-blur-sm border border-[var(--line)] text-sm text-[var(--ink)]"
                    >
                      {(meta?.classes ?? [{ id: 'warrior', name: 'Warrior', description: '' }]).map(
                        (c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        )
                      )}
                    </select>
                    {selectedClass?.description && (
                      <p className="text-[length:var(--fs-2xs)] text-[var(--muted)] line-clamp-2">
                        {selectedClass.description}
                      </p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="reg-race" className="block text-xs font-semibold text-[var(--muted)]">
                      Race
                    </label>
                    <select
                      id="reg-race"
                      value={regRaceId}
                      onChange={(e) => setRegRaceId(e.target.value)}
                      className="w-full px-3 py-3 rounded-xl bg-[var(--panel)]/75 backdrop-blur-sm border border-[var(--line)] text-sm text-[var(--ink)]"
                    >
                      {(meta?.races ?? [{ id: 'human', name: 'Human', description: '' }]).map(
                        (r) => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                          </option>
                        )
                      )}
                    </select>
                    {selectedRace?.description && (
                      <p className="text-[length:var(--fs-2xs)] text-[var(--muted)] line-clamp-2">
                        {selectedRace.description}
                      </p>
                    )}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="btn-gold w-full py-3 text-sm cursor-pointer disabled:opacity-50"
                >
                  {busy ? 'Creating character...' : 'Create my character'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

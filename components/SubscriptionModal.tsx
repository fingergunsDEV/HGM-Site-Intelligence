'use client';

import React, { useState } from 'react';
import {
  X,
  Sparkles,
  CheckCircle2,
  Lock,
  CreditCard,
  ShieldCheck,
  Zap,
  Crown,
  Coins,
  ArrowRight,
  KeyRound,
  Users,
  Plus,
  Minus
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { UserAccount, SeatPackageRequest } from '@/types/auth';
import {
  ANNUAL_LICENSE_PRICE,
  EXTRA_SEAT_ANNUAL_PRICE,
  LICENSE_TERM_DAYS,
  addAccountCredits,
  activateAnnualLicense,
  recordSeatPackageRequest,
  getLicenseStatus,
  isOwnerUser,
  isBetaTesterUser
} from '@/lib/auth-storage';

interface SubscriptionModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: UserAccount | null;
  onUpdateUser: (user: UserAccount) => void;
  onRequireAuth?: () => void;
  triggerReason?: 'export' | 'limit' | 'copy' | 'advanced' | 'general';
  featureName?: string;
}

export function SubscriptionModal({
  isOpen,
  onClose,
  user,
  onUpdateUser,
  onRequireAuth,
  triggerReason = 'general',
  featureName = 'Advanced Feature'
}: SubscriptionModalProps) {
  const [selectedMode, setSelectedMode] = useState<'annual' | 'payg'>('annual');
  const [selectedPack, setSelectedPack] = useState<number>(5);
  const [extraSeats, setExtraSeats] = useState<number>(0);
  const [assigneeEmails, setAssigneeEmails] = useState<string>('');
  const [seatRequestNote, setSeatRequestNote] = useState<string>('');
  const [showFoldInForm, setShowFoldInForm] = useState<boolean>(false);
  const [seatRequestMessage, setSeatRequestMessage] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  if (!isOpen) return null;

  const isSuperAdmin = isOwnerUser(user);
  const isTestUser = isBetaTesterUser(user);
  const license = getLicenseStatus(user);
  const balance = user?.balance || 0;
  const crawlsUsed = user?.crawlsUsed || 0;
  const annualTotalPrice = ANNUAL_LICENSE_PRICE + extraSeats * EXTRA_SEAT_ANNUAL_PRICE;

  const handleActivateAnnual = () => {
    if (!user) {
      if (onRequireAuth) {
        onClose();
        onRequireAuth();
      }
      return;
    }

    setIsProcessing(true);
    setTimeout(() => {
      const assignees = assigneeEmails
        .split(/[\s,;]+/)
        .map((e) => e.trim().toLowerCase())
        .filter((e) => e.includes('@'));
      const updated = activateAnnualLicense(user, extraSeats, '4242', assignees);
      setIsProcessing(false);
      onUpdateUser(updated);

      confetti({
        particleCount: 65,
        spread: 60,
        origin: { y: 0.6 }
      });
      onClose();
    }, 400);
  };

  const handleAddPaygCredits = (amountDollars: number) => {
    if (!user) {
      if (onRequireAuth) {
        onClose();
        onRequireAuth();
      }
      return;
    }

    setIsProcessing(true);
    setTimeout(() => {
      const updated = addAccountCredits(user, amountDollars);
      setIsProcessing(false);
      onUpdateUser(updated);

      confetti({
        particleCount: 50,
        spread: 55,
        origin: { y: 0.6 }
      });
      onClose();
    }, 400);
  };

  const handleSubmitFoldInRequest = async (foldImmediately: boolean) => {
    if (!user) {
      if (onRequireAuth) {
        onClose();
        onRequireAuth();
      }
      return;
    }

    const seatsToRequest = Math.max(1, extraSeats);
    setIsProcessing(true);
    setSeatRequestMessage(null);

    try {
      const assignees = assigneeEmails
        .split(/[\s,;]+/)
        .map((e) => e.trim().toLowerCase())
        .filter((e) => e.includes('@'));

      const res = await fetch('/api/license/seat-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestedByEmail: user.email,
          organizationName: user.name,
          extraSeatsRequested: seatsToRequest,
          assigneeEmails: assignees,
          notes: seatRequestNote,
          autoFold: foldImmediately
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Could not submit seat fold-in request.');
      }

      const updated = recordSeatPackageRequest(user, data.request as SeatPackageRequest, foldImmediately);
      onUpdateUser(updated);
      setSeatRequestMessage(data.message);
    } catch (err: unknown) {
      setSeatRequestMessage(err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setIsProcessing(false);
    }
  };

  const getTriggerTitle = () => {
    switch (triggerReason) {
      case 'export':
        return 'Unlock Executive Dossiers, CSV & Clean HTML ZIP';
      case 'limit':
        return '1-Year Single-Seat License & Crawl Credits';
      case 'advanced':
        return `${featureName} — Annual License or $3 PAYG`;
      case 'copy':
        return 'Protected Dataset — Unlock Full Access';
      default:
        return '1-Year Non-Exclusive License & Pricing';
    }
  };

  const getTriggerNotice = () => {
    switch (triggerReason) {
      case 'export':
        return 'CSV audit reports, white-label Executive Dossiers, and Clean HTML ZIP exports are locked on the 1 free test crawl. Activate a 1-Year Single-Seat License ($240/yr) or add PAYG credits.';
      case 'copy':
        return 'Clipboard copying and source shortcuts are restricted on free trial crawls. Activate your 1-Year Non-Exclusive License or add PAYG balance to unlock.';
      case 'limit':
        return 'Your 1 free live crawl is used. Continue with a 1-Year Non-Exclusive Single-Seat License ($240/yr) or Pay-As-You-Go ($1/crawl).';
      case 'advanced':
        return `${featureName} is included unlimited inside the 1-Year Single-Seat License ($240/yr) or $3 per run on Pay-As-You-Go.`;
      default:
        return 'Each annual subscription grants a non-exclusive 1-year (365-day) license for 1 seat ($240/yr). Additional seats (+$90/yr/seat) can be folded into your package on request.';
    }
  };

  return (
    <div
      id="subscription-modal-overlay"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#202124]/40 backdrop-blur-xs animate-in fade-in duration-200"
    >
      <div
        id="subscription-modal-container"
        className="bg-white rounded-lg border border-[#dadce0] shadow-xl w-full max-w-2xl max-h-[92vh] overflow-y-auto flex flex-col relative text-[#202124]"
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 z-10 p-1.5 rounded-md text-[#5f6368] hover:text-[#202124] hover:bg-[#f1f3f4] transition-colors cursor-pointer"
          aria-label="Close modal"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header */}
        <div className="bg-white p-6 text-[#202124] border-b border-[#dadce0]">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded font-medium bg-[#e8f0fe] text-[#1a73e8] border border-[#d2e3fc] uppercase tracking-wider">
              <KeyRound className="w-3 h-3 text-[#1a73e8]" />
              1-Year · 1 Seat · Non-Exclusive
            </span>
            {user && (
              <span className="px-2 py-0.5 rounded bg-[#f1f3f4] border border-[#dadce0] text-[#3c4043] tabular-nums">
                {license.isLicensed
                  ? `Active Key: ${license.licenseKey || 'ANNUAL'} (${license.totalSeats} ${license.totalSeats === 1 ? 'Seat' : 'Seats'})`
                  : `Balance: $${balance.toFixed(2)}`}
              </span>
            )}
          </div>

          <div className="mt-2.5">
            <h2 className="text-lg font-semibold tracking-tight text-[#202124]">
              {getTriggerTitle()}
            </h2>
            <p className="text-xs text-[#5f6368] mt-1 leading-relaxed">
              {getTriggerNotice()}
            </p>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-5">
          {/* Super Admin or Test User Notice */}
          {isSuperAdmin ? (
            <div className="p-4 bg-[#fef7e0] border border-[#fce8b2] rounded-md space-y-2 text-xs">
              <div className="flex items-center gap-2 font-medium text-[#b06000]">
                <Crown className="w-4 h-4 text-[#b06000]" />
                <span>Super Admin VIP Status Active</span>
              </div>
              <p className="text-[#3c4043] leading-relaxed">
                Logged in as Super Admin (<strong>{user?.email}</strong>). You have unrestricted access to all crawls, Executive Dossiers, ACE Orchestrator, and exports.
              </p>
              <div className="pt-1 flex justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-1.5 bg-[#b06000] hover:bg-[#8f4e00] text-white rounded-md font-medium text-xs cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </div>
          ) : isTestUser ? (
            <div className="p-4 bg-[#e6f4ea] border border-[#ceead6] rounded-md space-y-2 text-xs">
              <div className="flex items-center gap-2 font-medium text-[#137333]">
                <Sparkles className="w-4 h-4 text-[#137333]" />
                <span>Test User Account Active</span>
              </div>
              <p className="text-[#3c4043] leading-relaxed">
                Authenticated as Test User (<strong>{user?.email}</strong>) · {crawlsUsed} / {user?.testPermissions?.allowedCrawls ?? 5} crawls used.
              </p>
            </div>
          ) : null}

          {/* Mode Selector Tabs */}
          {!isSuperAdmin && (
            <div className="grid grid-cols-2 gap-2 p-1 bg-[#f1f3f4] rounded-md border border-[#dadce0]">
              <button
                type="button"
                onClick={() => setSelectedMode('annual')}
                className={`py-2 px-3 rounded text-xs font-medium transition-colors cursor-pointer ${
                  selectedMode === 'annual'
                    ? 'bg-white text-[#1a73e8] shadow-2xs font-semibold'
                    : 'text-[#5f6368] hover:text-[#202124]'
                }`}
              >
                1-Year Non-Exclusive License ($240/yr · 1 Seat)
              </button>
              <button
                type="button"
                onClick={() => setSelectedMode('payg')}
                className={`py-2 px-3 rounded text-xs font-medium transition-colors cursor-pointer ${
                  selectedMode === 'payg'
                    ? 'bg-white text-[#1a73e8] shadow-2xs font-semibold'
                    : 'text-[#5f6368] hover:text-[#202124]'
                }`}
              >
                Free Trial &amp; Pay-As-You-Go ($1 / $3)
              </button>
            </div>
          )}

          {/* OPTION A: 1-YEAR NON-EXCLUSIVE SINGLE-SEAT LICENSE + EXTRA SEAT FOLD-IN */}
          {!isSuperAdmin && selectedMode === 'annual' && (
            <div className="space-y-4">
              <div className="p-4 rounded-md border border-[#1a73e8] bg-[#e8f0fe]/25 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-[#202124]">
                      1-Year Annual License — Non-Exclusive Single Seat
                    </div>
                    <div className="text-[11px] text-[#5f6368] mt-0.5">
                      Valid for {LICENSE_TERM_DAYS} days · 1 Workstation Seat Included · Extra seats +${EXTRA_SEAT_ANNUAL_PRICE}/yr each
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <div className="text-xl font-semibold text-[#1a73e8]">${annualTotalPrice}/year</div>
                    <div className="text-[10px] text-[#5f6368]">
                      1 Seat base (${ANNUAL_LICENSE_PRICE}) {extraSeats > 0 ? `+ ${extraSeats} extra` : ''}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-[#202124]">
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#137333] shrink-0" />
                    <span>Unlimited Crawls, Auto-Fix All &amp; Clean HTML ZIP</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#137333] shrink-0" />
                    <span>White-Label Executive SEO &amp; GEO Dossiers</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#137333] shrink-0" />
                    <span>Live Regression Watchlist &amp; Competitor Lab</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#137333] shrink-0" />
                    <span>ACE Cognitive Orchestrator &amp; API Relay Hub</span>
                  </div>
                </div>

                {/* Extra Seat Fold-In Stepper */}
                <div className="pt-3 border-t border-[#d2e3fc] flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs">
                    <div className="font-medium text-[#202124] flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-[#1a73e8]" />
                      <span>Extra Seats (+${EXTRA_SEAT_ANNUAL_PRICE}/yr per seat)</span>
                    </div>
                    <div className="text-[11px] text-[#5f6368]">
                      Additional seats can be folded into your annual package now or at request.
                    </div>
                  </div>

                  <div className="flex items-center gap-2 font-mono tabular-nums">
                    <button
                      type="button"
                      onClick={() => setExtraSeats((s) => Math.max(0, s - 1))}
                      className="w-7 h-7 rounded border border-[#dadce0] bg-white hover:bg-[#f1f3f4] flex items-center justify-center cursor-pointer"
                      aria-label="Decrease extra seats"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-16 text-center text-xs font-semibold text-[#202124]">
                      {1 + extraSeats} {1 + extraSeats === 1 ? 'Seat' : 'Seats'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setExtraSeats((s) => Math.min(50, s + 1))}
                      className="w-7 h-7 rounded border border-[#dadce0] bg-white hover:bg-[#f1f3f4] flex items-center justify-center cursor-pointer"
                      aria-label="Increase extra seats"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Optional Seat Fold-In Request Drawer */}
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setShowFoldInForm(!showFoldInForm)}
                    className="text-[11px] font-medium text-[#1a73e8] hover:underline cursor-pointer"
                  >
                    {showFoldInForm
                      ? 'Hide extra seat fold-in request details'
                      : 'Need extra seats folded into your invoice/package at request? Configure here'}
                  </button>

                  {showFoldInForm && (
                    <div className="mt-2.5 p-3 bg-white rounded-md border border-[#dadce0] space-y-2.5 text-xs">
                      <input
                        type="text"
                        value={assigneeEmails}
                        onChange={(e) => setAssigneeEmails(e.target.value)}
                        placeholder="Additional seat emails (comma-separated)"
                        className="w-full px-2.5 py-1.5 rounded border border-[#dadce0] text-xs focus:outline-none focus:border-[#1a73e8]"
                      />
                      <input
                        type="text"
                        value={seatRequestNote}
                        onChange={(e) => setSeatRequestNote(e.target.value)}
                        placeholder="PO / Invoice notes for folding extra seats into annual package"
                        className="w-full px-2.5 py-1.5 rounded border border-[#dadce0] text-xs focus:outline-none focus:border-[#1a73e8]"
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={isProcessing}
                          onClick={() => handleSubmitFoldInRequest(false)}
                          className="px-3 py-1.5 bg-[#202124] hover:bg-[#3c4043] text-white rounded text-xs font-medium cursor-pointer disabled:opacity-50"
                        >
                          Request Fold-In Quote ({Math.max(1, extraSeats)} Extra Seat{Math.max(1, extraSeats) > 1 ? 's' : ''})
                        </button>
                        <button
                          type="button"
                          disabled={isProcessing}
                          onClick={() => handleSubmitFoldInRequest(true)}
                          className="px-3 py-1.5 bg-[#e8f0fe] hover:bg-[#d2e3fc] text-[#1967d2] rounded text-xs font-medium cursor-pointer disabled:opacity-50"
                        >
                          Fold Into Package Now
                        </button>
                      </div>
                      {seatRequestMessage && (
                        <div className="text-[11px] text-[#137333] font-medium">{seatRequestMessage}</div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* License Legal Summary */}
              <div className="p-3 rounded-md bg-[#f8fafd] border border-[#dadce0] text-[11px] text-[#5f6368] leading-relaxed">
                <strong className="text-[#202124]">License Terms:</strong> Subscription grants a <strong>1-year (365-day), non-exclusive license</strong> valid for <strong>1 active seat</strong> ({1 + extraSeats} total with {extraSeats} extra seat{extraSeats === 1 ? '' : 's'}). Extra seats are billed at ${EXTRA_SEAT_ANNUAL_PRICE}/seat/year and can be folded into the annual package at any time upon request.
              </div>

              {/* Action Buttons */}
              <div className="space-y-2">
                <a
                  href="https://buy.stripe.com/dRm28q4fW1o3fbw5Sg7Zu04"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 bg-[#635BFF] hover:bg-[#5349e0] text-white rounded-md text-xs sm:text-sm font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                >
                  <CreditCard className="w-4 h-4 text-white" />
                  <span>Checkout 1-Year License with Stripe (${annualTotalPrice}.00/yr)</span>
                  <ArrowRight className="w-4 h-4 text-white/80" />
                </a>

                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={handleActivateAnnual}
                  className="w-full py-2 bg-[#f1f3f4] hover:bg-[#e8eaed] text-[#3c4043] rounded-md text-xs font-medium transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 border border-[#dadce0]"
                >
                  <Zap className="w-3.5 h-3.5 text-[#1a73e8]" />
                  <span>
                    {isProcessing
                      ? 'Issuing 1-Year License Key...'
                      : `Activate 1-Year Non-Exclusive License Now (${1 + extraSeats} ${1 + extraSeats === 1 ? 'Seat' : 'Seats'} · $${annualTotalPrice}/yr)`}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* OPTION B: FREE CRAWL & PAY-AS-YOU-GO */}
          {!isSuperAdmin && selectedMode === 'payg' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3.5 rounded-md border border-[#dadce0] bg-[#f8fafd] space-y-2">
                  <div className="font-medium text-[#202124] flex items-center justify-between">
                    <span>1 Free Crawl</span>
                    <span className="font-mono text-[10px] px-1.5 py-0.5 bg-[#f1f3f4] rounded text-[#3c4043] font-medium">$0</span>
                  </div>
                  <ul className="space-y-1.5 text-[#5f6368] text-[11px]">
                    <li className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#137333] shrink-0" />
                      <span>1 Full Sitemap Crawl</span>
                    </li>
                    <li className="flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-[#9aa0a6] shrink-0" />
                      <span>No CSV/ZIP/Dossier exports</span>
                    </li>
                  </ul>
                </div>

                <div className="p-3.5 rounded-md border border-[#1a73e8] bg-[#e8f0fe]/30 space-y-2">
                  <div className="font-semibold text-[#1a73e8] flex items-center justify-between">
                    <span>Per Crawl</span>
                    <span className="font-mono text-xs text-[#1a73e8] font-semibold">$1 / crawl</span>
                  </div>
                  <ul className="space-y-1.5 text-[#202124] text-[11px]">
                    <li className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#1a73e8] shrink-0" />
                      <span>Single Live Crawl</span>
                    </li>
                    <li className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#1a73e8] shrink-0" />
                      <span>CSV &amp; Schema Exports</span>
                    </li>
                  </ul>
                </div>

                <div className="p-3.5 rounded-md border border-[#dadce0] bg-white space-y-2">
                  <div className="font-medium text-[#202124] flex items-center justify-between">
                    <span>Advanced Runs</span>
                    <span className="font-mono text-xs text-[#1a73e8] font-medium">$3 / run</span>
                  </div>
                  <ul className="space-y-1.5 text-[#3c4043] text-[11px]">
                    <li className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#137333] shrink-0" />
                      <span>Auto-Fix All Engine</span>
                    </li>
                    <li className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#137333] shrink-0" />
                      <span>Clean HTML ZIP Export</span>
                    </li>
                  </ul>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {[
                  { amount: 1, label: '1 Crawl' },
                  { amount: 3, label: '1 Adv. Run' },
                  { amount: 5, label: '5 Crawls / Mix' }
                ].map((pack) => (
                  <button
                    key={pack.amount}
                    type="button"
                    onClick={() => setSelectedPack(pack.amount)}
                    className={`p-3 rounded-md border text-left transition-all cursor-pointer ${
                      selectedPack === pack.amount
                        ? 'border-[#1a73e8] bg-[#e8f0fe] text-[#1a73e8]'
                        : 'border-[#dadce0] bg-white hover:bg-[#f8fafd] text-[#3c4043]'
                    }`}
                  >
                    <div className="text-xs font-semibold font-mono tabular-nums">${pack.amount}</div>
                    <div className="text-[10px] text-[#5f6368] mt-0.5">{pack.label}</div>
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={isProcessing}
                onClick={() => handleAddPaygCredits(selectedPack)}
                className="w-full py-2 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-md text-xs font-medium transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Coins className="w-3.5 h-3.5" />
                <span>
                  {isProcessing ? 'Authorizing Credits...' : `Add $${selectedPack}.00 Pay-As-You-Go Balance`}
                </span>
              </button>
            </div>
          )}

          <div className="flex items-center justify-center gap-4 text-[11px] text-[#5f6368] pt-1 border-t border-[#dadce0]">
            <span className="flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[#137333]" />
              256-Bit Encrypted Checkout
            </span>
            <span>•</span>
            <span>1-Year Non-Exclusive · 1 Seat Base · Fold-In Extra Seats</span>
          </div>
        </div>
      </div>
    </div>
  );
}

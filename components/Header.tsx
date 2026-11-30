'use client';

import React, { useState, useEffect } from 'react';
import { 
  Network, 
  CheckCircle2, 
  AlertCircle, 
  Globe, 
  FileCode2,
  Sparkles,
  User,
  Crown,
  LogOut,
  ChevronDown,
  ChevronRight,
  ShieldCheck,
  Bot,
  Menu,
  X,
  UserPlus,
  Search,
  Sliders
} from 'lucide-react';
import { CrawlSummary, AppTabType } from '@/types/site-intelligence';
import { UserAccount } from '@/types/auth';
import { getSideToolMeta } from '@/lib/navigation-config';
import {
  useIsMounted,
  isUserFeatureUnlocked,
  isOwnerUser,
  isBetaTesterUser,
  isAnnualLicenseActive,
  getLicenseStatus
} from '@/lib/auth-storage';

export type { AppTabType } from '@/types/site-intelligence';

interface HeaderProps {
  summary: CrawlSummary;
  activeTab: AppTabType;
  setActiveTab: (tab: AppTabType) => void;
  activeTertiaryTab: string;
  onSelectTertiaryTab: (tertiaryId: string) => void;
  selectedPreset: string;
  onSelectPreset: (presetName: string) => void;
  user: UserAccount | null;
  onOpenAuthModal: (mode?: 'signup' | 'signin') => void;
  onOpenSubscriptionModal: (reason?: 'copy' | 'export' | 'limit' | 'general') => void;
  onSignOut: () => void;
  onOpenSuperAdminChat?: () => void;
  onOpenBetaTestersModal?: () => void;
  onToggleSuperMenu?: () => void;
  onOpenToolSwitcher?: () => void;
  isSuperMenuCollapsed?: boolean;
}

export function Header({
  summary,
  activeTab,
  setActiveTab,
  activeTertiaryTab,
  onSelectTertiaryTab,
  selectedPreset,
  onSelectPreset,
  user,
  onOpenAuthModal,
  onOpenSubscriptionModal,
  onSignOut,
  onOpenSuperAdminChat,
  onOpenBetaTestersModal,
  onToggleSuperMenu,
  onOpenToolSwitcher,
  isSuperMenuCollapsed
}: HeaderProps) {
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<'mobile' | 'target' | null>(null);
  const mounted = useIsMounted();

  // Keyboard shortcut Cmd+K or Ctrl+K to open tool switcher
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (onOpenToolSwitcher) onOpenToolSwitcher();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onOpenToolSwitcher]);

  // Close dropdowns on outside click
  useEffect(() => {
    if (!openDropdown) return;
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('[data-nav-dropdown]')) {
        setOpenDropdown(null);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [openDropdown]);

  const isOwner = mounted && isOwnerUser(user);
  const isBeta = mounted && isBetaTesterUser(user);
  const isAnnual = mounted && isAnnualLicenseActive(user);
  const isPro = mounted && isUserFeatureUnlocked(user);
  const license = mounted ? getLicenseStatus(user) : null;

  const getStatusBadge = () => {
    switch (summary.status) {
      case 'running':
        return (
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#e6f4ea] border border-[#ceead6] text-[#137333] text-xs font-medium animate-pulse">
            <span className="w-2 h-2 rounded-full bg-[#1e8e3e]"></span>
            <span>Crawling Live ({summary.crawledPages}/{summary.totalPages})</span>
          </div>
        );
      case 'paused':
        return (
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#fef7e0] border border-[#feefc3] text-[#b06000] text-xs font-medium">
            <span className="w-2 h-2 rounded-full bg-[#f9ab00]"></span>
            <span>Paused</span>
          </div>
        );
      case 'done':
        return (
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#e8f0fe] border border-[#d2e3fc] text-[#1967d2] text-xs font-medium">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#1a73e8]" />
            <span>Crawl Complete ({summary.crawledPages} pages)</span>
          </div>
        );
      case 'error':
        return (
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#fce8e6] border border-[#fad2cf] text-[#c5221f] text-xs font-medium">
            <AlertCircle className="w-3.5 h-3.5 text-[#d93025]" />
            <span>Crawl Error</span>
          </div>
        );
      default:
        return (
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#f1f3f4] border border-[#dadce0] text-[#5f6368] text-xs font-medium">
            <span className="w-2 h-2 rounded-full bg-[#80868b]"></span>
            <span>Ready to Crawl</span>
          </div>
        );
    }
  };

  return (
    <header className="border-b border-[#dadce0] bg-white sticky top-0 z-40">
      <div className="w-full px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-14 gap-3">
          {/* Left Section: Super Menu Toggle, Brand & "Go to tool..." */}
          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            {/* Super Menu Toggle Button */}
            {onToggleSuperMenu && (
              <button
                type="button"
                onClick={onToggleSuperMenu}
                className="p-2 -ml-1 text-[#5f6368] hover:text-[#202124] hover:bg-[#f1f3f4] rounded-lg transition-colors cursor-pointer flex items-center gap-1.5"
                title={isSuperMenuCollapsed ? "Expand Navigation Menu" : "Collapse Navigation Menu"}
              >
                <Sliders className="w-4 h-4 text-[#1a73e8]" />
                <span className="hidden xl:inline text-xs font-medium text-[#3c4043]">Menu</span>
              </button>
            )}

            {/* Brand & Identity */}
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#1a73e8] text-white flex items-center justify-center shadow-xs shrink-0">
                <Network className="w-4 h-4 text-white" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <h1 className="text-sm sm:text-base font-semibold tracking-tight text-[#202124]">
                    Site Intelligence
                  </h1>
                  <span className="text-[10px] font-medium tracking-wide px-1.5 py-0.2 rounded-full bg-[#e8f0fe] text-[#1967d2] border border-[#d2e3fc]">
                    Enterprise
                  </span>
                </div>
                <p className="text-[10px] text-[#5f6368] font-normal hidden md:block">
                  Search & Schema Crawler
                </p>
              </div>
            </div>

            {/* Google-Style "Go to tool..." Search Bar */}
            {onOpenToolSwitcher && (
              <button
                type="button"
                onClick={onOpenToolSwitcher}
                className="hidden md:flex items-center gap-2 px-3 py-1.5 bg-[#f1f3f4] hover:bg-[#e8eaed] text-[#5f6368] rounded-full text-xs transition-colors cursor-pointer w-48 lg:w-60 border border-transparent hover:border-[#dadce0]"
                title="Search Tools & Commands (⌘K)"
              >
                <Search className="w-3.5 h-3.5 text-[#5f6368] shrink-0" />
                <span className="flex-1 text-left text-[#5f6368] text-xs truncate">Search or jump to...</span>
                <kbd className="text-[10px] font-mono px-1.5 py-0.2 bg-white border border-[#dadce0] rounded text-[#5f6368] shadow-2xs">⌘K</kbd>
              </button>
            )}
          </div>

          {/* User Account, Tier Status & Actions */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Mobile Tool Search Trigger */}
            {onOpenToolSwitcher && (
              <button
                type="button"
                onClick={onOpenToolSwitcher}
                className="md:hidden p-2 text-[#5f6368] hover:text-[#202124] hover:bg-[#f1f3f4] rounded-full cursor-pointer"
                title="Search Tools..."
              >
                <Search className="w-4 h-4" />
              </button>
            )}

            {/* Real Data Source Target Host Selector */}
            <div className="relative hidden xl:block" data-nav-dropdown>
              <button
                type="button"
                onClick={() => setOpenDropdown(openDropdown === 'target' ? null : 'target')}
                className="flex items-center gap-2 text-xs bg-[#f8f9fa] hover:bg-[#f1f3f4] px-3 py-1 rounded-full border border-[#dadce0] text-[#3c4043] transition-colors cursor-pointer"
                title="Active Live Data Source"
              >
                <span className="w-2 h-2 rounded-full bg-[#188038] shrink-0" />
                <Globe className="w-3.5 h-3.5 text-[#1a73e8]" />
                <span className="font-normal text-[#5f6368]">Live Source:</span>
                <span className="font-medium text-[#202124]">
                  {selectedPreset === 'Jason Gibson Dev Portfolio' ? 'jasongibson.dev' : 'holisticgrowthmarketing.com'}
                </span>
                <ChevronDown className={`w-3 h-3 text-[#5f6368] transition-transform ${openDropdown === 'target' ? 'rotate-180' : ''}`} />
              </button>

              {openDropdown === 'target' && (
                <div className="absolute right-0 mt-1.5 w-72 bg-white border border-[#dadce0] rounded-xl shadow-lg py-1.5 z-50 animate-in fade-in-50 zoom-in-95">
                  <div className="px-3 py-1.5 text-[10px] uppercase font-semibold text-[#5f6368] tracking-wider border-b border-[#dadce0] flex items-center justify-between">
                    <span>Connected Real Data Sources</span>
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#e6f4ea] text-[#137333] font-mono">100% LIVE</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectPreset('Holistic Growth Marketing');
                      setOpenDropdown(null);
                    }}
                    className={`w-full text-left px-3 py-2.5 flex items-center justify-between text-xs transition-colors cursor-pointer ${
                      selectedPreset !== 'Jason Gibson Dev Portfolio' ? 'bg-[#e8f0fe] text-[#1967d2]' : 'text-[#3c4043] hover:bg-[#f8f9fa]'
                    }`}
                  >
                    <div>
                      <div className="font-medium text-[#202124] flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#188038]" />
                        <span>holisticgrowthmarketing.com</span>
                      </div>
                      <div className="text-[10px] text-[#5f6368] font-normal mt-0.5">
                        Live Production • Enterprise Search Intelligence
                      </div>
                    </div>
                    {selectedPreset !== 'Jason Gibson Dev Portfolio' && (
                      <span className="w-1.5 h-1.5 rounded-full bg-[#1a73e8]" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onSelectPreset('Jason Gibson Dev Portfolio');
                      setOpenDropdown(null);
                    }}
                    className={`w-full text-left px-3 py-2.5 flex items-center justify-between text-xs transition-colors cursor-pointer ${
                      selectedPreset === 'Jason Gibson Dev Portfolio' ? 'bg-[#e8f0fe] text-[#1967d2]' : 'text-[#3c4043] hover:bg-[#f8f9fa]'
                    }`}
                  >
                    <div>
                      <div className="font-medium text-[#202124] flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#188038]" />
                        <span>jasongibson.dev</span>
                      </div>
                      <div className="text-[10px] text-[#5f6368] font-normal mt-0.5">
                        Live Production • Principal Architect & Portfolio
                      </div>
                    </div>
                    {selectedPreset === 'Jason Gibson Dev Portfolio' && (
                      <span className="w-1.5 h-1.5 rounded-full bg-[#1a73e8]" />
                    )}
                  </button>
                </div>
              )}
            </div>

            {/* Plan / VIP Status CTA Button */}
            {isOwner ? (
              <div className="flex items-center gap-1.5">
                <span 
                  className="flex items-center gap-1.5 px-2.5 py-1 bg-[#fef7e0] border border-[#feefc3] text-[#b06000] rounded-full text-xs font-medium"
                  title="Super Admin: Full access"
                >
                  <Crown className="w-3.5 h-3.5 text-[#e37400] fill-[#e37400]" />
                  <span>Admin</span>
                </span>
                {onOpenBetaTestersModal && (
                  <button
                    type="button"
                    onClick={onOpenBetaTestersModal}
                    className="hidden sm:flex items-center gap-1.5 px-3 py-1 bg-[#f8f9fa] hover:bg-[#f1f3f4] text-[#3c4043] text-xs font-medium rounded-full border border-[#dadce0] transition-colors cursor-pointer"
                    title="Manage Test Users"
                  >
                    <UserPlus className="w-3.5 h-3.5 text-[#5f6368]" />
                    <span>Test Users</span>
                  </button>
                )}
              </div>
            ) : isBeta ? (
              <span 
                className="flex items-center gap-1.5 px-2.5 py-1 bg-[#e8f0fe] text-[#1967d2] border border-[#d2e3fc] rounded-full text-xs font-medium"
                title={`Test User: ${user?.crawlsRunCount || 0}/${user?.testerPermissions?.allowedCrawls ?? 5} Crawls Used`}
              >
                <Sparkles className="w-3.5 h-3.5 text-[#1a73e8]" />
                <span>Test User ({user?.crawlsRunCount || 0}/{user?.testerPermissions?.allowedCrawls ?? 5})</span>
              </span>
            ) : isAnnual && license ? (
              <button
                type="button"
                onClick={() => setActiveTab('executive')}
                className="flex items-center gap-1.5 px-3 py-1 bg-[#e8f0fe] hover:bg-[#d2e3fc] text-[#1967d2] rounded-full text-xs font-mono font-medium border border-[#d2e3fc] transition-colors cursor-pointer tabular-nums"
                title="Active 1-Year Non-Exclusive License"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#1a73e8]" />
                <span>1-Yr · {license.daysRemaining}d · {license.totalSeats} {license.totalSeats === 1 ? 'Seat' : 'Seats'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenSubscriptionModal('general')}
                className="flex items-center gap-1.5 px-3 py-1 bg-[#f8f9fa] hover:bg-[#f1f3f4] text-[#202124] rounded-full text-xs font-medium border border-[#dadce0] transition-colors cursor-pointer"
                title="1-Year License & PAYG Credits"
              >
                <span className="text-[#137333] font-mono font-medium tabular-nums">${(user?.balance ?? 0).toFixed(2)}</span>
                <span className="text-[#5f6368]">Credits / License</span>
              </button>
            )}

            {/* User Account / Auth Trigger */}
            {!mounted || !user ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onOpenAuthModal('signin')}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 text-[#3c4043] hover:text-[#202124] text-xs font-medium rounded-md hover:bg-[#f1f3f4] border border-[#dadce0] transition-colors cursor-pointer bg-white"
                  title="Sign in with Google Account"
                >
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24">
                    <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z"/>
                    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z"/>
                    <path fill="#FBBC05" d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.99 0 12s.45 3.82 1.25 5.42l4.03-3.15z"/>
                    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"/>
                  </svg>
                  <span>Sign in</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuthModal('signup')}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-md text-xs font-medium shadow-xs transition-colors cursor-pointer"
                >
                  <User className="w-3.5 h-3.5" />
                  <span>Free Trial</span>
                </button>
              </div>
            ) : (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setUserMenuOpen(!userMenuOpen)}
                  className="flex items-center gap-2 p-1.5 sm:px-2.5 sm:py-1 rounded-full border border-[#dadce0] bg-white hover:bg-[#f8f9fa] text-[#202124] text-xs font-medium transition-colors cursor-pointer"
                >
                  <div className="w-6 h-6 rounded-full bg-[#1a73e8] text-white flex items-center justify-center text-xs font-medium">
                    {user.name.charAt(0).toUpperCase()}
                  </div>
                  <span className="hidden sm:block font-medium truncate max-w-[100px]">
                    {user.name}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-[#5f6368]" />
                </button>

                {/* Dropdown Menu */}
                {userMenuOpen && (
                  <>
                    <div 
                      className="fixed inset-0 z-40"
                      onClick={() => setUserMenuOpen(false)}
                    />
                    <div className="absolute right-0 mt-2 w-64 bg-white rounded-xl border border-[#dadce0] shadow-lg py-2 z-50 animate-in fade-in-50 zoom-in-95">
                      <div className="px-4 py-2.5 border-b border-[#dadce0]">
                        <div className="text-xs font-semibold text-[#202124] truncate flex items-center gap-1.5">
                          <span>{user.name}</span>
                          {user.authProvider === 'google' && (
                            <span className="text-[10px] font-normal text-[#5f6368]">(Google)</span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#5f6368] truncate font-mono">
                          {user.email}
                        </div>
                        <div className="mt-2 flex items-center justify-between text-[11px]">
                          <span className="font-normal text-[#5f6368]">Account Type:</span>
                          {isOwner ? (
                            <span className="px-2 py-0.5 rounded-full bg-[#fef7e0] text-[#b06000] border border-[#feefc3] font-medium">
                              Admin VIP
                            </span>
                          ) : isBeta ? (
                            <span className="px-2 py-0.5 rounded-full bg-[#e8f0fe] text-[#1967d2] border border-[#d2e3fc] font-medium">
                              Beta Tester
                            </span>
                          ) : isAnnual && license ? (
                            <span className="px-2 py-0.5 rounded-full bg-[#e6f4ea] text-[#137333] font-medium font-mono">
                              1-Yr ({license.totalSeats} {license.totalSeats === 1 ? 'Seat' : 'Seats'})
                            </span>
                          ) : isPro ? (
                            <span className="px-2 py-0.5 rounded-full bg-[#e8f0fe] text-[#1967d2] font-medium">
                              Pay-As-You-Go
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-[#fef7e0] text-[#b06000] font-medium">
                              Free ({user.crawlsUsed}/1 Test Used)
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="p-1 space-y-0.5">
                        {isOwner && onOpenBetaTestersModal && (
                          <button
                            type="button"
                            onClick={() => {
                              setUserMenuOpen(false);
                              onOpenBetaTestersModal();
                            }}
                            className="w-full text-left px-3 py-2 text-xs text-[#1a73e8] hover:bg-[#f8fafd] rounded-md flex items-center gap-2 font-medium cursor-pointer"
                          >
                            <UserPlus className="w-4 h-4 text-[#1a73e8]" />
                            <span>Invite Beta Testers</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setUserMenuOpen(false);
                            onOpenSubscriptionModal('general');
                          }}
                          className="w-full text-left px-3 py-2 text-xs text-[#3c4043] hover:bg-[#f8f9fa] rounded-md flex items-center gap-2 font-medium cursor-pointer"
                        >
                          <Crown className="w-4 h-4 text-[#e37400]" />
                          <span>
                            {isOwner ? 'Subscription Details' : isBeta ? 'Beta Status Details' : isAnnual ? 'Manage 1-Yr License & Seats' : 'Activate 1-Yr License ($240)'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setUserMenuOpen(false);
                            onSignOut();
                          }}
                          className="w-full text-left px-3 py-2 text-xs text-[#d93025] hover:bg-[#fce8e6] rounded-md flex items-center gap-2 font-medium cursor-pointer"
                        >
                          <LogOut className="w-4 h-4" />
                          <span>Sign Out</span>
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Pure HTML/CSS/JS Standalone App Switcher */}
            <a
              href="/index.html"
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 bg-[#f8f9fa] hover:bg-[#f1f3f4] text-[#3c4043] text-xs font-medium rounded-full border border-[#dadce0] transition-colors whitespace-nowrap"
              title="Open Pure HTML, CSS & Vanilla JS Edition"
            >
              <FileCode2 className="w-3.5 h-3.5 text-[#1a73e8]" />
              <span>HTML/JS App</span>
            </a>

            {/* SuperAdmin Assistant Button */}
            {onOpenSuperAdminChat && (
              <button
                type="button"
                onClick={onOpenSuperAdminChat}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-[#f8fafd] text-[#1a73e8] text-xs font-medium rounded-full border border-[#dadce0] shadow-2xs transition-colors cursor-pointer"
                title="Open Gemini Assistant"
              >
                <Bot className="w-3.5 h-3.5 text-[#1a73e8]" />
                <span className="hidden sm:inline">Gemini AI</span>
              </button>
            )}

            <div className="hidden xl:block">
              {getStatusBadge()}
            </div>
          </div>
        </div>

        {/* Tier 3: Contextual Horizontal Tertiary Navigation Bar for the Active Side Menu Tool */}
        {(() => {
          const toolMeta = getSideToolMeta(activeTab);
          const tertiaryItems = toolMeta.tertiaryItems;
          const currentTertiary =
            tertiaryItems.find((item) => item.id === activeTertiaryTab) || tertiaryItems[0];

          return (
            <nav
              aria-label={`${toolMeta.title} sections`}
              className="relative border-t border-[#dadce0] bg-[#fcfcfd]"
              data-nav-dropdown
            >
              {/* Desktop & Tablet Tertiary Menu (md+) */}
              <div className="hidden md:flex items-center justify-between gap-4 min-h-[40px]">
                <div className="flex items-center gap-3 min-w-0">
                  {/* Side Menu Hierarchy Context (Tier 1 > Tier 2) */}
                  <div className="flex items-center gap-1.5 text-xs text-[#5f6368] pr-3 border-r border-[#dadce0] whitespace-nowrap shrink-0">
                    <span>{toolMeta.domainLabel}</span>
                    <ChevronRight className="w-3 h-3 text-[#80868b]" />
                    <span className="font-semibold text-[#202124]">{toolMeta.title}</span>
                  </div>

                  {/* Tier 3 Horizontal Tabs */}
                  <div className="flex items-center gap-1 flex-wrap" role="tablist">
                    {tertiaryItems.map((item) => {
                      const isActive = currentTertiary?.id === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="tab"
                          aria-selected={isActive}
                          title={item.description || item.label}
                          onClick={() => {
                            onSelectTertiaryTab(item.id);
                            setOpenDropdown(null);
                          }}
                          className={`px-3 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 border-b-2 ${
                            isActive
                              ? 'border-[#1a73e8] text-[#1967d2] bg-[#e8f0fe]/60'
                              : 'border-transparent text-[#5f6368] hover:text-[#202124] hover:bg-[#f1f3f4]/70'
                          }`}
                        >
                          <span>{item.label}</span>
                          {activeTab === 'results' && item.id === 'ALL' && summary.crawledPages > 0 && (
                            <span className="ml-1.5 font-mono tabular-nums text-[11px] text-[#5f6368]">
                              ({summary.crawledPages})
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Subtle Status Readout */}
                <div className="hidden xl:flex items-center gap-2 text-xs text-[#5f6368] whitespace-nowrap shrink-0">
                  {summary.status === 'running' && (
                    <span className="w-2 h-2 rounded-full bg-[#1e8e3e] animate-pulse" />
                  )}
                  <span>{summary.status === 'running' ? 'Crawling Live' : 'Engine Ready'}</span>
                </div>
              </div>

              {/* Mobile Tertiary Bar (< md) */}
              <div className="flex md:hidden items-center justify-between gap-2 py-1.5">
                <div className="flex items-center gap-1.5 min-w-0 text-xs">
                  <span className="text-[#5f6368] whitespace-nowrap shrink-0">{toolMeta.shortTitle}</span>
                  <ChevronRight className="w-3 h-3 text-[#80868b] shrink-0" />
                  <span className="font-medium text-[#1967d2] truncate">{currentTertiary?.label}</span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {onToggleSuperMenu && (
                    <button
                      type="button"
                      onClick={onToggleSuperMenu}
                      className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-[#dadce0] bg-white text-[#3c4043] hover:bg-[#f1f3f4] cursor-pointer whitespace-nowrap"
                    >
                      Side Menu
                    </button>
                  )}

                  {tertiaryItems.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setOpenDropdown(openDropdown === 'mobile' ? null : 'mobile')}
                      className={`flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                        openDropdown === 'mobile'
                          ? 'bg-[#1a73e8] text-white border-[#1a73e8]'
                          : 'bg-white text-[#3c4043] border-[#dadce0]'
                      }`}
                    >
                      {openDropdown === 'mobile' ? <X className="w-3.5 h-3.5" /> : <Menu className="w-3.5 h-3.5 text-[#1a73e8]" />}
                      <span>Sections</span>
                      <ChevronDown className={`w-3.5 h-3.5 transition-transform ${openDropdown === 'mobile' ? 'rotate-180' : ''}`} />
                    </button>
                  )}
                </div>
              </div>

              {/* Mobile Tertiary Section Selector */}
              {openDropdown === 'mobile' && (
                <div className="md:hidden absolute left-0 right-0 top-full mt-1 bg-white border border-[#dadce0] rounded-lg shadow-lg p-2 z-50 space-y-1">
                  <div className="px-2.5 py-1 text-[11px] font-medium text-[#5f6368] border-b border-[#eef1f4]">
                    {toolMeta.domainLabel} · {toolMeta.title}
                  </div>
                  {tertiaryItems.map((item) => {
                    const isActive = currentTertiary?.id === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onSelectTertiaryTab(item.id);
                          setOpenDropdown(null);
                        }}
                        className={`w-full text-left px-3 py-2.5 rounded-md flex items-center justify-between text-xs cursor-pointer min-h-[44px] ${
                          isActive ? 'bg-[#e8f0fe] text-[#1967d2] font-medium' : 'text-[#3c4043] hover:bg-[#f8f9fa]'
                        }`}
                      >
                        <div>
                          <div className="font-medium">{item.label}</div>
                          {item.description && (
                            <div className="text-[11px] text-[#5f6368] font-normal">{item.description}</div>
                          )}
                        </div>
                        {isActive && <span className="text-[11px] font-medium text-[#1a73e8]">Active</span>}
                      </button>
                    );
                  })}
                </div>
              )}
            </nav>
          );
        })()}
      </div>
    </header>
  );
}


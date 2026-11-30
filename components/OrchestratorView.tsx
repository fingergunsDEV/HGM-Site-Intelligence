'use client';

import React, { useState, useEffect } from 'react';
import {
  Cpu,
  Layers,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Clock,
  Send,
  Terminal,
  Play,
  Pause,
  RotateCcw,
  Sparkles,
  GitCommit,
  UserCheck,
  Users,
  Activity,
  ArrowDown,
  ArrowUp,
  Sliders,
  Scale,
  Zap,
  Target,
  Lock,
  Flame,
  ChevronRight,
  Crown
} from 'lucide-react';
import { getAceOrchestrator } from '@/lib/ace-orchestrator';
import { AceGlobalState, DualBusMessage } from '@/types/orchestrator';
import {
  useUserAccount,
  isOwnerUser,
  isAnnualLicenseActive,
  SUPER_ADMIN_EMAILS
} from '@/lib/auth-storage';

interface OrchestratorViewProps {
  onOpenSuperAdminChat?: () => void;
  onNavigateToDashboard?: () => void;
  onOpenSubscriptionModal?: (reason?: 'copy' | 'export' | 'limit' | 'general') => void;
  activeSubView?: string;
  onSubViewChange?: (view: string) => void;
}

export function OrchestratorView({
  onOpenSuperAdminChat,
  onNavigateToDashboard,
  onOpenSubscriptionModal,
  activeSubView,
  onSubViewChange
}: OrchestratorViewProps) {
  const currentUser = useUserAccount();
  const isSuperAdmin = isOwnerUser(currentUser);
  const isAnnualLicensed = isAnnualLicenseActive(currentUser);
  const [showAdminDiagnostics, setShowAdminDiagnostics] = useState(false);
  const hasAceAccess = isSuperAdmin || isAnnualLicensed || showAdminDiagnostics;

  const orchestrator = getAceOrchestrator();
  const [state, setState] = useState<AceGlobalState>(orchestrator.getState());
  const [busMessages, setBusMessages] = useState<DualBusMessage[]>(orchestrator.getBusMessages());
  const [internalBusFilter, setInternalBusFilter] = useState<'all' | 'southbound' | 'northbound'>('all');
  const busFilter: 'all' | 'southbound' | 'northbound' =
    activeSubView === 'all' || activeSubView === 'southbound' || activeSubView === 'northbound'
      ? activeSubView
      : internalBusFilter;
  const setBusFilter = (next: 'all' | 'southbound' | 'northbound') => {
    setInternalBusFilter(next);
    onSubViewChange?.(next);
  };
  const [cliInput, setCliInput] = useState('');
  const [cliOutput, setCliOutput] = useState<string>('ACE Command Shell Ready. Type /help for available commands.');
  const [newGoalInput, setNewGoalInput] = useState('');
  const [isInjectingGoal, setIsInjectingGoal] = useState(false);

  useEffect(() => {
    const unsubscribe = orchestrator.subscribe(newState => {
      setState(newState);
      setBusMessages(orchestrator.getBusMessages());
    });
    return () => unsubscribe();
  }, [orchestrator]);

  const handleRunCycle = () => {
    orchestrator.runCognitiveCycle('Manual turn triggered by operator.');
  };

  const handleExecuteCli = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!cliInput.trim()) return;

    const res = orchestrator.executeAdminCommand(cliInput);
    setCliOutput(`> ${cliInput}\n\n${res.output}`);
    setCliInput('');
  };

  const handleInjectGoal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGoalInput.trim()) return;
    orchestrator.executeAdminCommand(`/inject-goal "${newGoalInput}"`);
    setNewGoalInput('');
    setIsInjectingGoal(false);
  };

  const filteredBus = busMessages.filter(m => {
    if (busFilter === 'all') return true;
    return m.bus === busFilter;
  });

  // If user does not hold an active 1-Year Annual License or Super Admin status, present license unlock prompt
  if (!hasAceAccess) {
    return (
      <div className="space-y-6 animate-in fade-in duration-200">
        <div className="bg-white rounded-lg p-6 sm:p-8 border border-[#dadce0] text-[#202124]">
          <div className="max-w-2xl mx-auto space-y-5 text-center">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded bg-[#e8f0fe] border border-[#d2e3fc] text-[#1967d2] text-xs font-mono font-medium">
              <Lock className="w-3.5 h-3.5" />
              <span>1-Year Non-Exclusive License Module · 1 Seat Included</span>
            </div>

            <div className="space-y-2">
              <h2 className="text-2xl font-semibold tracking-tight text-[#202124]">
                ACE Cognitive Orchestrator
              </h2>
              <p className="text-xs sm:text-sm text-[#5f6368] leading-relaxed">
                Coordinate automated SEO remediation queues, southbound/northbound telemetry checks, and site-wide task execution across your domain with an active 1-Year Single-Seat License ($240/year).
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left text-xs">
              <div className="p-3.5 rounded-md bg-[#f8fafd] border border-[#dadce0] space-y-1">
                <div className="font-semibold text-[#202124]">6-Layer Hierarchy</div>
                <p className="text-[#5f6368]">Structured aspirational-to-task orchestration pipeline.</p>
              </div>
              <div className="p-3.5 rounded-md bg-[#f8fafd] border border-[#dadce0] space-y-1">
                <div className="font-semibold text-[#202124]">Dual-Bus Telemetry</div>
                <p className="text-[#5f6368]">Live northbound validation and southbound directives.</p>
              </div>
              <div className="p-3.5 rounded-md bg-[#f8fafd] border border-[#dadce0] space-y-1">
                <div className="font-semibold text-[#202124]">Fold-In Team Seats</div>
                <p className="text-[#5f6368]">1 seat included · Add extra seats (+$90/yr) on request.</p>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-center gap-3 flex-wrap">
              {onOpenSubscriptionModal && (
                <button
                  type="button"
                  onClick={() => onOpenSubscriptionModal('general')}
                  className="px-4 py-2 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-md text-xs font-medium cursor-pointer transition-colors"
                >
                  Unlock with 1-Year Single-Seat License ($240/yr)
                </button>
              )}
              {onNavigateToDashboard && (
                <button
                  type="button"
                  onClick={onNavigateToDashboard}
                  className="px-4 py-2 bg-white hover:bg-[#f1f3f4] text-[#3c4043] border border-[#dadce0] rounded-md text-xs font-medium cursor-pointer transition-colors"
                >
                  Return to Dashboard
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Interactive ACE Orchestrator Console
  return (
    <div className="space-y-6">
      {/* License / Admin Status Bar */}
      <div className="p-3 bg-[#e8f0fe] border border-[#d2e3fc] rounded-lg text-[#1967d2] text-xs flex items-center justify-between font-mono">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#1a73e8]" />
          <span>
            {isSuperAdmin
              ? 'SUPER ADMIN CONSOLE — ACE Orchestrator unlocked with full operational control.'
              : `1-YEAR LICENSED WORKSPACE (${currentUser?.licenseKey || 'ANNUAL'}) — Non-exclusive 1-seat orchestrator active.`}
          </span>
        </div>
        {showAdminDiagnostics && (
          <button
            type="button"
            onClick={() => setShowAdminDiagnostics(false)}
            className="px-3 py-1 bg-white text-[#1967d2] border border-[#d2e3fc] font-medium rounded hover:bg-[#f8fafd] transition-colors cursor-pointer"
          >
            Exit Preview
          </button>
        )}
      </div>

      {/* Top Cockpit KPI Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-slate-900 text-white p-4 rounded-xl border border-slate-800 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="font-mono">COGNITIVE TURN</span>
            <Activity className="w-3.5 h-3.5 text-cyan-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-cyan-300">
            Turn #{state.turn}
          </div>
          <div className="text-[11px] text-slate-400 flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            Loop active & synchronized
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-mono">ASPIRATIONAL LAW</span>
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">
            {state.mission_state.aspirational_alignment}%
          </div>
          <div className="text-[11px] text-emerald-600 font-medium">
            0 Drift / All Constraints Met
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-mono">BUILDER TEAM</span>
            <Zap className="w-3.5 h-3.5 text-amber-500" />
          </div>
          <div className="text-2xl font-bold text-slate-900">
            {state.agent_state.builder_throughput}%
          </div>
          <div className="text-[11px] text-slate-500">
            work-builder-1 & 2 throughput
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-mono">VALIDATOR ACCURACY</span>
            <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">
            {state.agent_state.validator_accuracy}%
          </div>
          <div className="text-[11px] text-blue-600 font-medium">
            audit-validator-1 sign-off rate
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-mono">CONTROL ACTIONS</span>
            <Sliders className="w-3.5 h-3.5 text-cyan-500" />
          </div>
          <div className="flex items-center gap-2 pt-2">
            <button
              type="button"
              onClick={handleRunCycle}
              className="flex-1 py-1.5 px-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors"
            >
              <Play className="w-3 h-3 text-cyan-400" />
              <span>Step Turn</span>
            </button>
            {onOpenSuperAdminChat && (
              <button
                type="button"
                onClick={onOpenSuperAdminChat}
                className="py-1.5 px-2.5 bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border border-cyan-200 rounded-lg text-xs font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors"
                title="Open Assistant"
              >
                <Sparkles className="w-3 h-3 text-cyan-600" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Dual-Bus Live Stream & Layer Hierarchy */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Layer Hierarchy (7 cols) */}
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 font-mono flex items-center gap-2">
                <Layers className="w-4 h-4 text-cyan-600" />
                <span>6-LAYER ACE COGNITIVE HIERARCHY</span>
              </h3>
              <p className="text-xs text-slate-500">
                Aspirational law flows Southbound (commands); reality telemetry flows Northbound (sensors).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsInjectingGoal(!isInjectingGoal)}
              className="px-3 py-1.5 bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border border-cyan-200 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Target className="w-3.5 h-3.5 text-cyan-600" />
              <span>Inject Goal</span>
            </button>
          </div>

          {/* Goal Injection Drawer */}
          {isInjectingGoal && (
            <form onSubmit={handleInjectGoal} className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2 animate-in fade-in">
              <label className="block text-xs font-semibold text-slate-700">
                Inject Top-Level Mission Goal (L2 Global Strategy):
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newGoalInput}
                  onChange={(e) => setNewGoalInput(e.target.value)}
                  placeholder="e.g. Optimize all missing Schema JSON-LD and eliminate duplicate H1s"
                  className="flex-1 px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-cyan-600"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 bg-slate-900 text-white rounded-lg text-xs font-bold hover:bg-slate-800 cursor-pointer"
                >
                  Send
                </button>
              </div>
            </form>
          )}

          {/* Layers Accordion / Stack */}
          <div className="space-y-2.5">
            {state.layers.map(layer => (
              <div
                key={layer.level}
                className={`p-3.5 rounded-xl border transition-all ${
                  layer.status === 'active'
                    ? 'border-cyan-500/40 bg-cyan-50/20'
                    : 'border-slate-200 bg-slate-50/50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-md bg-slate-900 text-white text-[11px] font-mono font-bold flex items-center justify-center">
                      L{layer.level}
                    </span>
                    <div>
                      <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                        <span>{layer.name}</span>
                        <span className={`text-[10px] px-1.5 py-0.2 rounded font-mono font-semibold ${
                          layer.status === 'active' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
                        }`}>
                          {layer.status}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {layer.description}
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs font-mono font-bold text-slate-800">
                      Turn #{layer.cycle_count}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {new Date(layer.last_updated).toLocaleTimeString()}
                    </div>
                  </div>
                </div>

                {layer.active_task && (
                  <div className="mt-2 text-[11px] bg-white p-2 rounded-lg border border-slate-200 text-slate-700 font-mono flex items-center justify-between">
                    <span className="truncate">Task: {layer.active_task}</span>
                    <span className="text-[10px] text-cyan-600 shrink-0 ml-2 font-bold">
                      telemetry: OK
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Dual-Bus Telemetry Stream & CLI Shell (5 cols) */}
        <div className="lg:col-span-5 space-y-4">
          {/* Dual Bus Stream */}
          <div className="bg-slate-900 rounded-xl border border-slate-800 text-white p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <h3 className="text-xs font-bold font-mono text-cyan-400 flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5" />
                <span>DUAL-BUS TELEMETRY</span>
              </h3>
              <div className="flex items-center gap-1 text-[10px] font-mono">
                <button
                  type="button"
                  onClick={() => setBusFilter('all')}
                  className={`px-2 py-0.5 rounded cursor-pointer ${busFilter === 'all' ? 'bg-slate-700 text-white font-bold' : 'text-slate-400'}`}
                >
                  ALL
                </button>
                <button
                  type="button"
                  onClick={() => setBusFilter('southbound')}
                  className={`px-2 py-0.5 rounded cursor-pointer ${busFilter === 'southbound' ? 'bg-indigo-600 text-white font-bold' : 'text-slate-400'}`}
                >
                  SOUTH ↓
                </button>
                <button
                  type="button"
                  onClick={() => setBusFilter('northbound')}
                  className={`px-2 py-0.5 rounded cursor-pointer ${busFilter === 'northbound' ? 'bg-emerald-600 text-white font-bold' : 'text-slate-400'}`}
                >
                  NORTH ↑
                </button>
              </div>
            </div>

            <div className="h-64 overflow-y-auto space-y-2 pr-1 text-xs font-mono">
              {filteredBus.length === 0 ? (
                <div className="text-slate-500 text-center py-8">No bus activity recorded yet.</div>
              ) : (
                filteredBus.map(msg => (
                  <div
                    key={msg.id}
                    className={`p-2 rounded border text-[11px] leading-tight ${
                      msg.bus === 'southbound'
                        ? 'bg-indigo-950/40 border-indigo-800/60 text-indigo-200'
                        : 'bg-emerald-950/40 border-emerald-800/60 text-emerald-200'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] opacity-75 mb-1">
                      <span className="font-bold flex items-center gap-1">
                        {msg.bus === 'southbound' ? <ArrowDown className="w-3 h-3 text-indigo-400" /> : <ArrowUp className="w-3 h-3 text-emerald-400" />}
                        {msg.from} → {msg.to}
                      </span>
                      <span>Turn #{msg.turn}</span>
                    </div>
                    <div className="font-semibold text-white">{msg.type}</div>
                    <div className="text-[10px] opacity-90 mt-0.5 line-clamp-2">
                      {typeof msg.payload === 'string' 
                        ? msg.payload 
                        : ((msg.payload as any)?.command || (msg.payload as any)?.summary || JSON.stringify(msg.payload))}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Admin Command CLI Shell */}
          <div className="bg-black rounded-xl border border-slate-800 p-4 space-y-3 text-white font-mono text-xs">
            <div className="flex items-center justify-between text-slate-400 text-[11px] border-b border-slate-800 pb-2">
              <span className="text-emerald-400 flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                ACE Diagnostic Shell
              </span>
              <span>v2.4-debug</span>
            </div>

            <div className="h-32 overflow-y-auto bg-slate-950 p-2 rounded border border-slate-900 text-slate-300 text-[11px] whitespace-pre-wrap">
              {cliOutput}
            </div>

            <form onSubmit={handleExecuteCli} className="flex gap-2">
              <span className="text-cyan-400 py-1.5">$</span>
              <input
                type="text"
                value={cliInput}
                onChange={(e) => setCliInput(e.target.value)}
                placeholder="/help, /status, /turn, /layers, /reset"
                className="flex-1 bg-transparent border-none text-white text-xs focus:outline-none placeholder:text-slate-600 font-mono"
              />
              <button
                type="submit"
                className="px-2.5 py-1 bg-cyan-600 hover:bg-cyan-500 text-slate-950 rounded text-xs font-bold cursor-pointer"
              >
                Run
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

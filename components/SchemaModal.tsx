'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { 
  X, 
  Copy, 
  Check, 
  Download, 
  Sparkles, 
  CheckCircle2, 
  FileCode2, 
  Layers, 
  Loader2,
  ExternalLink,
  Code,
  Lock,
  Crown,
  ShieldCheck,
  AlertTriangle,
  AlertOctagon,
  Wrench,
  Save,
  RotateCcw,
  CheckCircle,
  Info
} from 'lucide-react';
import { PageMetadata } from '@/types/site-intelligence';
import { validateJsonLdSchema, autoFixSchema, SchemaValidationResult } from '@/lib/schema-validator';

interface SchemaModalProps {
  page: PageMetadata | null;
  isOpen: boolean;
  onClose: () => void;
  onUpdateSchema?: (url: string, newSchema: Record<string, any>) => void;
  isPro?: boolean;
  onOpenSubscriptionModal?: (reason: 'copy' | 'export' | 'limit' | 'general') => void;
}

export function SchemaModal({ 
  page, 
  isOpen, 
  onClose, 
  onUpdateSchema,
  isPro = false,
  onOpenSubscriptionModal
}: SchemaModalProps) {
  const [copied, setCopied] = useState(false);
  const [isEnhancing, setIsEnhancing] = useState(false);
  const [customSchema, setCustomSchema] = useState<Record<string, any> | null>(null);
  const [viewMode, setViewMode] = useState<'code' | 'visual' | 'edit'>('code');
  const [rawJsonInput, setRawJsonInput] = useState<string>('');
  const [jsonParseError, setJsonParseError] = useState<string | null>(null);
  const [validationResult, setValidationResult] = useState<SchemaValidationResult | null>(null);
  const [showValidationPanel, setShowValidationPanel] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [isAutoFixing, setIsAutoFixing] = useState(false);

  const [prevUrl, setPrevUrl] = useState<string | null>(null);

  // Sync state during render when page or modal changes (React-recommended pattern)
  if (page && isOpen && page.url !== prevUrl) {
    setPrevUrl(page.url);
    const initialSchema = page.schemaJson || {};
    setCustomSchema(initialSchema);
    setRawJsonInput(JSON.stringify(initialSchema, null, 2));
    setJsonParseError(null);
    setSaveSuccess(false);
    const res = validateJsonLdSchema(initialSchema);
    setValidationResult(res);
    setShowValidationPanel(!res.isValid);
  }

  if (!isOpen || !page) return null;

  const currentSchema = customSchema || page.schemaJson || {};
  const schemaString = JSON.stringify(currentSchema, null, 2);

  const handleCopy = () => {
    if (!isPro) {
      if (onOpenSubscriptionModal) onOpenSubscriptionModal('copy');
      return;
    }
    const fullSnippet = `<script type="application/ld+json">\n${schemaString}\n</script>`;
    navigator.clipboard.writeText(fullSnippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    if (!isPro) {
      if (onOpenSubscriptionModal) onOpenSubscriptionModal('export');
      return;
    }
    const blob = new Blob([schemaString], { type: 'application/ld+json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const filename = `${page.url.replace(/https?:\/\//, '').replace(/[\/\?#]/g, '_')}.jsonld`;
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRunValidation = (schemaToValidate = currentSchema) => {
    let target = schemaToValidate;
    if (viewMode === 'edit') {
      try {
        target = JSON.parse(rawJsonInput);
        setJsonParseError(null);
      } catch (err: any) {
        setJsonParseError(`JSON Syntax Error: ${err.message}`);
        setValidationResult({
          isValid: false,
          errorCount: 1,
          warningCount: 0,
          issues: [{
            type: 'error',
            property: 'syntax',
            message: `Invalid JSON syntax: ${err.message}`,
            suggestion: 'Ensure quotes, braces, and commas are properly closed.',
            autoFixable: false
          }],
          entityType: 'SyntaxError',
          summaryMessage: 'JSON syntax is invalid and cannot be parsed.'
        });
        setShowValidationPanel(true);
        return;
      }
    }

    const res = validateJsonLdSchema(target);
    setValidationResult(res);
    setShowValidationPanel(true);
  };

  const handleAutoFixIssues = () => {
    setIsAutoFixing(true);
    try {
      const fixed = autoFixSchema(currentSchema, page);
      setCustomSchema(fixed);
      const str = JSON.stringify(fixed, null, 2);
      setRawJsonInput(str);
      setJsonParseError(null);

      const res = validateJsonLdSchema(fixed);
      setValidationResult(res);
      setShowValidationPanel(true);
    } catch (err) {
      console.error('Error auto-fixing schema:', err);
    } finally {
      setIsAutoFixing(false);
    }
  };

  const handleSaveSchema = () => {
    let schemaToSave = currentSchema;
    if (viewMode === 'edit') {
      try {
        schemaToSave = JSON.parse(rawJsonInput);
        setCustomSchema(schemaToSave);
        setJsonParseError(null);
      } catch (err: any) {
        setJsonParseError(`Cannot save: ${err.message}`);
        setShowValidationPanel(true);
        return;
      }
    }

    const res = validateJsonLdSchema(schemaToSave);
    setValidationResult(res);

    if (!res.isValid) {
      setShowValidationPanel(true);
    }

    if (onUpdateSchema) {
      onUpdateSchema(page.url, schemaToSave);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2500);
    }
  };

  const handleRawJsonChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const newVal = e.target.value;
    setRawJsonInput(newVal);
    try {
      const parsed = JSON.parse(newVal);
      setCustomSchema(parsed);
      setJsonParseError(null);
    } catch (err: any) {
      setJsonParseError(err.message);
    }
  };

  const handleFormatJson = () => {
    try {
      const parsed = JSON.parse(rawJsonInput);
      const formatted = JSON.stringify(parsed, null, 2);
      setRawJsonInput(formatted);
      setCustomSchema(parsed);
      setJsonParseError(null);
    } catch (err: any) {
      setJsonParseError(`Cannot format: ${err.message}`);
    }
  };

  const handleGeminiEnhance = async () => {
    setIsEnhancing(true);
    try {
      const res = await fetch('/api/ai-suggest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'fix-schema',
          pageData: page,
          existingSchema: currentSchema
        })
      });
      const data = await res.json();
      if (data?.schema) {
        setCustomSchema(data.schema);
        const str = JSON.stringify(data.schema, null, 2);
        setRawJsonInput(str);
        setJsonParseError(null);

        // Validate AI generated schema immediately
        const valRes = validateJsonLdSchema(data.schema);
        setValidationResult(valRes);
        setShowValidationPanel(true);

        if (onUpdateSchema) {
          onUpdateSchema(page.url, data.schema);
        }
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsEnhancing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#202124]/50 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-xl border border-[#dadce0] shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="p-4 sm:p-5 border-b border-[#dadce0] flex flex-wrap items-center justify-between gap-3 bg-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-[#e8f0fe] border border-[#d2e3fc] flex items-center justify-center text-[#1a73e8] shrink-0">
              <FileCode2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-semibold text-[#202124]">
                  JSON-LD Structured Data Schema
                </h3>
                {validationResult ? (
                  validationResult.isValid ? (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#e6f4ea] text-[#137333] border border-[#ceead6] flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3 text-[#137333]" />
                      Valid Schema.org ({validationResult.entityType})
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#fce8e6] text-[#c5221f] border border-[#fad2cf] flex items-center gap-1">
                      <AlertOctagon className="w-3 h-3 text-[#c5221f]" />
                      {validationResult.errorCount} Schema Issue{validationResult.errorCount > 1 ? 's' : ''}
                    </span>
                  )
                ) : (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#f1f3f4] text-[#5f6368] border border-[#dadce0] flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3 text-[#5f6368]" />
                    Unchecked
                  </span>
                )}
              </div>
              <p className="text-xs text-[#5f6368] font-mono truncate max-w-md sm:max-w-lg mt-0.5">
                {page.url}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* View Mode Switcher */}
            <div className="flex bg-[#f1f3f4] p-0.5 rounded-lg text-xs font-medium text-[#5f6368]">
              <button
                type="button"
                onClick={() => setViewMode('code')}
                className={`px-3 py-1 rounded-md transition-all cursor-pointer ${
                  viewMode === 'code' ? 'bg-white shadow-xs text-[#202124] font-semibold' : 'text-[#5f6368] hover:text-[#202124]'
                }`}
              >
                Code
              </button>
              <button
                type="button"
                onClick={() => setViewMode('edit')}
                className={`px-3 py-1 rounded-md transition-all cursor-pointer ${
                  viewMode === 'edit' ? 'bg-white shadow-xs text-[#202124] font-semibold' : 'text-[#5f6368] hover:text-[#202124]'
                }`}
              >
                Edit JSON
              </button>
              <button
                type="button"
                onClick={() => setViewMode('visual')}
                className={`px-3 py-1 rounded-md transition-all cursor-pointer ${
                  viewMode === 'visual' ? 'bg-white shadow-xs text-[#202124] font-semibold' : 'text-[#5f6368] hover:text-[#202124]'
                }`}
              >
                Visual Graph
              </button>
            </div>

            {/* Validate Schema Button */}
            <button
              type="button"
              onClick={() => handleRunValidation()}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-[#e8f0fe] hover:bg-[#d2e3fc] text-[#1a73e8] border border-[#c2e7ff] rounded-full text-xs font-medium transition-colors cursor-pointer"
              title="Run client-side JSON-LD validation check against Schema.org specs"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Validate Schema</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-[#5f6368] hover:text-[#202124] hover:bg-[#f1f3f4] rounded-lg transition-colors cursor-pointer"
              aria-label="Close modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Validation Result Banner (Highlighting missing properties or invalid structures) */}
        {showValidationPanel && validationResult && (
          <div className={`px-4 py-3 border-b text-xs transition-all ${
            validationResult.isValid 
              ? 'bg-[#e6f4ea]/70 border-[#ceead6] text-[#137333]' 
              : 'bg-[#fef7e0]/90 border-[#feefc3] text-[#202124]'
          }`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {validationResult.isValid ? (
                  <CheckCircle2 className="w-4 h-4 text-[#137333] shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-[#b06000] shrink-0" />
                )}
                <div>
                  <span className="font-semibold">
                    {validationResult.isValid ? 'Schema Validated: ' : 'Schema Validation Check: '}
                  </span>
                  <span>{validationResult.summaryMessage}</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {!validationResult.isValid && (
                  <button
                    type="button"
                    disabled={isAutoFixing}
                    onClick={handleAutoFixIssues}
                    className="flex items-center gap-1 px-2.5 py-1 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-md font-medium text-[11px] transition-colors cursor-pointer shadow-xs disabled:opacity-50"
                  >
                    <Wrench className="w-3 h-3" />
                    <span>Auto-Fix Missing Properties</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowValidationPanel(false)}
                  className="text-[#5f6368] hover:text-[#202124] p-1 rounded hover:bg-black/5"
                  title="Dismiss banner"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* List of validation issues */}
            {validationResult.issues.length > 0 && (
              <div className="mt-2.5 space-y-1.5 max-h-40 overflow-y-auto pr-1">
                {validationResult.issues.map((issue, idx) => (
                  <div 
                    key={idx} 
                    className={`p-2 rounded-md border flex items-start gap-2 ${
                      issue.type === 'error' 
                        ? 'bg-white/90 border-[#fad2cf] text-[#c5221f]' 
                        : 'bg-white/90 border-[#feefc3] text-[#7c4a03]'
                    }`}
                  >
                    {issue.type === 'error' ? (
                      <AlertOctagon className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[#d93025]" />
                    ) : (
                      <Info className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[#b06000]" />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-[11px] bg-black/5 px-1.5 py-0.2 rounded">
                          {issue.property}
                        </span>
                        <span className="text-[10px] uppercase font-bold tracking-wider px-1 rounded bg-black/5">
                          {issue.type === 'error' ? 'Missing / Required' : 'Recommended'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[#3c4043]">{issue.message}</p>
                      <p className="mt-0.5 text-[11px] text-[#5f6368] font-mono">Suggestion: {issue.suggestion}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Modal Body */}
        <div className="p-4 sm:p-5 flex-1 overflow-y-auto bg-[#fafbfc]">
          {viewMode === 'code' && (
            <div className="relative">
              <div className="text-[11px] font-mono text-[#dadce0] bg-[#202124] px-3.5 py-2 rounded-t-lg border-b border-[#3c4043] flex justify-between items-center">
                <span className="text-[#9aa0a6]">&lt;script type=&quot;application/ld+json&quot;&gt;</span>
                <span className="text-[#8ab4f8] font-medium bg-[#303134] px-2 py-0.5 rounded text-[10px]">
                  {currentSchema['@type'] || 'Entity'}
                </span>
              </div>
              <pre className="p-4 bg-[#202124] text-[#81c995] font-mono text-xs leading-relaxed overflow-x-auto rounded-b-lg border border-[#3c4043] max-h-[420px] select-all">
                {schemaString}
              </pre>
            </div>
          )}

          {viewMode === 'edit' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-[#5f6368] mb-1">
                <span>Direct JSON-LD Code Editor (live validation enabled)</span>
                <button
                  type="button"
                  onClick={handleFormatJson}
                  className="px-2 py-0.5 bg-white border border-[#dadce0] hover:bg-[#f1f3f4] text-[#3c4043] rounded text-[11px] font-medium cursor-pointer"
                >
                  Format JSON
                </button>
              </div>
              <textarea
                value={rawJsonInput}
                onChange={handleRawJsonChange}
                rows={16}
                spellCheck={false}
                className="w-full font-mono text-xs bg-[#202124] text-[#e8eaed] p-3.5 rounded-lg border border-[#3c4043] focus:border-[#1a73e8] focus:outline-hidden leading-relaxed resize-y max-h-[420px]"
                placeholder="Enter valid JSON-LD schema..."
              />
              {jsonParseError && (
                <div className="p-2 bg-[#fce8e6] border border-[#fad2cf] text-[#c5221f] text-xs rounded-md flex items-center gap-1.5">
                  <AlertOctagon className="w-3.5 h-3.5 shrink-0" />
                  <span>{jsonParseError}</span>
                </div>
              )}
            </div>
          )}

          {viewMode === 'visual' && (
            /* Visual Entity Explorer */
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 bg-white border border-[#dadce0] rounded-lg shadow-xs">
                  <span className="text-[10px] font-medium text-[#5f6368] uppercase tracking-wider">Primary Entity Type</span>
                  <div className="text-xs font-semibold text-[#1a73e8] mt-1 font-mono flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#1a73e8]"></span>
                    {currentSchema['@type']}
                  </div>
                  <div className="text-[11px] text-[#5f6368] font-mono mt-0.5 truncate">{currentSchema['@id'] || 'No @id URI'}</div>
                </div>

                <div className="p-3 bg-white border border-[#dadce0] rounded-lg shadow-xs">
                  <span className="text-[10px] font-medium text-[#5f6368] uppercase tracking-wider">Headline / Name</span>
                  <div className="text-xs font-semibold text-[#202124] mt-1 truncate">{currentSchema['headline'] || currentSchema['name'] || 'Untitled Entity'}</div>
                  <div className="text-[11px] text-[#5f6368] mt-0.5">{currentSchema['inLanguage'] || 'en-US'}</div>
                </div>
              </div>

              {currentSchema.publisher && (
                <div className="p-3 bg-white border border-[#dadce0] rounded-lg shadow-xs">
                  <span className="text-[10px] font-medium text-[#5f6368] uppercase tracking-wider">Publisher / Author Organization</span>
                  <div className="text-xs font-semibold text-[#202124] mt-1">
                    {typeof currentSchema.publisher === 'object' ? currentSchema.publisher.name : currentSchema.publisher}
                  </div>
                  <div className="text-xs text-[#1a73e8] font-mono mt-0.5 truncate">
                    {typeof currentSchema.publisher === 'object' ? currentSchema.publisher.url : ''}
                  </div>
                </div>
              )}

              {currentSchema.author && (
                <div className="p-3 bg-white border border-[#dadce0] rounded-lg shadow-xs">
                  <span className="text-[10px] font-medium text-[#5f6368] uppercase tracking-wider">Author Entity</span>
                  <div className="text-xs font-semibold text-[#202124] mt-1">
                    {typeof currentSchema.author === 'object' ? currentSchema.author.name : currentSchema.author}
                  </div>
                  <div className="text-xs text-[#5f6368] font-mono mt-0.5">
                    {typeof currentSchema.author === 'object' ? currentSchema.author['@type'] || 'Person' : 'Entity'}
                  </div>
                </div>
              )}

              {currentSchema.mainEntity && Array.isArray(currentSchema.mainEntity) && (
                <div className="p-3 bg-white border border-[#dadce0] rounded-lg shadow-xs space-y-2">
                  <span className="text-[10px] font-medium text-[#5f6368] uppercase tracking-wider">
                    FAQ Q&A Entities ({currentSchema.mainEntity.length} Questions)
                  </span>
                  {currentSchema.mainEntity.map((qa: any, idx: number) => (
                    <div key={idx} className="p-2.5 bg-[#f8fafd] border border-[#e8eaed] rounded-md text-xs">
                      <div className="font-medium text-[#202124]">{qa.name}</div>
                      <div className="text-[#5f6368] mt-1">{qa.acceptedAnswer?.text}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 sm:p-5 border-t border-[#dadce0] bg-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isEnhancing}
              onClick={handleGeminiEnhance}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-lg text-xs font-medium transition-all disabled:opacity-60 cursor-pointer shadow-xs"
            >
              {isEnhancing ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Enhancing with Gemini...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>AI Enhance Entity Graph</span>
                </>
              )}
            </button>

            {/* Save Schema Button */}
            <button
              type="button"
              onClick={handleSaveSchema}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-[#137333] hover:bg-[#0d652d] text-white rounded-lg text-xs font-medium transition-colors cursor-pointer shadow-xs"
              title="Save updated schema to this page"
            >
              {saveSuccess ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
              <span>{saveSuccess ? 'Schema Saved!' : 'Save Schema'}</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-[#f1f3f4] border border-[#dadce0] text-[#3c4043] rounded-lg text-xs font-medium transition-colors cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#137333]" /> : <Copy className="w-3.5 h-3.5 text-[#5f6368]" />}
              <span>{copied ? 'Copied Tag' : 'Copy <script>'}</span>
            </button>

            <button
              type="button"
              onClick={handleDownload}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-[#f1f3f4] border border-[#dadce0] text-[#3c4043] rounded-lg text-xs font-medium transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#5f6368]" />
              <span>Download .jsonld</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

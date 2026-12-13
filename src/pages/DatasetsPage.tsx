import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Database,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  FolderUp,
  ShoppingCart,
  Trash2,
  Upload,
} from 'lucide-react';
import { unzipSync, strFromU8 } from 'fflate';
import { OLIST_DATASET_SOURCE, OLIST_SCHEMAS } from '../olist/schema';
import type { ImportedOlistFile, OlistTableKey, StoredOlistTable } from '../olist/types';
import { ModalDialog } from '../components/UiPrimitives';

interface DatasetsPageProps {
  tables: Partial<Record<OlistTableKey, StoredOlistTable>>;
  importedFiles: ImportedOlistFile[];
  totalOrdersCount: number;
  dateSpanLabel: string | null;
  totalOperatingExpense: number;
  avgUtilizationPct: number;
  onImportTables: (parsedTables: StoredOlistTable[]) => Promise<void>;
  onLoadBenchmarkDataset: () => Promise<void>;
  onDeleteFile: (fileId: string) => Promise<void>;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function DatasetsPage({
  tables,
  importedFiles,
  totalOrdersCount,
  dateSpanLabel,
  totalOperatingExpense,
  avgUtilizationPct,
  onImportTables,
  onLoadBenchmarkDataset,
  onDeleteFile,
}: DatasetsPageProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [uploadFeedback, setUploadFeedback] = useState<{
    tone: 'success' | 'warning' | 'error';
    message: string;
  } | null>(null);

  const [previewTarget, setPreviewTarget] = useState<ImportedOlistFile | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ImportedOlistFile | null>(null);

  const handleLoadBenchmark = async () => {
    setProcessing(true);
    setUploadFeedback(null);
    try {
      await onLoadBenchmarkDataset();
      setUploadFeedback({
        tone: 'success',
        message: 'Generated & imported 10,500-record Olist-schema operational dataset (180 days, embedded volume spikes & normal-utilization delay surge regime).',
      });
    } catch (err) {
      setUploadFeedback({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Failed to load 10,500-record operational dataset.',
      });
    } finally {
      setProcessing(false);
    }
  };

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setProcessing(true);
    setUploadFeedback(null);

    try {
      const { validateAndBuildOlistTable } = await import('../olist/csvParser');
      const results: StoredOlistTable[] = [];

      for (const file of Array.from(fileList)) {
        const lower = file.name.toLowerCase();
        if (lower.endsWith('.zip')) {
          const buf = new Uint8Array(await file.arrayBuffer());
          const unzipped = unzipSync(buf);
          for (const [entryName, entryData] of Object.entries(unzipped)) {
            if (!entryName.toLowerCase().endsWith('.csv') || entryName.startsWith('__MACOSX')) continue;
            const csvText = strFromU8(entryData);
            const cleanName = entryName.split(/[/\\]/).pop() ?? entryName;
            results.push(
              validateAndBuildOlistTable({
                fileName: cleanName,
                fileSizeBytes: entryData.byteLength,
                csvText,
              })
            );
          }
        } else if (lower.endsWith('.csv')) {
          const csvText = await file.text();
          results.push(
            validateAndBuildOlistTable({
              fileName: file.name,
              fileSizeBytes: file.size,
              csvText,
            })
          );
        } else {
          setUploadFeedback({
            tone: 'error',
            message: `Unsupported file "${file.name}". Please upload Olist .csv or .zip files.`,
          });
        }
      }

      if (results.length > 0) {
        await onImportTables(results);
        const validCount = results.filter((r) => r.meta.validationStatus === 'Valid').length;
        const invalidCount = results.filter((r) => r.meta.validationStatus === 'Invalid').length;
        const warnCount = results.filter((r) => r.meta.validationStatus === 'Warnings').length;

        if (invalidCount > 0 && validCount === 0) {
          setUploadFeedback({
            tone: 'error',
            message: `${invalidCount} file(s) failed Olist schema validation. Inspect the validation issues below.`,
          });
        } else if (invalidCount > 0 || warnCount > 0) {
          setUploadFeedback({
            tone: 'warning',
            message: `Processed ${results.length} file(s): ${validCount} valid, ${warnCount} with warnings, ${invalidCount} invalid.`,
          });
        } else {
          setUploadFeedback({
            tone: 'success',
            message: `Successfully validated and imported ${validCount} Olist CSV file(s).`,
          });
        }
      }
    } catch (err) {
      setUploadFeedback({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Failed to parse uploaded files.',
      });
    } finally {
      setProcessing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDownloadCsv = (file: ImportedOlistFile) => {
    const stored = file.tableKey ? tables[file.tableKey] : undefined;
    const rows = stored?.rows ?? file.previewRows;
    if (!rows || rows.length === 0 || file.headers.length === 0) return;

    const escapeCell = (v: string) =>
      v.includes(',') || v.includes('"') || v.includes('\n') ? `"${v.replace(/"/g, '""')}"` : v;
    const lines = [
      file.headers.map(escapeCell).join(','),
      ...rows.map((r) => file.headers.map((h) => escapeCell(r[h] ?? '')).join(',')),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.fileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  const validTableCount = Object.keys(tables).length;

  return (
    <div className="space-y-5 animate-view-fade">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#F3F4F6]">Dataset Management</h1>
          <p className="text-xs sm:text-sm text-[#9CA3AF] mt-0.5">
            Upload, validate, and manage your Olist Brazilian E-Commerce CSV files ({OLIST_DATASET_SOURCE.license})
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleLoadBenchmark()}
            disabled={processing}
            className="biz-btn-secondary biz-press inline-flex items-center gap-2 px-4 py-2.5 rounded-md text-xs sm:text-sm font-semibold min-h-[40px]"
          >
            <Database className="w-4 h-4 text-[#FF5533]" />
            <span>{processing ? 'Processing...' : 'Load 10,500-Record Dataset'}</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={processing}
            className="biz-btn-primary inline-flex items-center gap-2 px-4 py-2.5 rounded-md text-xs sm:text-sm min-h-[40px]"
          >
            <Upload className="w-4 h-4" />
            <span>{processing ? 'Validating CSVs...' : '+ Upload Dataset'}</span>
          </button>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".csv,.zip"
        aria-label="Select Olist CSV or ZIP files"
        className="hidden"
        onChange={(e) => void handleFiles(e.target.files)}
      />

      {uploadFeedback && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs sm:text-sm flex items-start gap-2.5 ${
            uploadFeedback.tone === 'success'
              ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-300'
              : uploadFeedback.tone === 'warning'
                ? 'bg-amber-500/12 border-amber-500/30 text-amber-300'
                : 'bg-rose-500/12 border-rose-500/30 text-rose-300'
          }`}
        >
          {uploadFeedback.tone === 'success' ? (
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          )}
          <span>{uploadFeedback.message}</span>
        </div>
      )}

      {/* Top Split: Dropzone + Dataset Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            void handleFiles(e.dataTransfer.files);
          }}
          className={`lg:col-span-7 rounded-xl p-5 sm:p-6 border-2 border-dashed flex flex-col items-center justify-center text-center transition-all duration-200 min-h-[210px] ${
            dragging
              ? 'border-[#FF5533] bg-[#FF5533]/10 backdrop-blur-md scale-[1.005]'
              : 'border-white/[0.15] biz-glass-banner'
          }`}
        >
          <div className="w-12 h-12 rounded-xl bg-[#FF5533]/15 border border-[#FF5533]/30 text-[#FF5533] flex items-center justify-center mb-3 animate-ambient-float">
            <FolderUp className="w-6 h-6" />
          </div>
          <p className="text-sm font-semibold text-[#F3F4F6]">
            Drag &amp; drop your Olist CSV or ZIP files here
          </p>
          <p className="text-xs text-[#9CA3AF] mt-1">
            or{' '}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="text-[#FF5533] font-semibold hover:underline"
            >
              click to browse files
            </button>
          </p>
          <div className="mt-3 text-[11px] text-[#9CA3AF]">
            Supported: Official Olist <code className="font-mono text-[#E5E7EB]">.csv</code> or <code className="font-mono text-[#E5E7EB]">.zip</code> · Multi-file supported · Validates headers &amp; malformed rows
          </div>
        </div>

        <div className="lg:col-span-5 biz-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display text-base font-bold text-[#F3F4F6]">Dataset Summary</h2>
            <a
              href={OLIST_DATASET_SOURCE.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-mono text-[#FF5533] hover:underline inline-flex items-center gap-1"
            >
              <span>Kaggle Source</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <div className="p-2.5 sm:p-3 rounded-lg biz-glass-subtle">
              <div className="w-8 h-8 rounded-lg bg-violet-500/15 text-violet-400 flex items-center justify-center mb-2">
                <Database className="w-4 h-4" />
              </div>
              <div className="font-display text-lg sm:text-xl font-bold text-[#F3F4F6] tabular-nums">{validTableCount} / 9</div>
              <div className="text-[11px] font-mono text-[#9CA3AF]">Tables</div>
            </div>

            <div className="p-2.5 sm:p-3 rounded-lg biz-glass-subtle">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/15 text-emerald-400 flex items-center justify-center mb-2">
                <ShoppingCart className="w-4 h-4" />
              </div>
              <div className="font-display text-lg sm:text-xl font-bold text-[#F3F4F6] tabular-nums">
                {totalOrdersCount.toLocaleString()}
              </div>
              <div className="text-[11px] font-mono text-[#9CA3AF]">Orders</div>
            </div>

            <div className="p-2.5 sm:p-3 rounded-lg biz-glass-subtle">
              <div className="w-8 h-8 rounded-lg bg-[#FF5533]/15 text-[#FF5533] flex items-center justify-center mb-2">
                <Calendar className="w-4 h-4" />
              </div>
              <div className="text-xs sm:text-sm font-bold text-[#F3F4F6] font-mono tabular-nums leading-tight mt-1">
                {dateSpanLabel ?? '—'}
              </div>
              <div className="text-[11px] font-mono text-[#9CA3AF] mt-0.5">Period</div>
            </div>
          </div>

          <p className="text-[11px] text-[#9CA3AF] mt-3 pt-3 border-t border-white/[0.08]">
            {totalOrdersCount > 0
              ? `Op Expense: R$ ${totalOperatingExpense.toLocaleString(undefined, { maximumFractionDigits: 0 })} · Avg Utilization: ${avgUtilizationPct.toFixed(1)}% · `
              : ''}
            {OLIST_DATASET_SOURCE.name} ({OLIST_DATASET_SOURCE.license}).
          </p>
        </div>
      </div>

      {/* Expected Olist 9-File Schema Checklist */}
      <div className="biz-card p-5">
        <h2 className="font-display text-sm font-bold text-[#F3F4F6] mb-3">
          Expected Olist Source Files ({validTableCount} of 9 verified)
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {OLIST_SCHEMAS.map((spec) => {
            const loaded = tables[spec.key];
            return (
              <div
                key={spec.key}
                className={`p-3 rounded-lg border text-xs flex items-start justify-between gap-2 ${
                  loaded
                    ? 'bg-emerald-500/10 border-emerald-500/30'
                    : 'bg-white/[0.02] border-white/[0.08]'
                }`}
              >
                <div className="min-w-0">
                  <div className="font-mono font-semibold text-[#F3F4F6] truncate">{spec.expectedFilename}</div>
                  <div className="text-[11px] text-[#9CA3AF] mt-0.5">
                    {loaded
                      ? `${loaded.meta.rowCount.toLocaleString()} rows · ${loaded.meta.columnCount} cols`
                      : spec.label}
                  </div>
                </div>
                <span
                  className={`text-[11px] font-mono font-semibold shrink-0 ${
                    loaded ? 'text-emerald-400' : 'text-[#6B7280]'
                  }`}
                >
                  {loaded ? 'Loaded' : 'Missing'}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Imported Files Table */}
      <div className="biz-card p-5">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="font-display text-base font-bold text-[#F3F4F6]">Imported Files</h2>
          <span className="text-xs font-mono text-[#9CA3AF]">{importedFiles.length} file record(s)</span>
        </div>

        {importedFiles.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#9CA3AF]">
            No CSV files imported yet. Drop any Olist CSV above or click <strong className="text-[#F3F4F6]">+ Upload Dataset</strong>.
          </div>
        ) : (
          <>
            {/* Mobile Stacked Cards */}
            <div className="sm:hidden space-y-2.5">
              {importedFiles.map((file, idx) => (
                <div
                  key={`mob-${file.id}`}
                  className="p-3.5 rounded-xl biz-glass-subtle space-y-2.5 animate-card-stagger"
                  style={{ '--stagger': idx } as React.CSSProperties}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileSpreadsheet className="w-4 h-4 text-[#FF5533] shrink-0" />
                      <span className="font-mono text-xs font-semibold text-[#F3F4F6] truncate">{file.fileName}</span>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-semibold shrink-0 ${
                        file.validationStatus === 'Valid'
                          ? 'text-emerald-400'
                          : file.validationStatus === 'Warnings'
                            ? 'text-amber-400'
                            : 'text-rose-400'
                      }`}
                    >
                      {file.validationStatus === 'Valid' ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <AlertCircle className="w-3.5 h-3.5" />
                      )}
                      <span>{file.validationStatus}</span>
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#9CA3AF] font-mono tabular-nums">
                    <span>{file.rowCount.toLocaleString()} × {file.columnCount}</span>
                    <span>{formatBytes(file.fileSizeBytes)}</span>
                  </div>
                  {file.issues.length > 0 && (
                    <div className="p-2 rounded-lg bg-amber-500/12 border border-amber-500/30 text-[11px] text-amber-300 space-y-1">
                      {file.issues.map((iss, iIdx) => (
                        <div key={iIdx} className="flex items-start gap-1.5">
                          <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                          <span>{iss.message}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/[0.08]">
                    <button
                      type="button"
                      onClick={() => setPreviewTarget(file)}
                      className="biz-btn-secondary biz-press inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold min-h-[38px]"
                    >
                      <Eye className="w-3.5 h-3.5 text-[#FF5533]" />
                      <span>Preview</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadCsv(file)}
                      disabled={file.rowCount === 0}
                      className="biz-btn-secondary biz-press inline-flex items-center gap-1 px-3 py-1.5 rounded-lg disabled:opacity-40 text-xs font-semibold min-h-[38px]"
                    >
                      <Download className="w-3.5 h-3.5 text-[#FF5533]" />
                      <span>CSV</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(file)}
                      aria-label={`Delete ${file.fileName}`}
                      className="biz-press inline-flex items-center justify-center p-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-400 min-h-[38px] min-w-[38px]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/[0.08] biz-label">
                    <th className="py-2.5 pr-4">File Name</th>
                    <th className="py-2.5 px-3">File Size</th>
                    <th className="py-2.5 px-3">Rows</th>
                    <th className="py-2.5 px-3">Validation Status</th>
                    <th className="py-2.5 px-3">Import Date</th>
                    <th className="py-2.5 pl-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] text-xs">
                  {importedFiles.map((file) => (
                    <React.Fragment key={file.id}>
                      <tr className="hover:bg-white/[0.03] transition-colors">
                        <td className="py-3 pr-4 font-mono font-medium text-[#F3F4F6]">
                          <div className="flex items-center gap-2">
                            <FileSpreadsheet className="w-4 h-4 text-[#FF5533] shrink-0" />
                            <span>{file.fileName}</span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-[#9CA3AF] font-mono tabular-nums whitespace-nowrap">
                          {formatBytes(file.fileSizeBytes)}
                        </td>
                        <td className="py-3 px-3 text-[#D1D5DB] font-mono tabular-nums whitespace-nowrap">
                          {file.rowCount.toLocaleString()} × {file.columnCount}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 font-semibold ${
                              file.validationStatus === 'Valid'
                                ? 'text-emerald-400'
                                : file.validationStatus === 'Warnings'
                                  ? 'text-amber-400'
                                  : 'text-rose-400'
                            }`}
                          >
                            {file.validationStatus === 'Valid' ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : (
                              <AlertCircle className="w-3.5 h-3.5" />
                            )}
                            <span>{file.validationStatus}</span>
                          </span>
                        </td>
                        <td className="py-3 px-3 text-[#9CA3AF] font-mono whitespace-nowrap">
                          {new Date(file.importedAt).toLocaleString()}
                        </td>
                        <td className="py-3 pl-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setPreviewTarget(file)}
                              title={`Preview ${file.fileName}`}
                              aria-label={`Preview ${file.fileName}`}
                              className="biz-press p-2 rounded-lg text-[#FF5533] hover:bg-[#FF5533]/10"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownloadCsv(file)}
                              disabled={file.rowCount === 0}
                              title={`Download ${file.fileName}`}
                              aria-label={`Download ${file.fileName}`}
                              className="biz-press p-2 rounded-lg text-[#FF5533] hover:bg-[#FF5533]/10 disabled:opacity-40"
                            >
                              <Download className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(file)}
                              title={`Delete ${file.fileName}`}
                              aria-label={`Delete ${file.fileName}`}
                              className="biz-press p-2 rounded-lg text-rose-400 hover:bg-rose-500/12"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                      {file.issues.length > 0 && (
                        <tr className="bg-amber-500/10">
                          <td colSpan={6} className="py-2 px-4 text-[11px] text-amber-200 space-y-1">
                            {file.issues.map((iss, idx) => (
                              <div key={idx} className="flex items-start gap-1.5">
                                <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                                <span>{iss.message}</span>
                              </div>
                            ))}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Preview Modal */}
      <ModalDialog
        open={previewTarget !== null}
        onClose={() => setPreviewTarget(null)}
        title={previewTarget ? `Preview: ${previewTarget.fileName}` : 'Preview'}
        subtitle={
          previewTarget
            ? `Showing first ${Math.min(20, previewTarget.previewRows.length)} of ${previewTarget.rowCount.toLocaleString()} parsed rows`
            : undefined
        }
        maxWidthClass="max-w-5xl"
      >
        {previewTarget && (
          <div className="overflow-x-auto border border-white/[0.08] rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#1A1C23] border-b border-white/[0.08]">
                <tr>
                  {previewTarget.headers.map((h) => (
                    <th key={h} className="py-2 px-3 font-mono font-semibold text-[#E5E7EB] whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {previewTarget.previewRows.slice(0, 20).map((row, idx) => (
                  <tr key={idx} className="hover:bg-white/[0.03]">
                    {previewTarget.headers.map((h) => (
                      <td key={h} className="py-2 px-3 font-mono text-[#9CA3AF] whitespace-nowrap max-w-[220px] truncate">
                        {row[h] ?? ''}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </ModalDialog>

      {/* Delete Confirmation Modal */}
      <ModalDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Confirm Dataset Removal"
        maxWidthClass="max-w-md"
      >
        {deleteTarget && (
          <div className="space-y-4">
            <p className="text-sm text-[#9CA3AF]">
              Are you sure you want to remove <strong className="font-mono text-[#F3F4F6]">{deleteTarget.fileName}</strong> from your BusinessAI workspace? All derived analytics will recalculate immediately.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="biz-btn-secondary px-4 py-2 rounded-lg text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const id = deleteTarget.id;
                  setDeleteTarget(null);
                  await onDeleteFile(id);
                }}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold"
              >
                Delete File
              </button>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}

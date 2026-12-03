import React, { useEffect, useState } from 'react';
import { Maximize2, Receipt, X } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { t } from '../i18n/translations';
import { formatNumber } from '../utils/hijri';

function useReceiptObjectUrl(receiptBlobId?: string) {
  const { getReceiptRecord } = useFinance();
  const [url, setUrl] = useState<string | null>(null);
  const [meta, setMeta] = useState<{ sizeBytes?: number; width?: number; height?: number; mimeType?: string } | null>(null);

  useEffect(() => {
    if (!receiptBlobId) {
      setUrl(null);
      setMeta(null);
      return;
    }

    let active = true;
    let createdUrl: string | null = null;

    (async () => {
      const record = await getReceiptRecord(receiptBlobId);
      if (!active || !record) return;
      if (record.blob) {
        createdUrl = URL.createObjectURL(record.blob);
        setUrl(createdUrl);
      } else if (record.dataUrl) {
        setUrl(record.dataUrl);
      }
      setMeta({
        sizeBytes: record.sizeBytes ?? record.blob?.size,
        width: record.width,
        height: record.height,
        mimeType: record.mimeType,
      });
    })();

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [receiptBlobId, getReceiptRecord]);

  return { url, meta };
}

interface ReceiptThumbnailProps {
  receiptBlobId: string;
  onOpen: () => void;
}

export const ReceiptThumbnail: React.FC<ReceiptThumbnailProps> = ({ receiptBlobId, onOpen }) => {
  const { prefs } = useFinance();
  const { url, meta } = useReceiptObjectUrl(receiptBlobId);

  if (!url) return null;

  const kb = meta?.sizeBytes ? Math.max(1, Math.round(meta.sizeBytes / 1024)) : null;

  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full items-center justify-between gap-3 rounded-2xl bg-[var(--bg-grouped)] p-2.5 text-start transition-colors hover:bg-[var(--bg-tertiary)]/50"
      aria-label={t(prefs.language, 'receiptViewFull')}
    >
      <div className="flex min-w-0 items-center gap-3">
        <img
          src={url}
          alt={t(prefs.language, 'receiptAttached')}
          className="h-14 w-14 shrink-0 rounded-xl border border-[var(--separator)] bg-white object-cover"
        />
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--label-primary)]">
            <Receipt size={14} className="text-[var(--tint-blue)]" aria-hidden="true" />
            <span>{t(prefs.language, 'receiptAttached')}</span>
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--label-secondary)] tabular-nums">
            {kb !== null
              ? `${formatNumber(kb, prefs.language, prefs.numeralStyle, { maximumFractionDigits: 0 })} KB`
              : ''}
            {meta?.width && meta?.height ? ` · ${meta.width}×${meta.height}` : ''}
          </div>
        </div>
      </div>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--tint-blue)]/12 text-[var(--tint-blue)]">
        <Maximize2 size={16} aria-hidden="true" />
      </span>
    </button>
  );
};

interface ReceiptLightboxModalProps {
  receiptBlobId: string | null;
  onClose: () => void;
}

export const ReceiptLightboxModal: React.FC<ReceiptLightboxModalProps> = ({
  receiptBlobId,
  onClose,
}) => {
  const { prefs } = useFinance();
  const { url, meta } = useReceiptObjectUrl(receiptBlobId ?? undefined);

  if (!receiptBlobId || !url) return null;

  const kb = meta?.sizeBytes ? Math.max(1, Math.round(meta.sizeBytes / 1024)) : null;

  return (
    <div
      className="fixed inset-0 z-[70] flex flex-col items-center justify-center bg-black/90 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t(prefs.language, 'receiptViewFull')}
      onClick={onClose}
    >
      <div
        className="flex w-full max-w-3xl items-center justify-between pb-3 text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 text-xs font-medium text-white/80 tabular-nums">
          <span>{t(prefs.language, 'receiptAttached')}</span>
          {(kb !== null || meta?.mimeType) && (
            <span dir="ltr" className="inline-block opacity-85">
              {[
                kb !== null ? `${kb} KB` : null,
                meta?.mimeType ? meta.mimeType.replace('image/', '').toUpperCase() : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t(prefs.language, 'close')}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
        >
          <X size={20} />
        </button>
      </div>

      <div
        className="flex max-h-[82vh] w-full max-w-3xl items-center justify-center overflow-hidden rounded-2xl bg-black/40"
        onClick={(e) => e.stopPropagation()}
      >
        <img
          src={url}
          alt={t(prefs.language, 'receiptViewFull')}
          className="max-h-[82vh] w-auto max-w-full rounded-xl object-contain"
        />
      </div>
    </div>
  );
};

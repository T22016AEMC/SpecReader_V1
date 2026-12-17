import React, {useRef, useState} from 'react';

/**
 * Bulk upload zone of page 1 (v1.4.4 stop 2): drop or pick several spectrum files at once; the program decides which slot each one belongs to.
 * The six original slots keep their own `input[type=file]`; this zone deliberately has NO input element in the page (the picker input is created only when the zone is clicked),
 * so the page still holds exactly six file inputs in the same order.
 */
export type BulkItemState = 'READING' | 'DONE' | 'PICK' | 'REPLACE' | 'SKIPPED' | 'ERROR';

export interface BulkItem {
  id: number;
  fileName: string;
  state: BulkItemState;
  /** Short label of the slot the file went (or would go) to, e.g. 「¹H」. */
  slotLabel?: string;
  /** One line shown after the file name: why / where / what to do. */
  message: string;
}

export interface BulkSlotOption {id: string; shortLabel: string}

export const BULK_ACCEPT = '.csv,.txt,.jdx,.dx,.jcamp,.xls,.xlsx,.png,.jpg,.jpeg,.webp';

export function BulkUploadZone(p: {
  items: BulkItem[];
  slots: BulkSlotOption[];
  onFiles: (files: File[]) => void;
  onPick: (itemId: number, slotId: string) => void;
  onReplace: (itemId: number, replace: boolean) => void;
  onClear: () => void;
  /** v1.4.4 stop 4: once a file is loaded the zone shrinks to one line 「＋再加入圖譜」 (the explanation stays in the page, visually hidden). */
  compact?: boolean;
}) {
  const [over, setOver] = useState(false);
  const dragDepth = useRef(0);
  // The input lives only while the file dialog is open: a detached element, never part of the page.
  const openPicker = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.accept = BULK_ACCEPT;
    input.onchange = () => {
      const files = Array.from(input.files ?? []);
      if (files.length) p.onFiles(files);
    };
    input.click();
  };
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    dragDepth.current = 0;
    setOver(false);
    const files = Array.from(e.dataTransfer?.files ?? []);
    if (files.length) p.onFiles(files);
  };
  const stateTone: Record<BulkItemState, string> = {
    READING: 'text-slate-400',
    DONE: 'text-emerald-300',
    PICK: 'text-amber-300',
    REPLACE: 'text-amber-300',
    SKIPPED: 'text-slate-400',
    ERROR: 'text-rose-300',
  };
  return (
    <section data-testid="bulk-upload" aria-label="批次上傳光譜" className="space-y-1.5">
      <div
        role="button"
        tabIndex={0}
        data-testid="bulk-upload-zone"
        data-dragover={over ? 'true' : 'false'}
        aria-label="批次上傳：點此選檔或把多個光譜檔拖進來"
        onClick={openPicker}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPicker(); } }}
        onDragEnter={e => { e.preventDefault(); dragDepth.current += 1; setOver(true); }}
        onDragOver={e => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }}
        onDragLeave={() => { dragDepth.current = Math.max(0, dragDepth.current - 1); if (dragDepth.current === 0) setOver(false); }}
        onDrop={onDrop}
        data-compact={p.compact ? 'true' : 'false'}
        title={p.compact ? '點這裡選檔，或把圖片／數值檔拖進來；程式依檔名與圖上的座標軸文字分到 IR、¹H、¹³C、MS 的位置，不確定時由你選。' : undefined}
        className={`flex cursor-pointer flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-xl border-2 border-dashed px-4 text-center text-xs transition ${p.compact ? 'py-1.5' : 'py-3'} ${
          over ? 'border-cyan-400 bg-cyan-950/50 text-cyan-100' : 'border-slate-700 bg-slate-900/60 text-slate-300 hover:border-cyan-600 hover:bg-slate-900'
        }`}
      >
        <span className={`font-bold text-cyan-300 ${p.compact ? 'text-xs' : 'text-sm'}`}>{p.compact ? '＋再加入圖譜' : '一次放入多個光譜'}</span>
        <span className={p.compact ? 'sr-only' : undefined}>點這裡選檔，或把圖片／數值檔拖進來；程式依檔名與圖上的座標軸文字分到 IR、¹H、¹³C、MS 的位置，不確定時由你選。</span>
      </div>
      {p.items.length > 0 && (
        <div data-testid="bulk-upload-list" className="space-y-1 rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-300">本次放入的檔案</span>
            <button type="button" data-testid="bulk-upload-clear" onClick={p.onClear} className="rounded border border-slate-700 px-2 py-0.5 text-slate-300 hover:bg-slate-800">清除清單</button>
          </div>
          <ul className="space-y-1">
            {p.items.map(item => (
              <li key={item.id} data-testid={`bulk-item-${item.id}`} data-state={item.state} data-slot={item.slotLabel ?? ''} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="max-w-[11rem] truncate font-mono text-slate-200" title={item.fileName}>{item.fileName}</span>
                {item.slotLabel && <span className="rounded border border-cyan-500/40 bg-cyan-950/40 px-1.5 py-0.5 font-mono font-bold text-cyan-300">{item.slotLabel}</span>}
                <span className={stateTone[item.state]}>{item.message}</span>
                {item.state === 'PICK' && (
                  <span role="group" aria-label={`${item.fileName} 要放進哪一種光譜`} className="flex flex-wrap items-center gap-1">
                    {p.slots.map(s => (
                      <button
                        key={s.id}
                        type="button"
                        data-testid={`bulk-pick-${item.id}-${s.id}`}
                        onClick={() => p.onPick(item.id, s.id)}
                        className="rounded border border-amber-500/50 bg-amber-950/40 px-2 py-0.5 font-mono font-semibold text-amber-200 hover:bg-amber-900/50"
                      >
                        {s.shortLabel}
                      </button>
                    ))}
                  </span>
                )}
                {item.state === 'REPLACE' && (
                  <span className="flex items-center gap-1">
                    <button type="button" data-testid={`bulk-replace-yes-${item.id}`} onClick={() => p.onReplace(item.id, true)} className="rounded bg-amber-600 px-2 py-0.5 font-semibold text-white hover:bg-amber-500">取代</button>
                    <button type="button" data-testid={`bulk-replace-no-${item.id}`} onClick={() => p.onReplace(item.id, false)} className="rounded border border-slate-600 px-2 py-0.5 text-slate-200 hover:bg-slate-800">保留原檔</button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

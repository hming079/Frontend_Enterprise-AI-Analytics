import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, X, ZoomIn, ZoomOut } from 'lucide-react';
import { Document, Page, pdfjs } from 'react-pdf';
import { getPassage, openDocument, readDocument, type PassageBox } from '../lib/rag';
import Modal from './Modal';
import { Button, Notice } from './ui';

pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();

const errorText = (err: unknown) => (err instanceof Error ? err.message : 'Unknown error');
const iconButton = 'p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-40 text-slate-600';

/** A PDF inside the page. With a chunk, it opens on the cited passage and marks it. */
export default function DocumentViewer({ documentId, name, page: firstPage = 1, chunkId, onClose }: {
  documentId: number;
  name: string;
  page?: number;
  chunkId?: string;
  onClose: () => void;
}) {
  const [file, setFile] = useState<Blob | null>(null);
  const [error, setError] = useState('');
  const [page, setPage] = useState(firstPage);
  const [pages, setPages] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [boxes, setBoxes] = useState<PassageBox[] | null>(null);
  const [width, setWidth] = useState(0);
  const frame = useRef<HTMLDivElement>(null);
  const mark = useRef<HTMLDivElement>(null);
  const moved = useRef(false);

  useEffect(() => {
    let active = true;
    readDocument(documentId).then(blob => { if (active) setFile(blob); }).catch(err => { if (active) setError(errorText(err)); });
    if (chunkId) {
      getPassage(documentId, chunkId)
        .then(found => {
          if (!active) return;
          setBoxes(found.boxes);
          if (!moved.current) setPage(found.page);
        })
        .catch(() => { if (active) setBoxes([]); });
    }
    return () => { active = false; };
  }, [documentId, chunkId]);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(frame.current!);
    return () => observer.disconnect();
  }, []);

  const go = (next: number) => { moved.current = true; setPage(next); };
  const here = boxes?.filter(box => box.page === page) ?? [];
  const showMark = () => mark.current?.scrollIntoView({ block: 'center' });
  useEffect(showMark, [boxes, page]);

  return (
    <Modal labelledBy="viewer-title" className="max-w-4xl" onClose={onClose}>
      <div className="flex flex-col h-[calc(100dvh-4rem)]">
        <div className="flex flex-wrap items-center gap-2 px-4 py-2.5 border-b border-slate-200">
          <h3 id="viewer-title" title={name} className="text-sm font-600 text-slate-900 truncate min-w-0 flex-1">{name}</h3>
          <div className="flex items-center gap-0.5">
            <button aria-label="Previous page" className={iconButton} disabled={page <= 1} onClick={() => go(page - 1)}><ChevronLeft size={16} /></button>
            <span aria-live="polite" className="text-xs text-slate-600 tabular-nums whitespace-nowrap">Page {page}{pages ? ` of ${pages}` : ''}</span>
            <button aria-label="Next page" className={iconButton} disabled={!pages || page >= pages} onClick={() => go(page + 1)}><ChevronRight size={16} /></button>
            <button aria-label="Zoom out" className={iconButton} disabled={zoom <= 0.5} onClick={() => setZoom(z => z - 0.25)}><ZoomOut size={16} /></button>
            <button aria-label="Zoom in" className={iconButton} disabled={zoom >= 3} onClick={() => setZoom(z => z + 0.25)}><ZoomIn size={16} /></button>
            <button aria-label="Open in a new tab" title="Open in a new tab" className={iconButton} onClick={() => openDocument(documentId, page).catch(err => setError(errorText(err)))}><ExternalLink size={15} /></button>
          </div>
          <button aria-label="Close" className={iconButton} onClick={onClose}><X size={16} /></button>
        </div>
        {error && <div className="p-4"><Notice tone="red">{error}</Notice></div>}
        {chunkId && boxes?.length === 0 && (
          <div className="px-4 pt-3"><Notice>The passage cannot be marked on this page, for example because the page is a scan. It is quoted in the source panel.</Notice></div>
        )}
        {chunkId && !!boxes?.length && !here.length && (
          <div className="px-4 pt-3 text-xs text-slate-600">
            The cited passage is on page {boxes[0].page}. <Button className="!py-1 !px-2 !text-xs ml-1" onClick={() => go(boxes[0].page)}>Go to the passage</Button>
          </div>
        )}
        <div ref={frame} className="flex-1 overflow-auto bg-slate-100 p-3">
          {file && width > 0 && (
            <Document file={file} onLoadSuccess={doc => { setPages(doc.numPages); setPage(p => Math.min(p, doc.numPages)); }}
              onLoadError={err => setError(`The PDF cannot be shown: ${err.message}`)} loading={<Loading />}>
              <Page pageNumber={page} width={Math.min(width, 820) * zoom} renderTextLayer={false} renderAnnotationLayer={false}
                onRenderSuccess={showMark} loading={<Loading />} className="relative mx-auto w-fit shadow-sm">
                {here.map((box, i) => (
                  <div key={i} ref={i === 0 ? mark : undefined} data-testid="passage-mark" aria-hidden="true"
                    className="absolute bg-amber-300/40 mix-blend-multiply rounded-sm"
                    style={{ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.width * 100}%`, height: `${box.height * 100}%` }} />
                ))}
              </Page>
            </Document>
          )}
          {!file && !error && <Loading />}
        </div>
      </div>
    </Modal>
  );
}

function Loading() {
  return <p role="status" className="p-6 text-center text-sm text-slate-500">Loading document...</p>;
}

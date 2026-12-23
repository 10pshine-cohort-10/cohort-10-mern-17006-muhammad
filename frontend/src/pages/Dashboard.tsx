import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ChangeEvent } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { Download, FileText, Plus, Search, Upload } from "lucide-react";
import client, { getErrorMessage } from "../api/client";
import NoteCard from "../components/NoteCard";
import { useOptionalAuth } from "../context/AuthContext";
import { SessionChangedError } from "../context/AuthErrors";
import {
  assertVerifiedSession,
  getAuthHeaders,
  getSessionKey,
  getSessionSnapshot,
  isSessionMatching,
  type SessionSnapshot,
} from "../context/sessionSnapshot";
import type { Note, NotesResponse } from "../types/note";

interface ExportResponse {
  status: "success";
  notes: Note[];
  complete: boolean;
}

type ImportNote = Pick<Note, "title" | "content">;

interface PendingImportState {
  operationId: string;
  completedChunks: number;
}

const PAGE_SIZE = 100;
const MAX_IMPORT_BATCH_NOTES = 500;
const MAX_IMPORT_BATCH_BYTES = 750 * 1024;
const MAX_IMPORT_REQUEST_BYTES = 1024 * 1024;
const PENDING_IMPORT_STORAGE_PREFIX = "notes-import-pending:";

class ImportValidationError extends Error {}

const textEncoder = typeof TextEncoder !== "undefined" ? new TextEncoder() : null;

function utf8ByteLength(text: string): number {
  if (textEncoder) return textEncoder.encode(text).length;
  let bytes = 0;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code < 0x80) {
      bytes += 1;
    } else if (code < 0x800) {
      bytes += 2;
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
      bytes += 4;
      i += 1;
    } else {
      bytes += 3;
    }
  }
  return bytes;
}

function chunkImportNotes(notes: ImportNote[]): ImportNote[][] {
  const chunks: ImportNote[][] = [];
  let current: ImportNote[] = [];
  let currentBytes = 2; // []

  for (const note of notes) {
    const noteBytes = utf8ByteLength(JSON.stringify(note));
    const separatorBytes = current.length > 0 ? 1 : 0;
    if (
      current.length > 0 &&
      (current.length >= MAX_IMPORT_BATCH_NOTES ||
        currentBytes + separatorBytes + noteBytes > MAX_IMPORT_BATCH_BYTES)
    ) {
      chunks.push(current);
      current = [note];
      currentBytes = 2 + noteBytes;
    } else {
      current.push(note);
      currentBytes += separatorBytes + noteBytes;
    }
  }

  if (current.length > 0) chunks.push(current);
  return chunks;
}

function fingerprintImport(notes: ImportNote[]): string {
  const serialized = JSON.stringify(notes);
  let hash1 = 0x811c9dc5;
  let hash2 = 0x811c9dc5;
  for (let i = 0; i < serialized.length; i += 1) {
    const code = serialized.charCodeAt(i);
    hash1 ^= code;
    hash1 = Math.imul(hash1, 0x01000193);
    hash2 ^= code + i;
    hash2 = Math.imul(hash2, 0x01000193);
  }
  return `${notes.length}-${(hash1 >>> 0).toString(16)}-${(hash2 >>> 0).toString(16)}`;
}

let fallbackImportOpCounter = 0;

function createImportOperationId(): string {
  if (typeof crypto !== "undefined") {
    if (typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
    if (typeof crypto.getRandomValues === "function") {
      const bytes = crypto.getRandomValues(new Uint8Array(16));
      return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
    }
  }
  fallbackImportOpCounter += 1;
  return `${Date.now().toString(36)}-${fallbackImportOpCounter.toString(36)}`;
}

function readPendingImport(storageKey: string): PendingImportState | null {
  try {
    const raw = sessionStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "operationId" in parsed &&
      "completedChunks" in parsed &&
      typeof parsed.operationId === "string" &&
      typeof parsed.completedChunks === "number" &&
      Number.isInteger(parsed.completedChunks) &&
      parsed.completedChunks >= 0
    ) {
      return { operationId: parsed.operationId, completedChunks: parsed.completedChunks };
    }
  } catch {
    // Ignore storage errors in restricted contexts.
  }
  return null;
}

function writePendingImport(storageKey: string, state: PendingImportState | null) {
  try {
    if (state) sessionStorage.setItem(storageKey, JSON.stringify(state));
    else sessionStorage.removeItem(storageKey);
  } catch {
    // Ignore storage errors in restricted contexts.
  }
}

function isDefinitiveImportRejection(err: unknown): boolean {
  if (!axios.isAxiosError(err) || !err.response) return false;
  return err.response.status === 400 || err.response.status === 413 || err.response.status === 422;
}

function isImportNote(value: unknown): value is ImportNote {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  if (!("title" in value) || !("content" in value)) return false;
  return (
    typeof value.title === "string" &&
    value.title.trim().length > 0 &&
    value.title.trim().length <= 200 &&
    typeof value.content === "string"
  );
}

export default function Dashboard() {
  const auth = useOptionalAuth();
  const [notes, setNotes] = useState<Note[]>([]);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [paginationError, setPaginationError] = useState("");
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [pendingExportWarning, setPendingExportWarning] = useState<{
    json: string;
    oversizedCount: number;
    session: SessionSnapshot;
  } | null>(null);
  const [noteToDelete, setNoteToDelete] = useState<Note | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const latestRequest = useRef(0);
  const inFlightLoads = useRef(0);
  const queryRef = useRef(query);
  const loadedQueryRef = useRef("");
  const [loadedQuery, setLoadedQuery] = useState("");
  const importingRef = useRef(false);
  const currentSession = getSessionSnapshot(auth);
  const sessionKey = getSessionKey(currentSession);
  const sessionRef = useRef<SessionSnapshot>(currentSession);
  useLayoutEffect(() => {
    sessionRef.current = currentSession;
  });
  const previousSessionKeyRef = useRef(sessionKey);
  const pendingImportsRef = useRef<Map<string, PendingImportState>>(new Map());
  const confirmDialogRef = useRef<HTMLElement>(null);
  const deleteTriggerRef = useRef<HTMLElement | null>(null);
  const wasDialogOpenRef = useRef(false);

  useEffect(() => {
    queryRef.current = query;
  }, [query]);

  useEffect(() => {
    if (previousSessionKeyRef.current === sessionKey) return;
    previousSessionKeyRef.current = sessionKey;
    latestRequest.current += 1;
    loadedQueryRef.current = "";
    setLoadedQuery("");
    setNotes([]);
    setPage(1);
    setHasMore(false);
    setLoadingMore(false);
    setError("");
    setPaginationError("");
    setNoteToDelete(null);
    setDeleteError("");
    setPendingExportWarning(null);
    setLoading(currentSession.hasAuthProvider ? currentSession.verified || auth?.sessionStatus === "loading" : true);
  }, [sessionKey, currentSession.hasAuthProvider, currentSession.verified, auth?.sessionStatus]);

  const loadNotes = useCallback(async (search: string, targetPage = 1, append = false) => {
    const initiating = sessionRef.current;
    if (initiating.hasAuthProvider && !initiating.verified) {
      if (append) {
        setLoadingMore(false);
      } else {
        setLoading(auth?.sessionStatus === "loading");
      }
      return;
    }

    const requestId = ++latestRequest.current;
    inFlightLoads.current += 1;
    try {
      if (append) {
        setPaginationError("");
      } else {
        setError("");
        setPaginationError("");
      }
      const params: { q?: string; page: number; limit: number } = {
        page: targetPage,
        limit: PAGE_SIZE,
      };
      if (search) params.q = search;
      const headers = getAuthHeaders(initiating.token);
      const { data } = headers
        ? await client.get<NotesResponse>("/notes", { params, headers })
        : await client.get<NotesResponse>("/notes", { params });
      if (
        requestId === latestRequest.current &&
        isSessionMatching(initiating, sessionRef.current)
      ) {
        if (append) {
          if (loadedQueryRef.current !== search) return;
          setNotes((previous) => {
            const seen = new Set(previous.map((item) => item.id));
            return [...previous, ...data.notes.filter((item) => !seen.has(item.id))];
          });
        } else {
          loadedQueryRef.current = search;
          setLoadedQuery(search);
          setNotes(data.notes);
        }
        setPage(targetPage);
        setHasMore(data.notes.length === PAGE_SIZE);
      }
    } catch (err) {
      if (requestId === latestRequest.current) {
        const message =
          err instanceof SessionChangedError ? err.message : getErrorMessage(err);
        if (err instanceof SessionChangedError || isSessionMatching(initiating, sessionRef.current)) {
          if (append) setPaginationError(message);
          else setError(message);
        }
      }
    } finally {
      inFlightLoads.current = Math.max(0, inFlightLoads.current - 1);
      if (requestId === latestRequest.current) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }, [auth?.sessionStatus]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadNotes(query, 1, false), 300);
    return () => window.clearTimeout(timer);
  }, [query, loadNotes, sessionKey]);

  const handleLoadMore = () => {
    if (loading || loadingMore || !hasMore || queryRef.current !== loadedQueryRef.current) return;
    setLoadingMore(true);
    void loadNotes(loadedQueryRef.current, page + 1, true);
  };

  const handleDelete = (id: string) => {
    const note = notes.find((item) => item.id === id);
    if (!note) return;
    deleteTriggerRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setDeleteError("");
    setNoteToDelete(note);
  };

  const confirmDelete = async () => {
    if (!noteToDelete || deleting) return;
    const initiating = sessionRef.current;
    try {
      assertVerifiedSession(initiating, sessionRef.current);
    } catch (err) {
      setDeleteError(err instanceof SessionChangedError ? err.message : getErrorMessage(err));
      return;
    }

    setDeleting(true);
    setDeleteError("");
    try {
      const headers = getAuthHeaders(initiating.token);
      if (headers) {
        await client.delete(`/notes/${noteToDelete.id}`, { headers });
      } else {
        await client.delete(`/notes/${noteToDelete.id}`);
      }
      if (!isSessionMatching(initiating, sessionRef.current)) {
        setNoteToDelete(null);
        return;
      }
      const hadInFlightLoad = inFlightLoads.current > 0;
      const shouldRefreshPagination = hadInFlightLoad || page > 1 || hasMore;
      latestRequest.current += 1;
      setLoading(false);
      setLoadingMore(false);
      setPaginationError("");
      setPage(1);
      if (shouldRefreshPagination) {
        setHasMore(false);
      }
      setNotes((previous) =>
        previous.filter((note) => note.id !== noteToDelete.id),
      );
      setNoteToDelete(null);
      if (shouldRefreshPagination) {
        void loadNotes(queryRef.current, 1, false);
      }
    } catch (err) {
      setDeleteError(err instanceof SessionChangedError ? err.message : getErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  useEffect(() => {
    if (!noteToDelete) {
      if (wasDialogOpenRef.current) {
        wasDialogOpenRef.current = false;
        const trigger = deleteTriggerRef.current;
        deleteTriggerRef.current = null;
        if (trigger && trigger.isConnected) {
          trigger.focus();
        }
      }
      return;
    }

    wasDialogOpenRef.current = true;
    const externalBackground = Array.from(
      document.querySelectorAll<HTMLElement>("#app-sidebar, .workspace-topbar"),
    );
    const previousInert = externalBackground.map((element) => element.inert);
    externalBackground.forEach((element) => {
      element.inert = true;
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !deleting) {
        setNoteToDelete(null);
        setDeleteError("");
        return;
      }

      if (event.key !== "Tab") return;
      const dialog = confirmDialogRef.current;
      if (!dialog) return;

      const focusable = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || !dialog.contains(active)) {
          event.preventDefault();
          last?.focus();
        }
      } else if (active === last || !dialog.contains(active)) {
        event.preventDefault();
        first?.focus();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      externalBackground.forEach((element, index) => {
        element.inert = previousInert[index] ?? false;
      });
    };
  }, [noteToDelete, deleting]);

  const cancelDelete = () => {
    setNoteToDelete(null);
    setDeleteError("");
  };

  const triggerExportDownload = (json: string, initiating: SessionSnapshot) => {
    assertVerifiedSession(initiating, sessionRef.current);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "notes-export.json";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleExport = async () => {
    if (exporting) return;
    const initiating = sessionRef.current;
    setExporting(true);
    setError("");
    setPendingExportWarning(null);
    try {
      assertVerifiedSession(initiating, sessionRef.current);
      const headers = getAuthHeaders(initiating.token);
      const { data } = headers
        ? await client.get<ExportResponse>("/notes/export", { headers })
        : await client.get<ExportResponse>("/notes/export");
      assertVerifiedSession(initiating, sessionRef.current);

      if (data.complete === false) {
        throw new ImportValidationError("Export did not complete. Please try again.");
      }

      const exportNotes = data.notes.map(({ title, content, createdAt }) => ({
        title,
        content,
        createdAt,
      }));
      const json = JSON.stringify(exportNotes, null, 2);

      const sampleBatchId =
        exportNotes.length <= 1
          ? "00000000-0000-0000-0000-000000000000"
          : `00000000-0000-0000-0000-000000000000-${exportNotes.length - 1}`;
      const oversizedCount = exportNotes.filter(
        ({ title, content }) =>
          utf8ByteLength(
            JSON.stringify({ notes: [{ title: title.trim(), content }], batchId: sampleBatchId }),
          ) > MAX_IMPORT_REQUEST_BYTES,
      ).length;

      if (oversizedCount > 0) {
        assertVerifiedSession(initiating, sessionRef.current);
        setPendingExportWarning({ json, oversizedCount, session: initiating });
        return;
      }

      triggerExportDownload(json, initiating);
    } catch (err) {
      if (err instanceof ImportValidationError) {
        setError(err.message);
      } else if (err instanceof SessionChangedError || isSessionMatching(initiating, sessionRef.current)) {
        setError(err instanceof SessionChangedError ? err.message : getErrorMessage(err));
      }
    } finally {
      setExporting(false);
    }
  };

  const confirmExportDownload = () => {
    if (!pendingExportWarning) return;
    const { json, session } = pendingExportWarning;
    setPendingExportWarning(null);
    try {
      triggerExportDownload(json, session);
    } catch (err) {
      setError(err instanceof SessionChangedError ? err.message : getErrorMessage(err));
    }
  };

  const handleImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (importingRef.current) {
      event.target.value = "";
      return;
    }
    importingRef.current = true;
    setImporting(true);

    const initiating = sessionRef.current;
    const assertInitiatingSession = () => assertVerifiedSession(initiating, sessionRef.current);

    let storageKey: string | null = null;
    let pendingState: PendingImportState | null = null;
    let initialCompletedChunks = 0;

    try {
      setError("");
      assertInitiatingSession();
      const text = await file.text();
      assertInitiatingSession();

      const parsed: unknown = JSON.parse(text);
      const candidates: unknown[] | undefined = Array.isArray(parsed)
        ? parsed
        : typeof parsed === "object" &&
            parsed !== null &&
            "notes" in parsed &&
            Array.isArray(parsed.notes)
          ? parsed.notes
          : undefined;
      if (!candidates) throw new ImportValidationError("Import file must contain a notes array");
      if (!candidates.every(isImportNote)) {
        throw new ImportValidationError("Import file contains an invalid note");
      }
      const payload: ImportNote[] = candidates.map(({ title, content }) => ({
        title: title.trim(),
        content,
      }));
      if (payload.length === 0) {
        throw new ImportValidationError("Import file must contain at least one note");
      }

      const chunks = chunkImportNotes(payload);
      const userScope = initiating.userId ?? "anonymous";
      const fingerprint = `${userScope}:${fingerprintImport(payload)}`;
      storageKey = `${PENDING_IMPORT_STORAGE_PREFIX}${fingerprint}`;

      const existingPending =
        pendingImportsRef.current.get(fingerprint) ?? readPendingImport(storageKey);
      const hasResumableCheckpoint =
        existingPending !== null && existingPending.completedChunks < chunks.length;
      const operationId = hasResumableCheckpoint
        ? existingPending.operationId
        : createImportOperationId();
      const completedChunks = hasResumableCheckpoint ? existingPending.completedChunks : 0;

      for (let index = 0; index < chunks.length; index += 1) {
        const chunk = chunks[index];
        const batchId = chunks.length === 1 ? operationId : `${operationId}-${index}`;
        const requestBytes = utf8ByteLength(JSON.stringify({ notes: chunk, batchId }));
        if (requestBytes > MAX_IMPORT_REQUEST_BYTES) {
          const subject =
            chunk.length === 1 ? `Note "${chunk[0].title}"` : `Import batch ${index + 1}`;
          throw new ImportValidationError(
            `${subject} exceeds the 1 MiB import request limit and cannot be imported`,
          );
        }
      }

      pendingState = { operationId, completedChunks };
      initialCompletedChunks = pendingState.completedChunks;
      pendingImportsRef.current.set(fingerprint, pendingState);
      writePendingImport(storageKey, pendingState);

      const headers = getAuthHeaders(initiating.token);
      const requestConfig = headers ? { headers } : undefined;

      for (let index = pendingState.completedChunks; index < chunks.length; index += 1) {
        assertInitiatingSession();
        const chunk = chunks[index];
        const batchId =
          chunks.length === 1
            ? pendingState.operationId
            : `${pendingState.operationId}-${index}`;
        await client.post("/notes/import", { notes: chunk, batchId }, requestConfig);
        pendingState = {
          operationId: pendingState.operationId,
          completedChunks: index + 1,
        };
        pendingImportsRef.current.set(fingerprint, pendingState);
        writePendingImport(storageKey, pendingState);
      }

      pendingImportsRef.current.delete(fingerprint);
      writePendingImport(storageKey, null);
      if (isSessionMatching(initiating, sessionRef.current)) {
        await loadNotes(queryRef.current, 1, false);
      }
    } catch (err) {
      const isPayloadTooLargeAfterProgress =
        axios.isAxiosError(err) &&
        err.response?.status === 413 &&
        pendingState !== null &&
        pendingState.completedChunks > 0;

      if (storageKey && isDefinitiveImportRejection(err) && !isPayloadTooLargeAfterProgress) {
        const prefixIndex = storageKey.indexOf(PENDING_IMPORT_STORAGE_PREFIX);
        if (prefixIndex === 0) {
          pendingImportsRef.current.delete(
            storageKey.slice(PENDING_IMPORT_STORAGE_PREFIX.length),
          );
        }
        writePendingImport(storageKey, null);
      }
      if (
        pendingState &&
        pendingState.completedChunks > initialCompletedChunks &&
        isSessionMatching(initiating, sessionRef.current)
      ) {
        await loadNotes(queryRef.current, 1, false);
      }

      const message =
        err instanceof SyntaxError
          ? "Import file must contain valid JSON"
          : err instanceof ImportValidationError || err instanceof SessionChangedError
            ? err.message
            : getErrorMessage(err);
      if (err instanceof SessionChangedError || isSessionMatching(initiating, sessionRef.current)) {
        setError(message);
      }
    } finally {
      importingRef.current = false;
      setImporting(false);
      event.target.value = "";
    }
  };

  return (
    <section>
      <div inert={Boolean(noteToDelete || pendingExportWarning)}>
        <div className="dashboard-header">
          <div>
            <p className="eyebrow">A little space to think</p>
            <h1>Your notes</h1>
            <p className="dashboard-subtitle">All the thoughts you’ve saved, in one place.</p>
          </div>
          <Link to="/notes/new" className="btn-link">
            <Plus size={17} aria-hidden="true" />
            New note
          </Link>
        </div>

        <div className="toolbar-bar">
          <label className="search-wrap">
            <Search size={17} aria-hidden="true" />
            <input
              type="search"
              className="search-input"
              placeholder="Search your notes..."
              aria-label="Search your notes"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <button
            type="button"
            className="secondary"
            onClick={handleExport}
            disabled={exporting}
          >
            <Download size={16} aria-hidden="true" />
            Export
          </button>
          <button
            type="button"
            className="secondary"
            onClick={() => fileInput.current?.click()}
            disabled={importing}
          >
            <Upload size={16} aria-hidden="true" />
            Import
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json"
            onChange={handleImport}
            disabled={importing}
            hidden
          />
        </div>

        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}

        {loading ? (
          <p className="center">Loading...</p>
        ) : notes.length === 0 ? (
          <div className="card empty-state">
            <div className="empty-state-icon" aria-hidden="true">
              <FileText size={25} />
            </div>
            <h2>{query.trim() ? "No notes found" : "Your page is still blank"}</h2>
            <p>
              {query.trim()
                ? "Try another search, or clear the search field to see all your notes."
                : "Start with a thought, a reminder, or something you want to remember."}
            </p>
            {!query.trim() && (
              <Link to="/notes/new" className="btn-link">
                <Plus size={17} aria-hidden="true" />
                Create your first note
              </Link>
            )}
          </div>
        ) : (
          <>
            <p className="notes-meta">{notes.length} {notes.length === 1 ? "note" : "notes"}</p>
            <div className="notes-grid">
              {notes.map((note) => (
                <NoteCard key={note.id} note={note} onDelete={handleDelete} />
              ))}
            </div>
            {paginationError && (
              <p role="alert" className="error">
                {paginationError}
              </p>
            )}
            {hasMore && (
              <div className="load-more-wrap">
                <button
                  type="button"
                  className="secondary"
                  onClick={handleLoadMore}
                  disabled={loadingMore || query !== loadedQuery}
                >
                  {loadingMore ? "Loading..." : "Load more"}
                </button>
              </div>
            )}
          </>
        )}
      </div>
      {pendingExportWarning && (
        <div className="confirm-backdrop">
          <section
            className="card confirm-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="export-warning-title"
            aria-describedby="export-warning-description"
          >
            <h2 id="export-warning-title">Export compatibility warning</h2>
            <p id="export-warning-description">
              {pendingExportWarning.oversizedCount}{" "}
              {pendingExportWarning.oversizedCount === 1 ? "note exceeds" : "notes exceed"} the 1
              MiB import request limit and cannot be restored via browser import. Do you still want
              to download this export?
            </p>
            <div className="confirm-actions">
              <button
                type="button"
                className="secondary"
                onClick={() => setPendingExportWarning(null)}
                autoFocus
              >
                Cancel
              </button>
              <button type="button" onClick={confirmExportDownload}>
                Download anyway
              </button>
            </div>
          </section>
        </div>
      )}
      {noteToDelete && (
        <div className="confirm-backdrop">
          <section
            ref={confirmDialogRef}
            className="card confirm-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-note-title"
            aria-describedby="delete-note-description"
          >
            <h2 id="delete-note-title">Delete note?</h2>
            <p id="delete-note-description">
              Are you sure you want to delete "{noteToDelete.title}"? This
              cannot be undone.
            </p>
            {deleteError && (
              <p role="alert" className="error">{deleteError}</p>
            )}
            <div className="confirm-actions">
              <button
                type="button"
                className="secondary"
                onClick={cancelDelete}
                disabled={deleting}
                autoFocus
              >
                Cancel
              </button>
              <button
                type="button"
                className="danger"
                onClick={() => void confirmDelete()}
                disabled={deleting}
              >
                {deleting ? "Deleting..." : "Delete note"}
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}

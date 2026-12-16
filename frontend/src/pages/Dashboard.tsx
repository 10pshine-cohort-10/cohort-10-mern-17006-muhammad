import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { Download, FileText, Plus, Search, Upload } from "lucide-react";
import client, { getErrorMessage } from "../api/client";
import NoteCard from "../components/NoteCard";
import { useOptionalAuth } from "../context/AuthContext";
import { SessionChangedError } from "../context/AuthErrors";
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
const PENDING_IMPORT_STORAGE_PREFIX = "notes-import-pending:";

const textEncoder = typeof TextEncoder !== "undefined" ? new TextEncoder() : null;

function utf8ByteLength(text: string): number {
  return textEncoder ? textEncoder.encode(text).length : text.length * 3;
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

function createImportOperationId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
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
  const [loading, setLoading] = useState(true);
  const [noteToDelete, setNoteToDelete] = useState<Note | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const latestRequest = useRef(0);
  const inFlightLoads = useRef(0);
  const queryRef = useRef(query);
  const authUserIdRef = useRef<string | null>(auth?.user?.id ?? null);
  const authTokenRef = useRef<string | null>(auth?.sessionToken ?? localStorage.getItem("token"));
  const pendingImportsRef = useRef<Map<string, PendingImportState>>(new Map());
  const confirmDialogRef = useRef<HTMLElement>(null);
  const deleteTriggerRef = useRef<HTMLElement | null>(null);
  const wasDialogOpenRef = useRef(false);

  useEffect(() => {
    queryRef.current = query;
  }, [query]);

  useEffect(() => {
    authUserIdRef.current = auth?.user?.id ?? null;
    authTokenRef.current = auth?.sessionToken ?? localStorage.getItem("token");
  }, [auth?.user?.id, auth?.sessionToken]);

  const loadNotes = useCallback(async (search: string, targetPage = 1, append = false) => {
    const requestId = ++latestRequest.current;
    inFlightLoads.current += 1;
    try {
      if (!append) setError("");
      const params: { q?: string; page: number; limit: number } = {
        page: targetPage,
        limit: PAGE_SIZE,
      };
      if (search) params.q = search;
      const { data } = await client.get<NotesResponse>("/notes", { params });
      if (requestId === latestRequest.current) {
        if (append) {
          setNotes((previous) => {
            const seen = new Set(previous.map((item) => item.id));
            return [...previous, ...data.notes.filter((item) => !seen.has(item.id))];
          });
        } else {
          setNotes(data.notes);
        }
        setPage(targetPage);
        setHasMore(data.notes.length === PAGE_SIZE);
      }
    } catch (err) {
      if (requestId === latestRequest.current) setError(getErrorMessage(err));
    } finally {
      inFlightLoads.current = Math.max(0, inFlightLoads.current - 1);
      if (requestId === latestRequest.current) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadNotes(query, 1, false), 300);
    return () => window.clearTimeout(timer);
  }, [query, loadNotes]);

  const handleLoadMore = () => {
    if (loading || loadingMore || !hasMore) return;
    setLoadingMore(true);
    void loadNotes(queryRef.current, page + 1, true);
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
    setDeleting(true);
    setDeleteError("");
    try {
      await client.delete(`/notes/${noteToDelete.id}`);
      const hadInFlightLoad = inFlightLoads.current > 0;
      latestRequest.current += 1;
      setLoading(false);
      setLoadingMore(false);
      setNotes((previous) =>
        previous.filter((note) => note.id !== noteToDelete.id),
      );
      setNoteToDelete(null);
      if (hadInFlightLoad) {
        void loadNotes(queryRef.current, 1, false);
      }
    } catch (err) {
      setDeleteError(getErrorMessage(err));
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

  const handleExport = async () => {
    try {
      const { data } = await client.get<ExportResponse>("/notes/export");
      const exportNotes = data.notes.map(({ title, content, createdAt }) => ({
        title,
        content,
        createdAt,
      }));
      const blob = new Blob([JSON.stringify(exportNotes, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "notes-export.json";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const handleImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const initiatingUserId = authUserIdRef.current;
    const initiatingToken = authTokenRef.current;
    const assertInitiatingSession = () => {
      const currentToken = localStorage.getItem("token");
      if (
        initiatingToken !== currentToken ||
        (initiatingUserId !== null && authUserIdRef.current !== initiatingUserId)
      ) {
        throw new SessionChangedError();
      }
    };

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
      if (!candidates) throw new Error("Import file must contain a notes array");
      if (!candidates.every(isImportNote)) {
        throw new Error("Import file contains an invalid note");
      }
      const payload: ImportNote[] = candidates.map(({ title, content }) => ({
        title: title.trim(),
        content,
      }));
      if (payload.length === 0) {
        throw new Error("Import file must contain at least one note");
      }

      const chunks = chunkImportNotes(payload);
      const userScope = initiatingUserId ?? "anonymous";
      const fingerprint = `${userScope}:${fingerprintImport(payload)}`;
      storageKey = `${PENDING_IMPORT_STORAGE_PREFIX}${fingerprint}`;

      pendingState =
        pendingImportsRef.current.get(fingerprint) ??
        readPendingImport(storageKey) ?? {
          operationId: createImportOperationId(),
          completedChunks: 0,
        };
      if (pendingState.completedChunks >= chunks.length) {
        pendingState = { operationId: createImportOperationId(), completedChunks: 0 };
      }
      initialCompletedChunks = pendingState.completedChunks;
      pendingImportsRef.current.set(fingerprint, pendingState);
      writePendingImport(storageKey, pendingState);

      const requestConfig = initiatingToken
        ? { headers: { Authorization: `Bearer ${initiatingToken}` } }
        : undefined;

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
      await loadNotes(queryRef.current, 1, false);
    } catch (err) {
      if (storageKey && isDefinitiveImportRejection(err)) {
        const prefixIndex = storageKey.indexOf(PENDING_IMPORT_STORAGE_PREFIX);
        if (prefixIndex === 0) {
          pendingImportsRef.current.delete(
            storageKey.slice(PENDING_IMPORT_STORAGE_PREFIX.length),
          );
        }
        writePendingImport(storageKey, null);
      } else if (pendingState && pendingState.completedChunks > initialCompletedChunks) {
        await loadNotes(queryRef.current, 1, false);
      }

      const message =
        err instanceof SyntaxError
          ? "Import file must contain valid JSON"
          : err instanceof Error &&
              (err.message === "Import file must contain a notes array" ||
                err.message === "Import file contains an invalid note" ||
                err.message === "Import file must contain at least one note")
            ? err.message
            : getErrorMessage(err);
      setError(message);
    } finally {
      event.target.value = "";
    }
  };

  return (
    <section>
      <div inert={Boolean(noteToDelete)}>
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
          <button type="button" className="secondary" onClick={handleExport}>
            <Download size={16} aria-hidden="true" />
            Export
          </button>
          <button
            type="button"
            className="secondary"
            onClick={() => fileInput.current?.click()}
          >
            <Upload size={16} aria-hidden="true" />
            Import
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json"
            onChange={handleImport}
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
            {hasMore && (
              <div className="load-more-wrap">
                <button
                  type="button"
                  className="secondary"
                  onClick={handleLoadMore}
                  disabled={loadingMore}
                >
                  {loadingMore ? "Loading..." : "Load more"}
                </button>
              </div>
            )}
          </>
        )}
      </div>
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

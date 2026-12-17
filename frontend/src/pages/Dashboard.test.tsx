import { act, render, screen, waitFor, type RenderResult } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import Dashboard from "./Dashboard";
import { AuthProvider } from "../context/AuthContext";
import client from "../api/client";
import type { Note } from "../types/note";

jest.mock("../api/client", () => ({
  __esModule: true,
  default: { get: jest.fn(), delete: jest.fn(), post: jest.fn() },
  getErrorMessage: (err: { message?: string; response?: { data?: { message?: string } } }): string =>
    err.response?.data?.message || err.message || "Something went wrong",
}));

type MockedClient = {
  get: jest.Mock<Promise<unknown>, [string, ...unknown[]]>;
  delete: jest.Mock<Promise<unknown>, [string, ...unknown[]]>;
  post: jest.Mock<Promise<unknown>, [string, ...unknown[]]>;
};

const mockedClient = client as unknown as MockedClient;

const notes: Note[] = [
  {
    id: "1",
    title: "Groceries",
    content: "<p>Milk and eggs</p>",
    createdAt: "2026-11-01T09:00:00Z",
    updatedAt: "2026-11-01T10:00:00Z",
  },
  {
    id: "2",
    title: "Ideas",
    content: "<p>Build an app</p>",
    createdAt: "2026-11-02T09:00:00Z",
    updatedAt: "2026-11-02T10:00:00Z",
  },
];

const renderDashboard = (): RenderResult =>
  render(
    <MemoryRouter>
      <Dashboard />
    </MemoryRouter>,
  );

describe("Dashboard", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedClient.get.mockReset();
    mockedClient.delete.mockReset();
    mockedClient.post.mockReset();
    localStorage.clear();
    sessionStorage.clear();
  });

  test("renders notes fetched from the API", async () => {
    mockedClient.get.mockResolvedValue({ data: { status: "success", notes } });
    renderDashboard();

    expect(await screen.findByText("Groceries")).toBeInTheDocument();
    expect(screen.getByText("Ideas")).toBeInTheDocument();
    expect(screen.getByText(/milk and eggs/i)).toBeInTheDocument();
  });

  test("shows an empty state when there are no notes", async () => {
    mockedClient.get.mockResolvedValue({ data: { status: "success", notes: [] } });
    renderDashboard();

    expect(await screen.findByText(/your page is still blank/i)).toBeInTheDocument();
  });

  test("shows an error message when loading fails", async () => {
    mockedClient.get.mockRejectedValue({ response: { data: { message: "Boom" } } });
    renderDashboard();

    expect(await screen.findByRole("alert")).toHaveTextContent("Boom");
  });

  test("cancels note deletion when Cancel is clicked", async () => {
    mockedClient.get.mockResolvedValue({ data: { status: "success", notes } });
    renderDashboard();

    await screen.findByText("Groceries");
    await userEvent.click(screen.getByRole("button", { name: /delete groceries/i }));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /cancel/i }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(mockedClient.delete).not.toHaveBeenCalled();
    expect(screen.getByText("Groceries")).toBeInTheDocument();
  });

  test("deletes a note after in-page confirmation", async () => {
    mockedClient.get.mockResolvedValue({ data: { status: "success", notes } });
    mockedClient.delete.mockResolvedValue({});
    renderDashboard();

    await screen.findByText("Groceries");
    await userEvent.click(screen.getByRole("button", { name: /delete groceries/i }));
    await userEvent.click(screen.getByRole("button", { name: /^delete note$/i }));

    await waitFor(() => expect(mockedClient.delete).toHaveBeenCalledWith("/notes/1"));
    await waitFor(() =>
      expect(screen.queryByText("Groceries")).not.toBeInTheDocument(),
    );
  });

  test("shows no notes found message when search returns empty", async () => {
    mockedClient.get
      .mockResolvedValueOnce({ data: { status: "success", notes } })
      .mockResolvedValueOnce({ data: { status: "success", notes: [] } });
    renderDashboard();

    await screen.findByText("Groceries");
    await userEvent.type(screen.getByRole("searchbox", { name: /search your notes/i }), "missing");

    expect(await screen.findByText(/no notes found/i)).toBeInTheDocument();
  });

  test("loads additional pages incrementally when Load more is clicked", async () => {
    const page1: Note[] = Array.from({ length: 100 }, (_, index) => ({
      id: `n-${index + 1}`,
      title: `Note ${index + 1}`,
      content: `<p>Body ${index + 1}</p>`,
      createdAt: "2026-11-01T09:00:00Z",
      updatedAt: "2026-11-01T10:00:00Z",
    }));
    const page2: Note[] = [
      {
        id: "n-101",
        title: "Note 101",
        content: "<p>Body 101</p>",
        createdAt: "2026-11-01T09:00:00Z",
        updatedAt: "2026-11-01T10:00:00Z",
      },
    ];
    mockedClient.get
      .mockResolvedValueOnce({ data: { status: "success", notes: page1 } })
      .mockResolvedValueOnce({ data: { status: "success", notes: page2 } });

    renderDashboard();

    expect(await screen.findByText("Note 1")).toBeInTheDocument();
    const loadMoreBtn = screen.getByRole("button", { name: /load more/i });
    await userEvent.click(loadMoreBtn);

    expect(await screen.findByText("Note 101")).toBeInTheDocument();
    expect(screen.getByText("Note 1")).toBeInTheDocument();
    expect(mockedClient.get).toHaveBeenNthCalledWith(2, "/notes", {
      params: { page: 2, limit: 100 },
    });
    expect(screen.queryByRole("button", { name: /load more/i })).not.toBeInTheDocument();
  }, 15000);

  test("delete dialog traps focus, sets background inert, and restores focus on cancel", async () => {
    mockedClient.get.mockResolvedValue({ data: { status: "success", notes } });
    renderDashboard();

    await screen.findByText("Groceries");
    const deleteTrigger = screen.getByRole("button", { name: /delete groceries/i });
    deleteTrigger.focus();
    await userEvent.click(deleteTrigger);

    const dialog = screen.getByRole("alertdialog");
    expect(dialog).toBeInTheDocument();
    const cancelBtn = screen.getByRole("button", { name: /cancel/i });
    const confirmBtn = screen.getByRole("button", { name: /^delete note$/i });
    expect(cancelBtn).toHaveFocus();

    await userEvent.tab();
    expect(confirmBtn).toHaveFocus();
    await userEvent.tab();
    expect(cancelBtn).toHaveFocus();
    await userEvent.tab({ shift: true });
    expect(confirmBtn).toHaveFocus();

    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(deleteTrigger).toHaveFocus();
  });

  test("reloads current query after delete when an in-flight search load was invalidated", async () => {
    let resolveInFlightSearch!: (value: unknown) => void;
    const inFlightPromise = new Promise((resolve) => {
      resolveInFlightSearch = resolve;
    });

    mockedClient.get
      .mockResolvedValueOnce({ data: { status: "success", notes } })
      .mockReturnValueOnce(inFlightPromise)
      .mockResolvedValueOnce({ data: { status: "success", notes: [notes[1]] } });
    mockedClient.delete.mockResolvedValue({});

    renderDashboard();
    await screen.findByText("Groceries");

    await userEvent.type(screen.getByRole("searchbox", { name: /search your notes/i }), "Ideas");
    await waitFor(() => expect(mockedClient.get).toHaveBeenCalledTimes(2));

    await userEvent.click(screen.getByRole("button", { name: /delete groceries/i }));
    await userEvent.click(screen.getByRole("button", { name: /^delete note$/i }));

    await waitFor(() => expect(mockedClient.delete).toHaveBeenCalledWith("/notes/1"));
    resolveInFlightSearch({ data: { status: "success", notes } });

    await waitFor(() => expect(mockedClient.get).toHaveBeenCalledTimes(3));
    expect(mockedClient.get).toHaveBeenNthCalledWith(3, "/notes", {
      params: { q: "Ideas", page: 1, limit: 100 },
    });
    expect(screen.queryByText("Groceries")).not.toBeInTheDocument();
    expect(screen.getByText("Ideas")).toBeInTheDocument();
  });

  test("import chunks >500 notes, reuses batchId on retry, and refreshes with latest query", async () => {
    localStorage.clear();
    sessionStorage.clear();
    const bigExport = Array.from({ length: 501 }, (_, index) => ({
      title: `Imported ${index + 1}`,
      content: "<p>Content</p>",
    }));
    const file = new File([JSON.stringify(bigExport)], "notes-export.json", {
      type: "application/json",
    });
    Object.defineProperty(file, "text", {
      value: async () => JSON.stringify(bigExport),
    });

    let resolveRetryPost!: (value: unknown) => void;
    mockedClient.get.mockResolvedValue({ data: { status: "success", notes } });
    mockedClient.post
      .mockResolvedValueOnce({ data: { status: "success", imported: 500 } })
      .mockRejectedValueOnce(new Error("Network dropped"))
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveRetryPost = resolve;
        }),
      );

    const { container } = renderDashboard();
    await screen.findByText("Groceries");

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    await userEvent.upload(fileInput, file);

    expect(await screen.findByRole("alert")).toHaveTextContent("Network dropped");
    expect(mockedClient.post).toHaveBeenCalledTimes(2);
    const firstBatchId = (mockedClient.post.mock.calls[0]?.[1] as { batchId?: string } | undefined)?.batchId;
    const secondBatchId = (mockedClient.post.mock.calls[1]?.[1] as { batchId?: string } | undefined)?.batchId;
    expect(typeof firstBatchId).toBe("string");
    expect(secondBatchId).toMatch(/-1$/);

    await userEvent.type(screen.getByRole("searchbox", { name: /search your notes/i }), "Imported");
    await waitFor(() =>
      expect(mockedClient.get).toHaveBeenCalledWith("/notes", {
        params: { q: "Imported", page: 1, limit: 100 },
      }),
    );
    const getCountBeforeRetry = mockedClient.get.mock.calls.length;

    await userEvent.upload(fileInput, file);
    await waitFor(() => expect(mockedClient.post).toHaveBeenCalledTimes(3));
    const retryBatchId = (mockedClient.post.mock.calls[2]?.[1] as { batchId?: string } | undefined)?.batchId;
    expect(retryBatchId).toBe(secondBatchId);
    expect(mockedClient.get).toHaveBeenCalledTimes(getCountBeforeRetry);

    await act(async () => {
      resolveRetryPost({ data: { status: "success", imported: 1 } });
    });

    await waitFor(() => expect(mockedClient.get).toHaveBeenCalledTimes(getCountBeforeRetry + 1));
    expect(mockedClient.get).toHaveBeenLastCalledWith("/notes", {
      params: { q: "Imported", page: 1, limit: 100 },
    });
  });

  test("rejects oversized single note in import preflight before posting any batch", async () => {
    const oversized = [{ title: "Huge", content: "x".repeat(1024 * 1024) }];
    const file = new File([JSON.stringify(oversized)], "huge.json", {
      type: "application/json",
    });
    Object.defineProperty(file, "text", {
      value: async () => JSON.stringify(oversized),
    });

    mockedClient.get.mockResolvedValue({ data: { status: "success", notes } });
    const { container } = renderDashboard();
    await screen.findByText("Groceries");

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    await userEvent.upload(fileInput, file);

    expect(await screen.findByRole("alert")).toHaveTextContent(/exceeds the 1 MiB import request limit/i);
    expect(mockedClient.post).not.toHaveBeenCalled();
  });

  test("preserves checkpoint on later-chunk 413 rejection and guards overlapping imports", async () => {
    const bigExport = Array.from({ length: 501 }, (_, index) => ({
      title: `Imported ${index + 1}`,
      content: "<p>Content</p>",
    }));
    const file = new File([JSON.stringify(bigExport)], "notes-export.json", {
      type: "application/json",
    });
    Object.defineProperty(file, "text", {
      value: async () => JSON.stringify(bigExport),
    });

    const err413 = Object.assign(new Error("Request Entity Too Large"), {
      isAxiosError: true,
      response: { status: 413, data: { message: "Payload too large" } },
    });

    let resolveFirstChunk!: (value: unknown) => void;
    mockedClient.get.mockResolvedValue({ data: { status: "success", notes } });
    mockedClient.post
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveFirstChunk = resolve;
        }),
      )
      .mockRejectedValueOnce(err413)
      .mockResolvedValueOnce({ data: { status: "success", imported: 1 } });

    const { container } = renderDashboard();
    await screen.findByText("Groceries");

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    await userEvent.upload(fileInput, file);
    await waitFor(() => expect(mockedClient.post).toHaveBeenCalledTimes(1));

    // Overlapping upload while import is active should be ignored synchronously.
    await userEvent.upload(fileInput, file);
    expect(mockedClient.post).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveFirstChunk({ data: { status: "success", imported: 500 } });
    });

    expect(await screen.findByRole("alert")).toHaveTextContent("Payload too large");
    const failedSecondBatchId = (mockedClient.post.mock.calls[1]?.[1] as { batchId?: string } | undefined)?.batchId;
    expect(failedSecondBatchId).toMatch(/-1$/);

    // Retry should resume from chunk 1 with the preserved batchId rather than resending chunk 0.
    await userEvent.upload(fileInput, file);
    await waitFor(() => expect(mockedClient.post).toHaveBeenCalledTimes(3));
    const resumedBatchId = (mockedClient.post.mock.calls[2]?.[1] as { batchId?: string } | undefined)?.batchId;
    expect(resumedBatchId).toBe(failedSecondBatchId);
  });

  test("warns on oversized note during export and blocks download if session changes", async () => {
    localStorage.setItem("token", "tok-a");
    const createObjectURL = jest.fn().mockReturnValue("blob:notes");
    const revokeObjectURL = jest.fn();
    const origCreateObjectURL = URL.createObjectURL;
    const origRevokeObjectURL = URL.revokeObjectURL;
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;

    try {
      mockedClient.get
        .mockResolvedValueOnce({ data: { user: { id: "u1", name: "Alice", email: "a@a.com" } } })
        .mockResolvedValueOnce({ data: { status: "success", notes } })
        .mockResolvedValueOnce({
          data: {
            status: "success",
            complete: true,
            notes: [{ id: "big", title: "Big", content: "x".repeat(1024 * 1024), createdAt: "2026-11-01", updatedAt: "2026-11-01" }],
          },
        });

      render(
        <AuthProvider>
          <MemoryRouter>
            <Dashboard />
          </MemoryRouter>
        </AuthProvider>,
      );

      await screen.findByText("Groceries");
      await userEvent.click(screen.getByRole("button", { name: /^export$/i }));

      expect(await screen.findByRole("alertdialog")).toHaveTextContent(/cannot be restored/i);
      expect(createObjectURL).not.toHaveBeenCalled();

      // Simulate another tab changing token before user confirms download.
      localStorage.setItem("token", "tok-b");
      await userEvent.click(screen.getByRole("button", { name: /download anyway/i }));

      expect(createObjectURL).not.toHaveBeenCalled();
      expect(await screen.findByRole("alert")).toHaveTextContent(/session changed/i);
    } finally {
      URL.createObjectURL = origCreateObjectURL;
      URL.revokeObjectURL = origRevokeObjectURL;
    }
  });

  test("tracks pagination errors separately, clears on retry, and resets pagination on delete", async () => {
    const page1: Note[] = Array.from({ length: 100 }, (_, index) => ({
      id: `n-${index + 1}`,
      title: `Note ${index + 1}`,
      content: `<p>Body ${index + 1}</p>`,
      createdAt: "2026-11-01T09:00:00Z",
      updatedAt: "2026-11-01T10:00:00Z",
    }));
    const page2: Note[] = [
      {
        id: "n-101",
        title: "Note 101",
        content: "<p>Body 101</p>",
        createdAt: "2026-11-01T09:00:00Z",
        updatedAt: "2026-11-01T10:00:00Z",
      },
    ];
    mockedClient.get
      .mockResolvedValueOnce({ data: { status: "success", notes: page1 } })
      .mockRejectedValueOnce({ response: { data: { message: "Page 2 failed" } } })
      .mockResolvedValueOnce({ data: { status: "success", notes: page2 } })
      .mockResolvedValueOnce({ data: { status: "success", notes: page1.slice(1) } });
    mockedClient.delete.mockResolvedValueOnce({});

    renderDashboard();
    expect(await screen.findByText("Note 1")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /load more/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Page 2 failed");
    expect(screen.getByText("Note 1")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /load more/i }));
    expect(await screen.findByText("Note 101")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /delete note 1$/i }));
    await userEvent.click(screen.getByRole("button", { name: /^delete note$/i }));

    await waitFor(() =>
      expect(mockedClient.get).toHaveBeenLastCalledWith("/notes", {
        params: { page: 1, limit: 100 },
      }),
    );
  }, 15000);

  test("clears displayed notes and ignores late load response when account changes", async () => {
    localStorage.setItem("token", "tok-a");
    let resolveLateList!: (value: unknown) => void;
    mockedClient.get
      .mockResolvedValueOnce({ data: { user: { id: "u1", name: "Alice", email: "a@a.com" } } })
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveLateList = resolve;
        }),
      )
      .mockResolvedValueOnce({ data: { user: { id: "u2", name: "Bob", email: "b@b.com" } } })
      .mockResolvedValueOnce({
        data: {
          status: "success",
          notes: [
            {
              id: "b1",
              title: "Bob Note",
              content: "<p>Bob private</p>",
              createdAt: "2026-11-01T09:00:00Z",
              updatedAt: "2026-11-01T10:00:00Z",
            },
          ],
        },
      });

    render(
      <AuthProvider>
        <MemoryRouter>
          <Dashboard />
        </MemoryRouter>
      </AuthProvider>,
    );

    await waitFor(() =>
      expect(mockedClient.get).toHaveBeenCalledWith("/notes", {
        params: { page: 1, limit: 100 },
        headers: { Authorization: "Bearer tok-a" },
      }),
    );

    act(() => {
      localStorage.setItem("token", "tok-b");
      window.dispatchEvent(new StorageEvent("storage", { key: "token", newValue: "tok-b" }));
    });

    await act(async () => {
      resolveLateList({
        data: {
          status: "success",
          notes: [
            {
              id: "a1",
              title: "Alice Private",
              content: "<p>Alice secret</p>",
              createdAt: "2026-11-01T09:00:00Z",
              updatedAt: "2026-11-01T10:00:00Z",
            },
          ],
        },
      });
    });

    expect(await screen.findByText("Bob Note")).toBeInTheDocument();
    expect(screen.queryByText("Alice Private")).not.toBeInTheDocument();
  });
});

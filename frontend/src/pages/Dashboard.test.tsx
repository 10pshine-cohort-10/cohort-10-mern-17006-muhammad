import { render, screen, waitFor, type RenderResult } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import Dashboard from "./Dashboard";
import client from "../api/client";
import type { Note } from "../types/note";

jest.mock("../api/client", () => ({
  __esModule: true,
  default: { get: jest.fn(), delete: jest.fn(), post: jest.fn() },
  getErrorMessage: (err: { response?: { data?: { message?: string } } }): string =>
    err.response?.data?.message || "Something went wrong",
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
  beforeEach(() => jest.clearAllMocks());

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

    mockedClient.get.mockResolvedValue({ data: { status: "success", notes } });
    mockedClient.post
      .mockResolvedValueOnce({ data: { status: "success", imported: 500 } })
      .mockRejectedValueOnce(new Error("Network dropped"))
      .mockResolvedValueOnce({ data: { status: "success", imported: 1 } });

    const { container } = renderDashboard();
    await screen.findByText("Groceries");

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    await userEvent.upload(fileInput, file);

    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong");
    expect(mockedClient.post).toHaveBeenCalledTimes(2);
    const firstBatchId = (mockedClient.post.mock.calls[0]?.[1] as { batchId?: string } | undefined)?.batchId;
    const secondBatchId = (mockedClient.post.mock.calls[1]?.[1] as { batchId?: string } | undefined)?.batchId;
    expect(typeof firstBatchId).toBe("string");
    expect(secondBatchId).toMatch(/-1$/);

    await userEvent.type(screen.getByRole("searchbox", { name: /search your notes/i }), "Imported");
    await userEvent.upload(fileInput, file);

    await waitFor(() => expect(mockedClient.post).toHaveBeenCalledTimes(3));
    const retryBatchId = (mockedClient.post.mock.calls[2]?.[1] as { batchId?: string } | undefined)?.batchId;
    expect(retryBatchId).toBe(secondBatchId);
    await waitFor(() =>
      expect(mockedClient.get).toHaveBeenCalledWith("/notes", {
        params: { q: "Imported", page: 1, limit: 100 },
      }),
    );
  });
});

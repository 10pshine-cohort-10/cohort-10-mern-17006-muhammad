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
});

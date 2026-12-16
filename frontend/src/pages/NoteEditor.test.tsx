import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, type NavigateOptions, type To } from "react-router-dom";
import NoteEditor from "./NoteEditor";
import client from "../api/client";

const mockNavigate = jest.fn<void, [To, NavigateOptions?]>();

jest.mock("react-router-dom", () => ({
  ...jest.requireActual<typeof import("react-router-dom")>("react-router-dom"),
  useNavigate: () => mockNavigate,
}));

jest.mock("../api/client", () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), put: jest.fn() },
  getErrorMessage: (err: { message?: string; response?: { data?: { message?: string } } }): string =>
    err.response?.data?.message || err.message || "Something went wrong",
}));

type MockedClient = {
  get: jest.Mock<Promise<unknown>, [string, ...unknown[]]>;
  post: jest.Mock<Promise<unknown>, [string, ...unknown[]]>;
  put: jest.Mock<Promise<unknown>, [string, ...unknown[]]>;
};

const mockedClient = client as unknown as MockedClient;

describe("NoteEditor", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
  });

  test("disables inputs while saving and does not redirect after unmount", async () => {
    let resolveSave!: (value: unknown) => void;
    mockedClient.post.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveSave = resolve;
      }),
    );

    const { unmount } = render(
      <MemoryRouter initialEntries={["/notes/new"]}>
        <Routes>
          <Route path="/notes/new" element={<NoteEditor />} />
        </Routes>
      </MemoryRouter>,
    );

    const titleInput = screen.getByPlaceholderText(/note title/i);
    await userEvent.type(titleInput, "Draft note");
    await userEvent.click(screen.getByRole("button", { name: /^save$/i }));

    expect(titleInput).toBeDisabled();
    expect(screen.getByRole("button", { name: /saving/i })).toBeDisabled();

    unmount();
    resolveSave({ data: { status: "success" } });
    await Promise.resolve();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  test("preserves table rows and cells when editing and saving", async () => {
    mockedClient.get.mockResolvedValueOnce({
      data: {
        status: "success",
        note: {
          id: "n1",
          title: "Table note",
          content: "<table><thead><tr><th>Name</th></tr></thead><tbody><tr><td>Alice</td></tr></tbody></table>",
          createdAt: "2026-11-01T09:00:00Z",
          updatedAt: "2026-11-01T10:00:00Z",
        },
      },
    });
    mockedClient.put.mockResolvedValueOnce({ data: { status: "success" } });

    render(
      <MemoryRouter initialEntries={["/notes/n1"]}>
        <Routes>
          <Route path="/notes/:id" element={<NoteEditor />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByDisplayValue("Table note")).toBeInTheDocument();
    expect(screen.getByText("Name")).toBeInTheDocument();
    expect(screen.getByText("Alice")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /^save$/i }));

    await waitFor(() => expect(mockedClient.put).toHaveBeenCalledTimes(1));
    const savedBody = mockedClient.put.mock.calls[0]?.[1] as { content: string };
    expect(savedBody.content).toContain("<table>");
    expect(savedBody.content).toContain("<tr>");
    expect(savedBody.content).toContain("<th>");
    expect(savedBody.content).toContain("<td>");
    expect(savedBody.content).toContain("Alice");
  });

  test("rejects save when another tab changed the session token", async () => {
    localStorage.setItem("token", "tok-a");
    mockedClient.post.mockResolvedValue({ data: { status: "success" } });

    render(
      <MemoryRouter initialEntries={["/notes/new"]}>
        <Routes>
          <Route path="/notes/new" element={<NoteEditor />} />
        </Routes>
      </MemoryRouter>,
    );

    await userEvent.type(screen.getByPlaceholderText(/note title/i), "Account A note");
    localStorage.setItem("token", "tok-b");
    await userEvent.click(screen.getByRole("button", { name: /^save$/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/session changed/i);
    expect(mockedClient.post).not.toHaveBeenCalled();
  });
});

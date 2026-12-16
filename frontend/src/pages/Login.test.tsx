import { render, screen, waitFor, type RenderResult } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, type InitialEntry, type NavigateOptions, type To } from "react-router-dom";
import Login from "./Login";
import { useAuth } from "../context/AuthContext";

const mockNavigate = jest.fn<void, [To, NavigateOptions?]>();

jest.mock("react-router-dom", () => ({
  ...jest.requireActual<typeof import("react-router-dom")>("react-router-dom"),
  useNavigate: () => mockNavigate,
}));

jest.mock("../context/AuthContext", () => ({
  useAuth: jest.fn(),
}));

jest.mock("../api/client", () => ({
  __esModule: true,
  default: {},
  getErrorMessage: (err: { response?: { data?: { message?: string } } }): string =>
    err.response?.data?.message || "Something went wrong",
}));

const mockedUseAuth = jest.mocked(useAuth);

type AuthHookValue = ReturnType<typeof useAuth>;

const createAuthMock = (overrides: Partial<AuthHookValue> = {}): AuthHookValue => ({
  user: null,
  sessionToken: null,
  loading: false,
  sessionStatus: "unauthenticated",
  hasLoggedOut: false,
  retryRestore: jest.fn().mockResolvedValue(undefined),
  login: jest.fn().mockResolvedValue(true),
  signup: jest.fn().mockResolvedValue(true),
  logout: jest.fn(),
  ...overrides,
});

const renderLogin = (initialEntries: InitialEntry[] = ["/login"]): RenderResult =>
  render(
    <MemoryRouter initialEntries={initialEntries}>
      <Login />
    </MemoryRouter>,
  );

describe("Login page", () => {
  beforeEach(() => jest.clearAllMocks());

  test("submits credentials and navigates home on success", async () => {
    const login = jest.fn<Promise<boolean>, [string, string]>().mockResolvedValue(true);
    mockedUseAuth.mockReturnValue(createAuthMock({ login }));
    renderLogin();

    await userEvent.type(screen.getByLabelText(/email/i), "a@a.com");
    await userEvent.type(screen.getByLabelText(/password/i), "password123");
    await userEvent.click(screen.getByRole("button", { name: /log in/i }));

    await waitFor(() =>
      expect(login).toHaveBeenCalledWith("a@a.com", "password123"),
    );
    expect(mockNavigate).toHaveBeenCalledWith("/", { replace: true });
  });

  test("redirects to safe saved location after login", async () => {
    const login = jest.fn<Promise<boolean>, [string, string]>().mockResolvedValue(true);
    mockedUseAuth.mockReturnValue(createAuthMock({ login }));
    renderLogin([
      {
        pathname: "/login",
        state: { from: { pathname: "/notes/42", search: "?tab=edit", hash: "#top" } },
      },
    ]);

    await userEvent.type(screen.getByLabelText(/email/i), "a@a.com");
    await userEvent.type(screen.getByLabelText(/password/i), "password123");
    await userEvent.click(screen.getByRole("button", { name: /log in/i }));

    await waitFor(() =>
      expect(mockNavigate).toHaveBeenCalledWith(
        { pathname: "/notes/42", search: "?tab=edit", hash: "#top" },
        { replace: true },
      ),
    );
  });

  test("does not navigate when login attempt did not commit a session", async () => {
    const login = jest.fn<Promise<boolean>, [string, string]>().mockResolvedValue(false);
    mockedUseAuth.mockReturnValue(createAuthMock({ login }));
    renderLogin();

    await userEvent.type(screen.getByLabelText(/email/i), "a@a.com");
    await userEvent.type(screen.getByLabelText(/password/i), "password123");
    await userEvent.click(screen.getByRole("button", { name: /log in/i }));

    await waitFor(() =>
      expect(login).toHaveBeenCalledWith("a@a.com", "password123"),
    );
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  test("shows the server error message when login fails", async () => {
    const login = jest
      .fn<Promise<boolean>, [string, string]>()
      .mockRejectedValue({
        response: { data: { message: "Invalid email or password" } },
      });
    mockedUseAuth.mockReturnValue(createAuthMock({ login }));
    renderLogin();

    await userEvent.type(screen.getByLabelText(/email/i), "a@a.com");
    await userEvent.type(screen.getByLabelText(/password/i), "wrong");
    await userEvent.click(screen.getByRole("button", { name: /log in/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Invalid email or password",
    );
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  test("renders brand without a link on Login", () => {
    mockedUseAuth.mockReturnValue(createAuthMock());
    renderLogin();
    expect(screen.queryByRole("link", { name: /notes home/i })).not.toBeInTheDocument();
  });
});

import { render, screen, waitFor, type RenderResult } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, type InitialEntry, type NavigateOptions, type To } from "react-router-dom";
import Signup from "./Signup";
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

const renderSignup = (initialEntries: InitialEntry[] = ["/signup"]): RenderResult =>
  render(
    <MemoryRouter initialEntries={initialEntries}>
      <Signup />
    </MemoryRouter>,
  );

describe("Signup page", () => {
  beforeEach(() => jest.clearAllMocks());

  test("navigates to destination when signup commits a session", async () => {
    const signup = jest.fn<Promise<boolean>, [string, string, string]>().mockResolvedValue(true);
    mockedUseAuth.mockReturnValue(createAuthMock({ signup }));
    renderSignup();

    await userEvent.type(screen.getByLabelText(/your name/i), "Alice");
    await userEvent.type(screen.getByLabelText(/email/i), "a@a.com");
    await userEvent.type(screen.getByLabelText(/password/i), "password123");
    await userEvent.click(screen.getByRole("button", { name: /create account/i }));

    await waitFor(() =>
      expect(signup).toHaveBeenCalledWith("Alice", "a@a.com", "password123"),
    );
    expect(mockNavigate).toHaveBeenCalledWith("/", { replace: true });
  });

  test("shows account-created feedback and does not navigate if session did not commit", async () => {
    const signup = jest.fn<Promise<boolean>, [string, string, string]>().mockResolvedValue(false);
    mockedUseAuth.mockReturnValue(createAuthMock({ signup }));
    renderSignup();

    await userEvent.type(screen.getByLabelText(/your name/i), "Alice");
    await userEvent.type(screen.getByLabelText(/email/i), "a@a.com");
    await userEvent.type(screen.getByLabelText(/password/i), "password123");
    await userEvent.click(screen.getByRole("button", { name: /create account/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Account created, but automatic sign-in failed. Please sign in.",
    );
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  test("renders brand without a link on Signup", () => {
    mockedUseAuth.mockReturnValue(createAuthMock());
    renderSignup();
    expect(screen.queryByRole("link", { name: /notes home/i })).not.toBeInTheDocument();
  });
});

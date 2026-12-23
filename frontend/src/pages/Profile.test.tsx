import { render, screen, type RenderResult } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, type NavigateOptions, type To } from "react-router-dom";
import Profile from "./Profile";
import { useAuth } from "../context/AuthContext";

const mockNavigate = jest.fn<void, [To, NavigateOptions?]>();

jest.mock("react-router-dom", () => ({
  ...jest.requireActual<typeof import("react-router-dom")>("react-router-dom"),
  useNavigate: () => mockNavigate,
}));

jest.mock("../context/AuthContext", () => ({
  useAuth: jest.fn(),
}));

const mockedUseAuth = jest.mocked(useAuth);

type AuthHookValue = ReturnType<typeof useAuth>;

const createAuthMock = (overrides: Partial<AuthHookValue> = {}): AuthHookValue => ({
  user: {
    id: "1",
    name: "Muhammad Sufyan",
    email: "sufyan@example.com",
    createdAt: "2026-11-15T12:00:00Z",
  },
  sessionToken: "tok",
  loading: false,
  sessionStatus: "authenticated",
  hasLoggedOut: false,
  retryRestore: jest.fn().mockResolvedValue(undefined),
  login: jest.fn().mockResolvedValue(true),
  signup: jest.fn().mockResolvedValue(true),
  logout: jest.fn(),
  ...overrides,
});

const renderProfile = (): RenderResult =>
  render(
    <MemoryRouter>
      <Profile />
    </MemoryRouter>,
  );

describe("Profile page", () => {
  beforeEach(() => jest.clearAllMocks());

  test("renders user details and member since date", () => {
    mockedUseAuth.mockReturnValue(createAuthMock());
    renderProfile();

    expect(screen.getByText("Muhammad Sufyan")).toBeInTheDocument();
    expect(screen.getByText("sufyan@example.com")).toBeInTheDocument();
    expect(
      screen.getByText(new Date("2026-11-15T12:00:00Z").toLocaleDateString()),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /back to notes/i })).toHaveAttribute("href", "/");
  });

  test("renders fallback when createdAt is missing or invalid", () => {
    mockedUseAuth.mockReturnValue(
      createAuthMock({
        user: { id: "1", name: "Muhammad Sufyan", email: "sufyan@example.com" },
      }),
    );
    renderProfile();

    expect(screen.getByText("—")).toBeInTheDocument();
  });

  test("logs out and navigates to login when Log out is clicked", async () => {
    const logout = jest.fn();
    mockedUseAuth.mockReturnValue(createAuthMock({ logout }));
    renderProfile();

    await userEvent.click(screen.getByRole("button", { name: /log out/i }));

    expect(logout).toHaveBeenCalledTimes(1);
    expect(mockNavigate).toHaveBeenCalledWith("/login", {
      replace: true,
      state: null,
    });
  });
});

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { LoginPage } from "./LoginPage";
import { LanguageProvider } from "../../context/LanguageContext";
import { useAuth } from "../../hooks/useAuth";
import type { User } from "../../types";

const navigate = vi.fn();

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>("react-router-dom");
  return { ...actual, useNavigate: () => navigate };
});

vi.mock("../../hooks/useAuth", () => ({ useAuth: vi.fn() }));
vi.mock("../../components/seo/Seo", () => ({ Seo: () => null }));
vi.mock("../../components/auth/IdentityLogin", () => ({ IdentityLogin: () => null }));
vi.mock("../../components/auth/GoogleSignInButton", () => ({ GoogleSignInButton: () => null }));
// The canvas pane has no 2D context under jsdom; the form is what these tests exercise.
vi.mock("../../components/auth/FoggedGlass", () => ({ FoggedGlass: () => null }));

const login = vi.fn();

const signedInUser = {
  _id: "u1",
  name: "Layan",
  email: "layan@mail.com",
  role: "student",
  hasPassword: true,
} as unknown as User;

const mockAuth = (user: User | null) => {
  vi.mocked(useAuth).mockReturnValue({
    user,
    login,
    googleLogin: vi.fn(),
    emailOtpLogin: vi.fn(),
  } as unknown as ReturnType<typeof useAuth>);
};

const axiosError = (status: number) => ({
  isAxiosError: true,
  response: { status, data: {} },
  config: {},
  name: "AxiosError",
  message: `Request failed with status code ${status}`,
  toJSON: () => ({}),
});

let host: HTMLDivElement;
let root: Root;

const render = () => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() =>
    root.render(
      <MemoryRouter>
        <LanguageProvider>
          <LoginPage />
        </LanguageProvider>
      </MemoryRouter>
    )
  );
};

const fill = (selector: string, value: string) => {
  const input = host.querySelector<HTMLInputElement>(selector)!;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
};

const submit = async () => {
  await act(async () => {
    host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
  // react-hook-form resolves validation asynchronously.
  await act(async () => { await Promise.resolve(); });
};

beforeEach(() => {
  vi.clearAllMocks();
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  mockAuth(null);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const password = () => host.querySelector<HTMLInputElement>('input[autocomplete="current-password"]')!;

it("clears the password and shows the rejection message when the server answers 401", async () => {
  login.mockRejectedValue(axiosError(401));
  render();

  fill('input[type="email"]', "layan@mail.com");
  fill('input[autocomplete="current-password"]', "wrongpass");
  await submit();

  expect(login).toHaveBeenCalledWith("layan@mail.com", "wrongpass", undefined);
  expect(password().value).toBe("");
  expect(host.textContent).toContain("That password isn't right");
});

it("keeps the typed password when a verification code is required (428)", async () => {
  login.mockRejectedValue(axiosError(428));
  render();

  fill('input[type="email"]', "layan@mail.com");
  fill('input[autocomplete="current-password"]', "correctpass");
  await submit();

  expect(password().value).toBe("correctpass");
  expect(host.querySelector('input[autocomplete="one-time-code"]')).not.toBeNull();
});

it("keeps the typed password when the request fails without a response", async () => {
  login.mockRejectedValue(new Error("Network Error"));
  render();

  fill('input[type="email"]', "layan@mail.com");
  fill('input[autocomplete="current-password"]', "correctpass");
  await submit();

  expect(password().value).toBe("correctpass");
});

it("redirects an already signed-in visitor immediately, with no sign-in scene", () => {
  mockAuth(signedInUser);
  render();

  expect(navigate).toHaveBeenCalledTimes(1);
  expect(host.textContent).not.toContain("Now it's clear");
});

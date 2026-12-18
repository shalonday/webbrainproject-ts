import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import ResetPassword from "./ResetPassword";

const { initialize, onAuthStateChange, unsubscribe, updateUser } = vi.hoisted(() => ({
  initialize: vi.fn(),
  onAuthStateChange: vi.fn(),
  unsubscribe: vi.fn(),
  updateUser: vi.fn(),
}));

vi.mock("../../utils/supabase", () => ({
  /** Returns the mocked Supabase client used by this test. */
  getSupabaseClient: () => ({
    auth: { initialize, onAuthStateChange, updateUser },
  }),
}));

/**
 * Renders the password-reset page with a search destination.
 *
 * @returns The rendered password-reset page.
 */
function renderResetPassword(path = "/reset-password") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/forgot-password" element={<div>Request reset link</div>} />
        <Route path="/" element={<div>Search page</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

const recoverySession: Session = {
  access_token: "access-token",
  expires_in: 3600,
  refresh_token: "refresh-token",
  token_type: "bearer",
  user: {
    id: "user-id",
    app_metadata: {},
    user_metadata: {},
    aud: "authenticated",
    created_at: "2026-01-01T00:00:00Z",
  },
};

describe("ResetPassword", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    initialize.mockResolvedValue({ error: null });
    onAuthStateChange.mockImplementation(
      (callback: (event: AuthChangeEvent, session: Session | null) => void) => {
        callback("PASSWORD_RECOVERY", recoverySession);
        return { data: { subscription: { unsubscribe } } };
      },
    );
  });

  it("rejects an expired link without using an existing session", async () => {
    const user = userEvent.setup();
    renderResetPassword(
      "/reset-password#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired",
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This reset link is invalid or has expired.",
    );
    expect(screen.queryByLabelText(/^new password/i)).not.toBeInTheDocument();
    expect(updateUser).not.toHaveBeenCalled();
    expect(onAuthStateChange).not.toHaveBeenCalled();
    await user.click(screen.getByRole("link", { name: /request one/i }));
    expect(screen.getByText("Request reset link")).toBeInTheDocument();
  });

  it("does not accept an ordinary signed-in session as a recovery event", async () => {
    onAuthStateChange.mockImplementation(
      (callback: (event: AuthChangeEvent, session: Session | null) => void) => {
        callback("INITIAL_SESSION", recoverySession);
        return { data: { subscription: { unsubscribe } } };
      },
    );
    renderResetPassword();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Open a valid password reset link to continue.",
    );
    expect(screen.queryByLabelText(/^new password/i)).not.toBeInTheDocument();
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("waits for the recovery event even when an initial session arrives first", async () => {
    let callback: ((event: AuthChangeEvent, session: Session | null) => void) | undefined;
    onAuthStateChange.mockImplementation(
      (listener: (event: AuthChangeEvent, session: Session | null) => void) => {
        callback = listener;
        listener("INITIAL_SESSION", recoverySession);
        return { data: { subscription: { unsubscribe } } };
      },
    );
    const { unmount } = renderResetPassword(
      "/reset-password#access_token=token&type=recovery",
    );

    expect(screen.getByRole("status")).toHaveTextContent("Checking");
    expect(screen.queryByLabelText(/^new password/i)).not.toBeInTheDocument();
    act(() => callback?.("PASSWORD_RECOVERY", recoverySession));
    expect(screen.getByLabelText(/^new password/i)).toBeInTheDocument();
    act(() => callback?.("SIGNED_OUT", null));
    expect(screen.queryByLabelText(/^new password/i)).not.toBeInTheDocument();
    unmount();
    expect(unsubscribe).toHaveBeenCalled();
  });

  it("reports initialization errors rather than waiting indefinitely", async () => {
    initialize.mockResolvedValue({
      error: { message: "Unable to verify recovery session." },
    });
    onAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe } },
    });
    renderResetPassword("/reset-password#access_token=token&type=recovery");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unable to verify recovery session.",
    );
    expect(screen.queryByLabelText(/^new password/i)).not.toBeInTheDocument();
  });

  it("updates the password and returns to search", async () => {
    const user = userEvent.setup();
    updateUser.mockResolvedValue({ error: null });
    renderResetPassword();

    await user.type(screen.getByLabelText(/^new password/i), "secure-password");
    await user.type(
      screen.getByLabelText(/confirm new password/i),
      "secure-password",
    );
    await user.click(screen.getByRole("button", { name: /update password/i }));

    expect(updateUser).toHaveBeenCalledWith({ password: "secure-password" });
    expect(await screen.findByText("Search page")).toBeInTheDocument();
  });

  it("rejects mismatched passwords without calling Supabase", async () => {
    const user = userEvent.setup();
    renderResetPassword();

    await user.type(screen.getByLabelText(/^new password/i), "secure-password");
    await user.type(
      screen.getByLabelText(/confirm new password/i),
      "different-password",
    );
    await user.click(screen.getByRole("button", { name: /update password/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Passwords do not match.",
    );
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("shows Supabase errors when the reset link is invalid or expired", async () => {
    const user = userEvent.setup();
    updateUser.mockResolvedValue({
      error: { message: "Auth session missing" },
    });
    renderResetPassword();

    await user.type(screen.getByLabelText(/^new password/i), "secure-password");
    await user.type(
      screen.getByLabelText(/confirm new password/i),
      "secure-password",
    );
    await user.click(screen.getByRole("button", { name: /update password/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Auth session missing",
    );
    expect(screen.queryByText("Search page")).not.toBeInTheDocument();
  });
});

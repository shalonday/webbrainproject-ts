import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import ForgotPassword from "./ForgotPassword";

const { resetPasswordForEmail } = vi.hoisted(() => ({
  resetPasswordForEmail: vi.fn(),
}));

vi.mock("../../utils/supabase", () => ({
  /** Returns the mocked Supabase client used by this test. */
  getSupabaseClient: () => ({
    auth: { resetPasswordForEmail },
  }),
}));

/**
 * Renders the password-reset request page with a sign-in destination.
 *
 * @returns The rendered password-reset request page.
 */
function renderForgotPassword() {
  return render(
    <MemoryRouter initialEntries={["/forgot-password"]}>
      <Routes>
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/login" element={<div>Login page</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("ForgotPassword", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("requests a reset email with an app reset redirect", async () => {
    const user = userEvent.setup();
    resetPasswordForEmail.mockResolvedValue({ error: null });
    renderForgotPassword();

    await user.type(screen.getByLabelText(/^email/i), " learner@example.com ");
    await user.click(screen.getByRole("button", { name: /send reset link/i }));

    expect(resetPasswordForEmail).toHaveBeenCalledWith(
      "learner@example.com",
      { redirectTo: `${window.location.origin}/reset-password` },
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "If an account exists for this email",
    );
  });

  it("shows Supabase errors without claiming a reset email was sent", async () => {
    const user = userEvent.setup();
    resetPasswordForEmail.mockResolvedValue({
      error: { message: "Email rate limit exceeded" },
    });
    renderForgotPassword();

    await user.type(screen.getByLabelText(/^email/i), "learner@example.com");
    await user.click(screen.getByRole("button", { name: /send reset link/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Email rate limit exceeded",
    );
    expect(
      screen.queryByText(
        "If an account exists for this email, we’ll send password reset instructions.",
      ),
    ).not.toBeInTheDocument();
  });

  it("links back to sign in", async () => {
    const user = userEvent.setup();
    renderForgotPassword();

    await user.click(screen.getByRole("link", { name: /sign in/i }));

    expect(await screen.findByText("Login page")).toBeInTheDocument();
  });
});

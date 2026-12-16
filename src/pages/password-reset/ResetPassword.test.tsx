import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import ResetPassword from "./ResetPassword";

const { updateUser } = vi.hoisted(() => ({
  updateUser: vi.fn(),
}));

vi.mock("../../utils/supabase", () => ({
  /** Returns the mocked Supabase client used by this test. */
  getSupabaseClient: () => ({
    auth: { updateUser },
  }),
}));

/**
 * Renders the password-reset page with a search destination.
 *
 * @returns The rendered password-reset page.
 */
function renderResetPassword() {
  return render(
    <MemoryRouter initialEntries={["/reset-password"]}>
      <Routes>
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/" element={<div>Search page</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("ResetPassword", () => {
  beforeEach(() => {
    vi.clearAllMocks();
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

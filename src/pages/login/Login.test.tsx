import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import Login from "./Login";

const { signInWithPassword } = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
}));

vi.mock("../../utils/supabase", () => ({
  /** Returns the mocked Supabase client used by this test. */
  getSupabaseClient: () => ({
    auth: { signInWithPassword },
  }),
}));

/**
 * Renders Login with a destination route for asserting successful navigation.
 *
 * @returns The rendered login page.
 */
function renderLogin() {
  return render(
    <MemoryRouter initialEntries={["/login"]}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<div>Sign up page</div>} />
        <Route path="/" element={<div>Search page</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("Login", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("signs in with email and password, then returns to search", async () => {
    const user = userEvent.setup();
    signInWithPassword.mockResolvedValue({ error: null });
    renderLogin();

    await user.type(screen.getByLabelText(/email/i), "learner@example.com");
    await user.type(screen.getByLabelText(/password/i), "secure-password");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    await waitFor(() => {
      expect(signInWithPassword).toHaveBeenCalledWith({
        email: "learner@example.com",
        password: "secure-password",
      });
    });
    expect(await screen.findByText("Search page")).toBeInTheDocument();
  });

  it("shows the authentication error and stays on the login page", async () => {
    const user = userEvent.setup();
    signInWithPassword.mockResolvedValue({
      error: { message: "Invalid login credentials" },
    });
    renderLogin();

    await user.type(screen.getByLabelText(/email/i), "learner@example.com");
    await user.type(screen.getByLabelText(/password/i), "wrong-password");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Invalid login credentials",
    );
    expect(
      screen.getByRole("heading", { name: /sign in to web brain/i }),
    ).toBeVisible();
  });

  it("shows configuration errors without navigating", async () => {
    const user = userEvent.setup();
    signInWithPassword.mockRejectedValue(new Error("Supabase is not configured."));
    renderLogin();

    await user.type(screen.getByLabelText(/email/i), "learner@example.com");
    await user.type(screen.getByLabelText(/password/i), "secure-password");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Supabase is not configured.",
    );
    expect(screen.queryByText("Search page")).not.toBeInTheDocument();
  });

  it("navigates to sign up from the login page", async () => {
    const user = userEvent.setup();
    renderLogin();

    await user.click(screen.getByRole("link", { name: /sign up/i }));

    expect(await screen.findByText("Sign up page")).toBeInTheDocument();
  });
});

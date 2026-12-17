import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import SignUp from "./SignUp";

const { signUp } = vi.hoisted(() => ({
  signUp: vi.fn(),
}));

vi.mock("../../utils/supabase", () => ({
  /** Returns the mocked Supabase client used by this test. */
  getSupabaseClient: () => ({
    auth: { signUp },
  }),
}));

/**
 * Renders SignUp with destinations for asserting navigation.
 *
 * @returns The rendered sign-up page.
 */
function renderSignUp() {
  return render(
    <MemoryRouter initialEntries={["/signup"]}>
      <Routes>
        <Route path="/signup" element={<SignUp />} />
        <Route path="/" element={<div>Search page</div>} />
        <Route path="/login" element={<div>Login page</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("SignUp", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates an account and navigates to search when a session is returned", async () => {
    const user = userEvent.setup();
    signUp.mockResolvedValue({
      data: { session: { access_token: "access-token" } },
      error: null,
    });
    renderSignUp();

    await user.type(screen.getByLabelText(/^email/i), " learner@example.com ");
    await user.type(screen.getByLabelText(/^password/i), "secure-password");
    await user.type(
      screen.getByLabelText(/confirm password/i),
      "secure-password",
    );
    await user.click(screen.getByRole("button", { name: /create account/i }));

    expect(signUp).toHaveBeenCalledWith({
      email: "learner@example.com",
      password: "secure-password",
    });
    expect(await screen.findByText("Search page")).toBeInTheDocument();
  });

  it("asks the user to check their email when confirmation is required", async () => {
    const user = userEvent.setup();
    signUp.mockResolvedValue({
      data: { session: null },
      error: null,
    });
    renderSignUp();

    await user.type(screen.getByLabelText(/^email/i), "learner@example.com");
    await user.type(screen.getByLabelText(/^password/i), "secure-password");
    await user.type(
      screen.getByLabelText(/confirm password/i),
      "secure-password",
    );
    await user.click(screen.getByRole("button", { name: /create account/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Success! If you have not previously signed up with this email, you should receive a confirmation link.",
    );
    expect(screen.getByRole("link", { name: /sign in/i })).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /forgot password/i }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Search page")).not.toBeInTheDocument();
  });

  it("rejects mismatched passwords without calling Supabase", async () => {
    const user = userEvent.setup();
    renderSignUp();

    await user.type(screen.getByLabelText(/^email/i), "learner@example.com");
    await user.type(screen.getByLabelText(/^password/i), "secure-password");
    await user.type(
      screen.getByLabelText(/confirm password/i),
      "different-password",
    );
    await user.click(screen.getByRole("button", { name: /create account/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Passwords do not match.",
    );
    expect(signUp).not.toHaveBeenCalled();
  });

  it("shows Supabase authentication errors", async () => {
    const user = userEvent.setup();
    signUp.mockResolvedValue({
      data: { session: null },
      error: { message: "Password is too short" },
    });
    renderSignUp();

    await user.type(screen.getByLabelText(/^email/i), "learner@example.com");
    await user.type(screen.getByLabelText(/^password/i), "short");
    await user.type(screen.getByLabelText(/confirm password/i), "short");
    await user.click(screen.getByRole("button", { name: /create account/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Password is too short",
    );
    expect(screen.queryByText("Search page")).not.toBeInTheDocument();
  });

  it("offers sign-in and password-reset links", async () => {
    const user = userEvent.setup();
    renderSignUp();

    expect(
      screen.getByRole("link", { name: /forgot password/i }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: /sign in/i }));

    expect(await screen.findByText("Login page")).toBeInTheDocument();
  });
});

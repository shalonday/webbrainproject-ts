import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import AccountIndicator from "./AccountIndicator";

const { onAuthStateChange, signOut, unsubscribe } = vi.hoisted(() => ({
  onAuthStateChange: vi.fn(),
  signOut: vi.fn(),
  unsubscribe: vi.fn(),
}));

vi.mock("../../utils/supabase", () => ({
  /** Returns the mocked Supabase client used by this test. */
  getSupabaseClient: () => ({
    auth: { onAuthStateChange, signOut },
  }),
}));

const signedInSession: Session = {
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
    email: "learner@example.com",
  },
};

/**
 * Renders the indicator inside a router for its sign-in link.
 *
 * @returns The rendered account indicator.
 */
function renderAccountIndicator() {
  return render(
    <MemoryRouter>
      <AccountIndicator />
    </MemoryRouter>,
  );
}

describe("AccountIndicator", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows the session email and signs out of the local session", async () => {
    const user = userEvent.setup();
    let authChange:
      | ((event: AuthChangeEvent, session: Session | null) => void)
      | undefined;
    onAuthStateChange.mockImplementation(
      (callback: typeof authChange) => {
        authChange = callback;
        callback?.("INITIAL_SESSION", signedInSession);
        return { data: { subscription: { unsubscribe } } };
      },
    );
    signOut.mockImplementation(async () => {
      authChange?.("SIGNED_OUT", null);
      return { error: null };
    });
    const { unmount } = renderAccountIndicator();

    expect(
      screen.getByLabelText("Signed in as learner@example.com"),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /sign out/i }));
    expect(signOut).toHaveBeenCalledWith({ scope: "local" });

    expect(
      await screen.findByRole("link", { name: "Sign in" }),
    ).toHaveAttribute("href", "/login");

    unmount();
    expect(unsubscribe).toHaveBeenCalled();
  });

  it("shows a sign-out error returned by Supabase", async () => {
    const user = userEvent.setup();
    onAuthStateChange.mockImplementation(
      (callback: (event: AuthChangeEvent, session: Session | null) => void) => {
        callback("INITIAL_SESSION", signedInSession);
        return { data: { subscription: { unsubscribe } } };
      },
    );
    signOut.mockResolvedValue({
      error: { message: "Unable to revoke session." },
    });
    renderAccountIndicator();

    await user.click(screen.getByRole("button", { name: /sign out/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unable to revoke session.",
    );
  });

  it("shows sign in after an initial session with no user", () => {
    onAuthStateChange.mockImplementation(
      (callback: (event: AuthChangeEvent, session: Session | null) => void) => {
        callback("INITIAL_SESSION", null);
        return { data: { subscription: { unsubscribe } } };
      },
    );
    renderAccountIndicator();

    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/login",
    );
  });
});

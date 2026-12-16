import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import { act, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import AccountIndicator from "./AccountIndicator";

const { onAuthStateChange, unsubscribe } = vi.hoisted(() => ({
  onAuthStateChange: vi.fn(),
  unsubscribe: vi.fn(),
}));

vi.mock("../../utils/supabase", () => ({
  /** Returns the mocked Supabase client used by this test. */
  getSupabaseClient: () => ({
    auth: { onAuthStateChange },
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

  it("shows the email from the active session and updates after sign-out", () => {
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
    const { unmount } = renderAccountIndicator();

    expect(
      screen.getByLabelText("Signed in as learner@example.com"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Sign in" })).not.toBeInTheDocument();

    act(() => authChange?.("SIGNED_OUT", null));
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/login",
    );

    unmount();
    expect(unsubscribe).toHaveBeenCalled();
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

import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as perkClientModule from "../../api/perkClient";
import type { AnalyzeResponse } from "../../types/types";
import { server } from "../setup";
import {
  countTreeRequests,
  getSearchInput,
  performSearch,
  renderSearchPage,
  waitForGraphToLoad,
} from "./searchTestUtils";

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

const analyzeUrlMock = vi.fn().mockResolvedValue({
  url: "https://developer.mozilla.org/en-US/docs/Web/JavaScript",
  title: "JavaScript Guide",
  content: "JavaScript guide content",
  prerequisites: [],
  objectives: [],
});

const viableAnalyzeResponse: AnalyzeResponse = {
  url: "https://developer.mozilla.org/en-US/docs/Web/JavaScript",
  title: "JavaScript Guide",
  content: "JavaScript guide content",
  prerequisites: [{ name: "Variables", uuid: null }],
  objectives: [{ name: "Functions", uuid: null }],
};

/**
 * Tests for the Search input box functionality.
 */
describe("Search input box", () => {
  beforeEach(() => {
    onAuthStateChange.mockImplementation(
      (callback: (event: AuthChangeEvent, session: Session | null) => void) => {
        callback("INITIAL_SESSION", signedInSession);
        return { data: { subscription: { unsubscribe } } };
      },
    );
  });

  it(
    "is focused when tab is pressed four times (skips FABs)",
    { timeout: 20000 },
    async () => {
      onAuthStateChange.mockImplementation(() => ({
        data: { subscription: { unsubscribe } },
      }));
      renderSearchPage();
      const user = userEvent.setup();
      await waitForGraphToLoad();

      const searchInput = getSearchInput();
      expect(searchInput).toBeInTheDocument();

      expect(document.body).toHaveFocus();
      // First tab focuses the chatbot FAB
      await user.tab();
      // Second tab focuses the export progress FAB
      await user.tab();
      // Third tab focuses the import progress FAB
      await user.tab();
      // Fourth tab focuses the search input
      await user.tab();
      expect(searchInput).toHaveFocus();
    },
  );

  it("is focused when clicked", async () => {
    renderSearchPage();
    const user = userEvent.setup();
    await waitForGraphToLoad();

    const searchInput = getSearchInput();
    expect(searchInput).toBeInTheDocument();
    await user.click(searchInput);
    expect(searchInput).toHaveFocus();
  });

  it("shows an add URL action and opens a prefilled dialog for URL-like text", async () => {
    renderSearchPage();
    const user = userEvent.setup();
    await waitForGraphToLoad();

    const searchInput = getSearchInput();
    await user.click(searchInput);
    await user.keyboard("https://example.com/learn");

    const addUrlButton = screen.getByRole("button", { name: /add url/i });
    expect(addUrlButton).toBeInTheDocument();

    await user.click(addUrlButton);

    const dialog = await screen.findByRole("dialog", { name: /add url/i });
    expect(dialog).toBeInTheDocument();
    expect(screen.getByLabelText(/^URL$/i)).toHaveValue(
      "https://example.com/learn",
    );
  });

  it("prompts signed-out users to sign in before adding a URL", async () => {
    onAuthStateChange.mockImplementation(
      (callback: (event: AuthChangeEvent, session: Session | null) => void) => {
        callback("INITIAL_SESSION", null);
        return { data: { subscription: { unsubscribe } } };
      },
    );
    renderSearchPage();
    const user = userEvent.setup();
    await waitForGraphToLoad();

    await user.click(getSearchInput());
    await user.keyboard("https://example.com/learn");
    await user.click(screen.getByRole("button", { name: /add url/i }));

    const signInDialog = await screen.findByRole("dialog", {
      name: /sign in required/i,
    });
    expect(
      within(signInDialog).getByText(
        "You need to sign in before you can add a URL.",
      ),
    ).toBeInTheDocument();
    expect(
      within(signInDialog).getByRole("link", { name: "Sign in" }),
    ).toHaveAttribute("href", "/login");
    expect(
      screen.queryByRole("dialog", { name: /^add url$/i }),
    ).not.toBeInTheDocument();

    await user.click(within(signInDialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: /sign in required/i }),
      ).not.toBeInTheDocument(),
    );
  });

  it.each([
    "not-a-valid-url",
    "https://",
    "https://example.com:abc",
  ])("rejects malformed URL: %s in the ingestion dialog", async (invalidUrl) => {
    renderSearchPage();
    const user = userEvent.setup();
    await waitForGraphToLoad();

    const searchInput = getSearchInput();
    await user.click(searchInput);
    await user.keyboard("https://example.com/learn");

    await user.click(screen.getByRole("button", { name: /add url/i }));

    const dialog = await screen.findByRole("dialog", { name: /add url/i });
    const urlField = screen.getByLabelText(/^URL$/i);
    const submitButton = within(dialog).getByRole("button", {
      name: /^add url$/i,
    });

    await user.clear(urlField);
    await user.type(urlField, invalidUrl);

    expect(urlField).toHaveValue(invalidUrl);
    expect(screen.getByText("Enter a valid HTTPS URL.")).toBeInTheDocument();
    expect(submitButton).toBeDisabled();
  });

  it.each([
    "javascript:alert(1)",
    "ftp://files.example.com/report.pdf",
    "mailto:user@example.com",
    "http://example.com",
    "http://www.example.com/path",
  ])(
    "rejects URL with unsupported protocol: %s in the ingestion dialog",
    async (invalidUrl) => {
      renderSearchPage();
      const user = userEvent.setup();
      await waitForGraphToLoad();

      const searchInput = getSearchInput();
      await user.click(searchInput);
      await user.keyboard("https://example.com/learn");

      await user.click(screen.getByRole("button", { name: /add url/i }));

      const dialog = await screen.findByRole("dialog", { name: /add url/i });
      const urlField = screen.getByLabelText(/^URL$/i);
      const submitButton = within(dialog).getByRole("button", {
        name: /^add url$/i,
      });

      await user.clear(urlField);
      await user.type(urlField, invalidUrl);

      expect(urlField).toHaveValue(invalidUrl);
      expect(screen.getByText("Enter a valid HTTPS URL.")).toBeInTheDocument();
      expect(submitButton).toBeDisabled();
    },
  );

  it(
    "submits a valid URL to the ingestion endpoint when confirmed",
    { timeout: 20000 },
    async () => {
      analyzeUrlMock.mockClear();
      vi.spyOn(perkClientModule, "createPerkAPIClient").mockReturnValue({
        analyzeUrl: analyzeUrlMock,
      } as never);

      renderSearchPage();
      const user = userEvent.setup();
      await waitForGraphToLoad();

      const searchInput = getSearchInput();
      await user.click(searchInput);
      await user.keyboard(
        "https://developer.mozilla.org/en-US/docs/Web/JavaScript",
      );
      await user.click(screen.getByRole("button", { name: /add url/i }));

      const dialog = await screen.findByRole("dialog", { name: /add url/i });
      const submitButton = within(dialog).getByRole("button", {
        name: /^add url$/i,
      });

      await user.click(submitButton);

      expect(analyzeUrlMock).toHaveBeenCalledWith(
        "https://developer.mozilla.org/en-US/docs/Web/JavaScript",
      );
      expect(
        screen.queryByRole("dialog", { name: /add url/i }),
      ).not.toBeInTheDocument();
    },
  );

  it(
    "navigates to Edit and displays strings when both candidate groups are non-empty",
    { timeout: 20000 },
    async () => {
      analyzeUrlMock.mockResolvedValueOnce(viableAnalyzeResponse);
      vi.spyOn(perkClientModule, "createPerkAPIClient").mockReturnValue({
        analyzeUrl: analyzeUrlMock,
      } as never);

      renderSearchPage();
      const user = userEvent.setup();
      await waitForGraphToLoad();

      const searchInput = getSearchInput();
      await user.click(searchInput);
      await user.keyboard(viableAnalyzeResponse.url);
      await user.click(screen.getByRole("button", { name: /add url/i }));

      const dialog = await screen.findByRole("dialog", { name: /add url/i });
      await user.click(
        within(dialog).getByRole("button", { name: /^add url$/i }),
      );

      expect(
        await screen.findByRole("heading", { name: "Prerequisites" }),
      ).toBeInTheDocument();
      expect(screen.getByText("Variables")).toBeInTheDocument();
      expect(screen.getByText("Functions")).toBeInTheDocument();
    },
  );

  it("shows the backend error message when URL submission fails", async () => {
    const failedAnalyzeUrlMock = vi.fn().mockRejectedValue({
      response: {
        data: {
          error: "URL domain is not allowed for ingestion.",
        },
      },
    });

    vi.spyOn(perkClientModule, "createPerkAPIClient").mockReturnValue({
      analyzeUrl: failedAnalyzeUrlMock,
    } as never);

    renderSearchPage();
    const user = userEvent.setup();
    await waitForGraphToLoad();

    const searchInput = getSearchInput();
    await user.click(searchInput);
    await user.keyboard("https://example.com/learn");
    await user.click(screen.getByRole("button", { name: /add url/i }));

    const dialog = await screen.findByRole("dialog", { name: /add url/i });
    const submitButton = within(dialog).getByRole("button", {
      name: /^add url$/i,
    });

    await user.click(submitButton);

    expect(
      await screen.findByText("URL domain is not allowed for ingestion."),
    ).toBeInTheDocument();
  });

  it("when focused, pressing Enter filters locally without refetching", async () => {
    const requests: string[] = [];
    /**
     * Collects each MSW-captured request so the test can assert a fetch occurred.
     *
     * @param params - Object containing the request.
     * @param params.request - The MSW request object.
     */
    const handleRequestStart = ({ request }: { request: Request }) => {
      requests.push(`${request.method} ${request.url}`);
    };

    server.events.on("request:start", handleRequestStart);

    try {
      renderSearchPage();
      await waitForGraphToLoad();

      const initialTreeRequests = countTreeRequests(requests);
      const user = userEvent.setup();

      await performSearch(user, "javascript");

      await expect(async () => {
        await waitForGraphToLoad();
      }).not.toThrow();

      expect(countTreeRequests(requests)).toBe(initialTreeRequests);
    } finally {
      server.events.removeAllListeners("request:start");
    }
  }, 60000);
});

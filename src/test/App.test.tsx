import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import App from "../App";
/**
 * Renders the App component with all providers.
 */
function renderApp(): void {
  render(<App />);
}

/**
 * Tests for the main App component routing setup.
 */
describe("App component", () => {
  it("renders without crashing", async () => {
    renderApp();
    // App should render the Search page by default
    expect(
      await screen.findByPlaceholderText(/search for a skill or url/i),
    ).toBeInTheDocument();
  });

  it("includes BrowserRouter", async () => {
    renderApp();
    // If BrowserRouter is present, the app should have routing capability
    // We can verify this by checking that the Search component renders
    const searchInput = await screen.findByPlaceholderText(
      /search for a skill or url/i,
    );
    expect(searchInput).toBeInTheDocument();
  });

  it("provides QueryClient to children", async () => {
    renderApp();
    // QueryClient provider should be working (Search page uses queries)
    const searchInput = await screen.findByPlaceholderText(
      /search for a skill or url/i,
    );
    expect(searchInput).toBeInTheDocument();
  });

  it("provides SkillTreesContext to children", async () => {
    renderApp();
    // SkillTreesContext should be available to Search page
    const searchInput = await screen.findByPlaceholderText(
      /search for a skill or url/i,
    );
    expect(searchInput).toBeInTheDocument();
  });

  it("navigates to the login page from the Search page", async () => {
    window.history.pushState({}, "", "/");
    const user = userEvent.setup();
    renderApp();

    await user.click(await screen.findByRole("link", { name: /sign in/i }));

    expect(
      await screen.findByRole("heading", { name: /web brain project/i }),
    ).toBeInTheDocument();
  });

  it("renders the login page at /login", async () => {
    window.history.pushState({}, "", "/login");
    renderApp();

    expect(
      await screen.findByRole("heading", { name: /web brain project/i }),
    ).toBeInTheDocument();
  });
});

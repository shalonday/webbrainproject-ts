import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BASE_URL } from "../../common-constants";
import { server } from "../../test/setup";
import type { AnalyzeResponse, Tree } from "../../types/types";
import Edit from "./Edit";

const { authListeners, onAuthStateChange, signOut, unsubscribe } = vi.hoisted(
  () => ({
    authListeners: [] as Array<
      (event: AuthChangeEvent, session: Session | null) => void
    >,
    onAuthStateChange: vi.fn(),
    signOut: vi.fn(),
    unsubscribe: vi.fn(),
  }),
);

vi.mock("../../utils/supabase", () => ({
  /** Returns the mocked Supabase client used by this test. */
  getSupabaseClient: () => ({
    auth: { onAuthStateChange, signOut },
  }),
}));

const sigmaInstances =
  (
    globalThis as {
      __sigmaMockInstances?: Array<{
        graph: {
          nodes: () => string[];
          getNodeAttributes: (node: string) => { label: string };
        };
        handlers: Record<string, (event: { node: string }) => void>;
      }>;
    }
  ).__sigmaMockInstances ?? [];

const response: AnalyzeResponse = {
  content: "Lesson content",
  objectives: [{ name: "New skill", uuid: null }],
  prerequisites: [
    {
      assessmentUrls: ["https://example.com/existing"],
      name: "Existing skill",
      uuid: "existing-skill",
    },
  ],
  title: "Lesson",
  url: "https://example.com/lesson",
};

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

/** Renders the edit route with analyzed skills. */
function renderEdit() {
  render(
    <MemoryRouter
      initialEntries={[
        { pathname: "/edit", state: { analyzeResponse: response } },
      ]}
    >
      <Routes>
        <Route element={<Edit />} path="/edit" />
      </Routes>
    </MemoryRouter>,
  );
}

/**
 * Sends a node click to the active mock renderer.
 *
 * @param node - The graph node ID.
 */
function clickNode(node: string) {
  act(() => sigmaInstances.at(-1)!.handlers.clickNode({ node }));
}

afterEach(() => {
  sigmaInstances.length = 0;
});

beforeEach(() => {
  authListeners.length = 0;
  onAuthStateChange.mockImplementation(
    (callback: (event: AuthChangeEvent, session: Session | null) => void) => {
      authListeners.push(callback);
      callback("INITIAL_SESSION", signedInSession);
      return { data: { subscription: { unsubscribe } } };
    },
  );
  signOut.mockImplementation(async () => {
    authListeners.forEach((callback) => callback("SIGNED_OUT", null));
    return { error: null };
  });
});

describe("Edit skill interactions", () => {
  it("adds prerequisite and objective skills with assessment URLs", async () => {
    const user = userEvent.setup();
    let submittedTree: Tree | undefined;
    server.use(
      http.post(`${BASE_URL}/ingest/submit`, async ({ request }) => {
        const body = (await request.json()) as { tree: Tree };
        submittedTree = body.tree;
        return HttpResponse.json({ outcome: "sent_for_review" });
      }),
    );
    renderEdit();

    await user.click(
      screen.getByRole("button", { name: "Add prerequisite skill" }),
    );
    await user.type(
      screen.getByRole("textbox", { name: "Skill name" }),
      "Existing skill",
    );
    await user.click(screen.getByRole("button", { name: "Add skill" }));
    expect(
      screen.getByText("A skill with this name is already in the graph."),
    ).toBeInTheDocument();

    const prerequisiteName = screen.getByRole("textbox", {
      name: "Skill name",
    });
    await user.clear(prerequisiteName);
    await user.type(prerequisiteName, "New prerequisite");
    await user.type(
      screen.getByRole("textbox", { name: "Assessment URL" }),
      "https://example.com/prerequisite-assessment",
    );
    await user.click(screen.getByRole("button", { name: /^Add$/ }));
    await user.click(screen.getByRole("button", { name: "Add skill" }));

    await user.click(
      screen.getByRole("button", { name: "Add objective skill" }),
    );
    await user.type(
      screen.getByRole("textbox", { name: "Skill name" }),
      "New objective",
    );
    await user.click(screen.getByRole("button", { name: "Add skill" }));
    await user.click(screen.getByRole("button", { name: "Submit" }));

    expect(
      await screen.findByText("Submission sent for administrator review."),
    ).toBeInTheDocument();
    const urlId = submittedTree?.nodes.find((node) => node.type === "url")?.uuid;
    const prerequisite = submittedTree?.nodes.find(
      (node) => node.name === "New prerequisite",
    );
    const objective = submittedTree?.nodes.find(
      (node) => node.name === "New objective",
    );
    expect(prerequisite?.assessmentUrls).toEqual([
      "https://example.com/prerequisite-assessment",
    ]);
    expect(submittedTree?.links).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          source: prerequisite?.uuid,
          target: urlId,
        }),
        expect.objectContaining({
          source: urlId,
          target: objective?.uuid,
        }),
      ]),
    );
  });

  it("deletes a skill and its connected links after confirmation", async () => {
    const user = userEvent.setup();
    let submittedTree: Tree | undefined;
    server.use(
      http.post(`${BASE_URL}/ingest/submit`, async ({ request }) => {
        const body = (await request.json()) as { tree: Tree };
        submittedTree = body.tree;
        return HttpResponse.json({ outcome: "sent_for_review" });
      }),
    );
    renderEdit();

    clickNode("existing-skill");
    await user.click(screen.getByRole("button", { name: "Delete skill" }));
    expect(screen.getByText(/Delete "Existing skill"/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^Delete$/ }));
    await user.click(screen.getByRole("button", { name: "Submit" }));

    expect(
      await screen.findByText("Submission sent for administrator review."),
    ).toBeInTheDocument();
    expect(
      submittedTree?.nodes.some((node) => node.uuid === "existing-skill"),
    ).toBe(false);
    expect(
      submittedTree?.links.some(
        (link) =>
          link.source === "existing-skill" || link.target === "existing-skill",
      ),
    ).toBe(false);
    expect(submittedTree?.links).toHaveLength(1);
  });

  it("renames new skills without changing their graph IDs and retains added URLs", async () => {
    const user = userEvent.setup();
    renderEdit();
    const nodeId = "candidate-skill:New%20skill";
    clickNode(nodeId);
    const name = screen.getByRole("textbox", { name: "Skill name" });
    await user.clear(name);
    await user.type(name, "Renamed skill");
    await user.type(
      screen.getByRole("textbox", { name: "Assessment URL" }),
      "https://example.com/new",
    );
    await user.click(screen.getByRole("button", { name: "Add" }));
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(sigmaInstances.at(-1)!.graph.getNodeAttributes(nodeId).label).toBe(
      "Renamed skill",
    );
    clickNode(nodeId);
    expect(screen.getByRole("textbox", { name: "Skill name" })).toHaveValue(
      "Renamed skill",
    );
    expect(screen.getByText("https://example.com/new")).toBeInTheDocument();
  });

  describe("Edit submission", () => {
    it("disables submit and explains sign-in is required after signing out", async () => {
      const user = userEvent.setup();
      renderEdit();

      await user.click(screen.getByRole("button", { name: /sign out/i }));

      const submitButton = screen.getByRole("button", { name: "Submit" });
      expect(submitButton).toBeDisabled();
      await user.hover(submitButton.parentElement!);
      expect(await screen.findByRole("tooltip")).toHaveTextContent(
        "No user is currently signed in. Sign in to submit.",
      );
      expect(signOut).toHaveBeenCalledWith({ scope: "local" });
    });

    it("sends the edited graph and prevents repeat submissions after success", async () => {
      const user = userEvent.setup();
      let submittedBody: { tree: Tree; addedBy: string } | undefined;
      let authorizationHeader: string | null = null;
      server.use(
        http.post(`${BASE_URL}/ingest/submit`, async ({ request }) => {
          authorizationHeader = request.headers.get("authorization");
          submittedBody = (await request.json()) as {
            tree: Tree;
            addedBy: string;
          };
          return HttpResponse.json({ outcome: "sent_for_review" });
        }),
      );
      renderEdit();
      clickNode("candidate-skill:New%20skill");
      const name = screen.getByRole("textbox", { name: "Skill name" });
      await user.clear(name);
      await user.type(name, "Reviewed skill");
      await user.click(screen.getByRole("button", { name: "Save" }));
      await user.click(screen.getByRole("button", { name: "Submit" }));

      expect(
        await screen.findByText("Submission sent for administrator review."),
      ).toBeInTheDocument();
      expect(authorizationHeader).toBe("Bearer access-token");
      expect(submittedBody?.addedBy).toBe("learner@example.com");
      expect(submittedBody?.tree.nodes).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ type: "skill", name: "Reviewed skill" }),
          expect.objectContaining({ type: "url", name: response.url }),
        ]),
      );
      expect(submittedBody?.tree.links).toHaveLength(2);
      expect(screen.getByRole("button", { name: "Submit" })).toBeDisabled();
    });

    it("shows successful execution when the API reports an executed outcome", async () => {
      const user = userEvent.setup();
      server.use(
        http.post(`${BASE_URL}/ingest/submit`, () =>
          HttpResponse.json({ outcome: "executed" }),
        ),
      );
      renderEdit();
      await user.click(screen.getByRole("button", { name: "Submit" }));

      expect(
        await screen.findByText("Submission executed successfully."),
      ).toBeInTheDocument();
    });

    it("shows delivery errors and permits retry", async () => {
      const user = userEvent.setup();
      server.use(
        http.post(`${BASE_URL}/ingest/submit`, () =>
          HttpResponse.json({ error: "Email unavailable." }, { status: 503 }),
        ),
      );
      renderEdit();
      await user.click(screen.getByRole("button", { name: "Submit" }));
      expect(await screen.findByText("Email unavailable.")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Submit" })).toBeEnabled();
    });
  });

  it("locks existing names and appends without removing existing URLs", async () => {
    const user = userEvent.setup();
    renderEdit();
    clickNode("existing-skill");
    expect(screen.getByRole("textbox", { name: "Skill name" })).toBeDisabled();
    await user.type(
      screen.getByRole("textbox", { name: "Assessment URL" }),
      "https://example.com/second",
    );
    await user.click(screen.getByRole("button", { name: "Add" }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    clickNode("existing-skill");
    const list = screen.getByRole("list", { name: "Assessment URLs" });
    expect(
      within(list).getByText("https://example.com/existing"),
    ).toBeInTheDocument();
    expect(
      within(list).getByText("https://example.com/second"),
    ).toBeInTheDocument();
    expect(within(list).queryByRole("button")).not.toBeInTheDocument();
  });

  it("rejects invalid and duplicate URLs and discards cancelled edits", async () => {
    const user = userEvent.setup();
    renderEdit();
    clickNode("existing-skill");
    const input = screen.getByRole("textbox", { name: "Assessment URL" });
    await user.type(input, "invalid");
    await user.click(screen.getByRole("button", { name: "Add" }));
    expect(
      screen.getByText("Enter a valid HTTP or HTTPS URL."),
    ).toBeInTheDocument();
    await user.clear(input);
    await user.type(input, "https://example.com/existing");
    await user.click(screen.getByRole("button", { name: "Add" }));
    expect(
      screen.getByText("This assessment URL has already been added."),
    ).toBeInTheDocument();
    await user.clear(input);
    await user.type(input, "https://example.com/discarded");
    await user.click(screen.getByRole("button", { name: "Add" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    clickNode("existing-skill");
    expect(
      screen.queryByText("https://example.com/discarded"),
    ).not.toBeInTheDocument();
  });

  it("does not open the editor for URL nodes", () => {
    renderEdit();
    const graph = sigmaInstances.at(-1)!.graph;
    const urlId = graph
      .nodes()
      .find((node) => graph.getNodeAttributes(node).label === response.url)!;
    clickNode(urlId);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

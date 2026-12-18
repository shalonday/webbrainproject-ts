import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { PerkAPIClient } from "../api/perkClient";
import { BASE_URL } from "../common-constants";
import { server } from "../test/setup";
import type { Tree } from "../types/types";

describe("PerkAPIClient", () => {
  it("should search by similarity", async () => {
    const client = new PerkAPIClient(BASE_URL);
    const results = await client.searchBySimilarity("javascript");
    expect(results).toHaveLength(2);
    expect(results[0].node.name).toBe("JavaScript Basics");
  });

  it("should analyze a URL for ingestion", async () => {
    const client = new PerkAPIClient(BASE_URL);
    const response = await client.analyzeUrl("https://example.com/lesson");

    expect(response).toEqual({
      url: "https://example.com/lesson",
      title: "Mock page title",
      content: "Mock page content",
      prerequisites: [],
      objectives: [],
    });
  });

  it("submitIngestion(graph, email, token) => returns outcome and sends bearer token", async () => {
    let authorizationHeader: string | null = null;
    server.use(
      http.post(`${BASE_URL}/ingest/submit`, ({ request }) => {
        authorizationHeader = request.headers.get("authorization");
        return HttpResponse.json({ outcome: "sent_for_review" });
      }),
    );
    const client = new PerkAPIClient(BASE_URL);
    const tree: Tree = { nodes: [], links: [] };

    await expect(
      client.submitIngestion(tree, "learner@example.com", "access-token"),
    ).resolves.toBe("sent_for_review");
    expect(authorizationHeader).toBe("Bearer access-token");
  });

  it("submitIngestion(graph, email, token) => rejects an unknown outcome", async () => {
    server.use(
      http.post(`${BASE_URL}/ingest/submit`, () =>
        HttpResponse.json({ outcome: "queued" }),
      ),
    );
    const client = new PerkAPIClient(BASE_URL);

    await expect(
      client.submitIngestion({ nodes: [], links: [] }, "learner@example.com", "access-token"),
    ).rejects.toThrow("invalid ingestion outcome");
  });
});

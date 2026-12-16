import { describe, expect, it } from "vitest";

import type { Tree } from "../../types/types";
import { transformSubmissionToCypher } from "./transformSubmissionToCypher";

const tree: Tree = {
  nodes: [
    { uuid: "url-id", type: "url", name: "https://example.com/lesson" },
    {
      uuid: "existing",
      type: "skill",
      name: "Existing",
      assessmentUrls: ["https://example.com/one", "https://example.com/two"],
    },
    {
      uuid: "candidate-skill:new",
      type: "skill",
      name: 'New "skill" \\ \n MATCH (n) DETACH DELETE n',
      assessmentUrls: ["https://example.com/test"],
    },
  ],
  links: [
    { uuid: "one", source: "existing", target: "url-id" },
    { uuid: "two", source: "url-id", target: "candidate-skill:new" },
  ],
};

describe("transformSubmissionToCypher", () => {
  const addedBy = "learner@example.com";

  it("matches existing skills first and merges nodes, URLs and directed relationships", () => {
    const query = transformSubmissionToCypher(tree, addedBy);
    expect(query).toContain('MATCH (skill0:Skill {uuid: "existing"})');
    expect(query.indexOf("MATCH")).toBeLessThan(query.indexOf("MERGE"));
    expect(query).toContain('MERGE (url:URL {name: "https://example.com/lesson"})');
    expect(query).toContain(
      `ON CREATE SET url.uuid = randomUUID(), url.added_by = "${addedBy}", url.date_added = datetime()`,
    );
    expect(query).toMatch(/MERGE \(skill1:Skill \{uuid: "[0-9a-f-]+"\}\)/);
    expect(query).toContain(
      `ON CREATE SET skill1.name = ${JSON.stringify(tree.nodes[2].name)}, skill1.added_by = "${addedBy}", skill1.date_added = datetime()`,
    );
    expect(query).toContain(
      'FOREACH (assessmentUrl IN ["https://example.com/one", "https://example.com/two"] |',
    );
    expect(query).toContain(
      "WHEN assessmentUrl IN coalesce(skill0.assessmentUrls, [])",
    );
    expect(query).toContain(
      "ELSE coalesce(skill0.assessmentUrls, []) + assessmentUrl",
    );
    expect(query).toContain(
      'FOREACH (assessmentUrl IN ["https://example.com/test"] |',
    );
    expect(query).toContain(
      "WHEN assessmentUrl IN coalesce(skill1.assessmentUrls, [])",
    );
    expect(query).toContain("(skill0)-[relationship0:IS_PREREQUISITE_TO]->(url)");
    expect(query).toContain("(url)-[relationship1:TEACHES]->(skill1)");
    expect(query).toContain(
      `ON CREATE SET relationship1.uuid = randomUUID(), relationship1.added_by = "${addedBy}", relationship1.date_added = datetime()`,
    );
    expect(query).toContain(
      `ON CREATE SET relationship0.uuid = randomUUID(), relationship0.added_by = "${addedBy}", relationship0.date_added = datetime()`,
    );
    expect(query).toMatch(/RETURN url;$/);
  });

  it("rejects malformed relationships and duplicate node IDs", () => {
    expect(() =>
      transformSubmissionToCypher({
        ...tree,
        links: [{ uuid: "bad", source: "missing", target: "url-id" }],
      }, addedBy),
    ).toThrow("unknown node");
    expect(() =>
      transformSubmissionToCypher(
        { ...tree, nodes: [...tree.nodes, tree.nodes[1]] },
        addedBy,
      ),
    ).toThrow("duplicate node IDs");
  });

  it("requires a non-empty submitter email", () => {
    expect(() => transformSubmissionToCypher(tree, " ")).toThrow(
      "signed-in user's email",
    );
  });
});

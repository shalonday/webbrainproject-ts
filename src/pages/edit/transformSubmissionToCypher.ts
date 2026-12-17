import type { Link, Tree, WBNode } from "../../types/types";

type CypherRelationshipType = "IS_PREREQUISITE_TO" | "TEACHES";

/**
 * Quotes a value as a Cypher string literal.
 *
 * @param value - Text to quote.
 * @returns A safely escaped string literal.
 */
function quote(value: string): string {
  return JSON.stringify(value);
}

/**
 * Finds and validates the single URL node in the submission.
 *
 * @param nodes - Submitted graph nodes.
 * @returns The submission's URL node.
 */
function getSubmissionUrl(nodes: WBNode[]): WBNode {
  const urls = nodes.filter((node) => node.type === "url");
  if (urls.length !== 1 || !urls[0].name.trim()) {
    throw new Error("The submission must contain exactly one URL.");
  }

  return urls[0];
}

/**
 * Creates a node lookup after rejecting duplicate node IDs.
 *
 * @param nodes - Submitted graph nodes.
 * @returns Nodes indexed by ID.
 */
function indexNodes(nodes: WBNode[]): Map<string, WBNode> {
  const nodesById = new Map(nodes.map((node) => [node.uuid, node]));
  if (nodesById.size !== nodes.length) {
    throw new Error("The submission contains duplicate node IDs.");
  }

  return nodesById;
}

/**
 * Selects and validates the submitted skill nodes.
 *
 * @param nodes - Submitted graph nodes.
 * @returns Valid skill nodes.
 */
function getSubmissionSkills(nodes: WBNode[]): WBNode[] {
  const skills = nodes.filter((node) => node.type === "skill");
  if (skills.some((skill) => !skill.uuid || !skill.name.trim())) {
    throw new Error("Every skill must have an ID and a name.");
  }

  return skills;
}

/**
 * Assigns stable Cypher variable names to each submitted node.
 *
 * @param url - The submitted URL node.
 * @param skills - Submitted skills.
 * @returns Node IDs mapped to Cypher variable names.
 */
function createVariableNames(
  url: WBNode,
  skills: WBNode[],
): Map<string, string> {
  const variableNames = new Map<string, string>([[url.uuid, "url"]]);
  skills.forEach((skill, index) => {
    variableNames.set(skill.uuid, `skill${index}`);
  });
  return variableNames;
}

/**
 * Creates matches for existing skills so missing skills prevent all writes.
 *
 * @param skills - Submitted skills.
 * @param variableNames - Node ID to Cypher variable mapping.
 * @returns Cypher MATCH statements.
 */
function createExistingSkillMatches(
  skills: WBNode[],
  variableNames: Map<string, string>,
): string[] {
  return skills
    .filter((skill) => !skill.uuid.startsWith("candidate-skill:"))
    .map(
      (skill) =>
        `MATCH (${variableNames.get(skill.uuid)}:Skill {uuid: ${quote(skill.uuid)}})`,
    );
}

/**
 * Creates Cypher statements to merge the URL and its skills.
 *
 * @param url - The submitted URL node.
 * @param skills - Submitted skills.
 * @param variableNames - Node ID to Cypher variable mapping.
 * @returns Cypher node merge statements.
 */
function createNodeMerges(
  url: WBNode,
  skills: WBNode[],
  variableNames: Map<string, string>,
  addedBy: string,
): string[] {
  const lines = [
    `MERGE (url:URL {name: ${quote(url.name)}})`,
    `ON CREATE SET url.uuid = randomUUID(), url.added_by = ${quote(addedBy)}, url.date_added = datetime()`,
  ];

  for (const skill of skills) {
    const variable = variableNames.get(skill.uuid);
    if (!variable) {
      throw new Error("A submitted skill does not have a Cypher variable.");
    }

    if (skill.uuid.startsWith("candidate-skill:")) {
      lines.push(
        `MERGE (${variable}:Skill {uuid: ${quote(crypto.randomUUID())}})`,
        `ON CREATE SET ${variable}.name = ${quote(skill.name)}, ${variable}.added_by = ${quote(addedBy)}, ${variable}.date_added = datetime()`,
      );
    }
    const assessmentUrlMerge = createAssessmentUrlMerge(skill, variable);
    if (assessmentUrlMerge) lines.push(assessmentUrlMerge);
  }

  return lines;
}

/**
 * Creates a merge that appends only new assessment URLs.
 *
 * @param skill - Skill containing the submitted URLs.
 * @param variable - Cypher variable for the skill.
 * @returns A Cypher statement, or undefined when there are no URLs to add.
 */
function createAssessmentUrlMerge(
  skill: WBNode,
  variable: string,
): string | undefined {
  if (!skill.assessmentUrls?.length) return undefined;

  const urls = `[${skill.assessmentUrls.map(quote).join(", ")}]`;
  // Append each URL only when it is not already attached to this skill.
  return `FOREACH (assessmentUrl IN ${urls} |
  SET ${variable}.assessmentUrls = CASE
    WHEN assessmentUrl IN coalesce(${variable}.assessmentUrls, [])
    THEN ${variable}.assessmentUrls
    ELSE coalesce(${variable}.assessmentUrls, []) + assessmentUrl
  END
)`;
}

/**
 * Determines the relationship type allowed by the graph's direction rules.
 *
 * @param source - Relationship source node.
 * @param target - Relationship target node.
 * @returns The relationship type.
 */
function getRelationshipType(
  source: WBNode,
  target: WBNode,
): CypherRelationshipType {
  if (source.type === "skill" && target.type === "url") {
    return "IS_PREREQUISITE_TO";
  }
  if (source.type === "url" && target.type === "skill") {
    return "TEACHES";
  }

  throw new Error("A submission relationship has an invalid direction.");
}

/**
 * Creates relationship merges after validating their endpoints and direction.
 *
 * @param links - Submitted graph relationships.
 * @param nodesById - Node lookup.
 * @param variableNames - Node ID to Cypher variable mapping.
 * @returns Cypher relationship merge blocks.
 */
function createRelationshipMerges(
  links: Link[],
  nodesById: Map<string, WBNode>,
  variableNames: Map<string, string>,
  addedBy: string,
): string[] {
  return links.map((link, index) => {
    const source = nodesById.get(link.source);
    const target = nodesById.get(link.target);
    if (!source || !target) {
      throw new Error("A submission relationship references an unknown node.");
    }

    const sourceVariable = variableNames.get(link.source);
    const targetVariable = variableNames.get(link.target);
    if (!sourceVariable || !targetVariable) {
      throw new Error("A submission relationship has no Cypher variable.");
    }

    const relationship = `relationship${index}`;
    const type = getRelationshipType(source, target);
    return `MERGE (${sourceVariable})-[${relationship}:${type}]->(${targetVariable})
ON CREATE SET ${relationship}.uuid = randomUUID(), ${relationship}.added_by = ${quote(addedBy)}, ${relationship}.date_added = datetime()`;
  });
}

/**
 * Builds an idempotent query for the reviewed URL, skills and relationships.
 * Existing skills are matched before any writes so a missing skill cannot result
 * in a partially merged submission.
 *
 * @param tree - The reviewed URL and its prerequisite and objective skills.
 * @param addedBy - Email address of the signed-in user submitting the graph.
 * @returns A standalone Cypher query for an administrator to review.
 */
export function transformSubmissionToCypher(tree: Tree, addedBy: string): string {
  if (!addedBy.trim()) {
    throw new Error("The submission requires a signed-in user's email.");
  }

  const url = getSubmissionUrl(tree.nodes);
  const nodesById = indexNodes(tree.nodes);
  const skills = getSubmissionSkills(tree.nodes);
  const variableNames = createVariableNames(url, skills);
  const lines = [
    ...createExistingSkillMatches(skills, variableNames),
    ...createNodeMerges(url, skills, variableNames, addedBy),
    ...createRelationshipMerges(tree.links, nodesById, variableNames, addedBy),
  ];

  return `${lines.join("\n")}\nRETURN url;`;
}

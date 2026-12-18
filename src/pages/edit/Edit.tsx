import { Alert, Box, Button, Tooltip, Typography } from "@mui/material";
import axios from "axios";
import { type ReactNode, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";

import { createPerkAPIClient } from "../../api/perkClient";
import AccountIndicator from "../../components/auth/AccountIndicator";
import { useSupabaseSession } from "../../hooks/useSupabaseSession";
import type {
  AnalyzedSkill,
  AnalyzeResponse,
  Link,
  WBNode,
} from "../../types/types";
import AddSkillDialog, {
  type SkillRelationship,
} from "./AddSkillDialog";
import { createAnalyzeResponseTree } from "./createAnalyzeResponseTree";
import EditSigmaGraph from "./EditSigmaGraph";
import EditSkillDialog from "./EditSkillDialog";

/**
 * Checks whether a value has the shape of an analyzed skill.
 * Router state is untrusted at runtime, so validate its values before treating
 * them as analyzed skills.
 *
 * @param value - Candidate response value.
 * @returns Whether the value is a valid analyzed skill.
 */
function isAnalyzedSkill(value: unknown): value is AnalyzedSkill {
  return (
    typeof value === "object" &&
    value !== null &&
    "name" in value &&
    typeof value.name === "string" &&
    "uuid" in value &&
    (typeof value.uuid === "string" || value.uuid === null) &&
    (!("assessmentUrls" in value) ||
      value.assessmentUrls == null ||
      (Array.isArray(value.assessmentUrls) &&
        value.assessmentUrls.every((url: unknown) => typeof url === "string")))
  );
}

/**
 * Checks whether a value has the response shape returned by the analyze endpoint.
 *
 * @param value - Candidate route-state value.
 * @returns Whether the value is a valid analyze response.
 */
function isAnalyzeResponse(value: unknown): value is AnalyzeResponse {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  return (
    "url" in value &&
    typeof value.url === "string" &&
    "title" in value &&
    typeof value.title === "string" &&
    "content" in value &&
    typeof value.content === "string" &&
    "prerequisites" in value &&
    Array.isArray(value.prerequisites) &&
    value.prerequisites.every(isAnalyzedSkill) &&
    "objectives" in value &&
    Array.isArray(value.objectives) &&
    value.objectives.every(isAnalyzedSkill)
  );
}

/**
 * Reads a valid analyze response from router state.
 *
 * @param state - The current route state.
 * @returns The analyze response, or undefined when route state is missing or invalid.
 */
function getAnalyzeResponse(state: unknown): AnalyzeResponse | undefined {
  if (
    typeof state !== "object" ||
    state === null ||
    !("analyzeResponse" in state) ||
    !isAnalyzeResponse(state.analyzeResponse)
  ) {
    return undefined;
  }

  return state.analyzeResponse;
}

/**
 * Displays prerequisite and objective strings from a URL analysis.
 *
 * @returns The edit page, or a redirect to Search when analysis state is unavailable.
 */
function Edit(): ReactNode {
  const { state } = useLocation();
  const analyzeResponse = getAnalyzeResponse(state);

  if (!analyzeResponse) {
    return <Navigate to="/" replace />;
  }

  return <EditContent analyzeResponse={analyzeResponse} />;
}

/**
 * Owns the editable graph for one analysis.
 *
 * @param props - The analysis to edit.
 * @returns The edit page.
 */
function EditContent({
  analyzeResponse,
}: {
  analyzeResponse: AnalyzeResponse;
}) {
  const { session } = useSupabaseSession();
  const addedBy = session?.user.email;
  const accessToken = session?.access_token;
  const [tree, setTree] = useState(() =>
    createAnalyzeResponseTree(analyzeResponse),
  );
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [skillRelationshipToAdd, setSkillRelationshipToAdd] =
    useState<SkillRelationship | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [submissionOutcome, setSubmissionOutcome] =
    useState<"executed" | "sent_for_review" | null>(null);
  const selectedNode = tree.nodes.find((node) => node.uuid === selectedNodeId);
  const isNewSkill = selectedNode?.uuid.startsWith("candidate-skill:") ?? false;
  const isEditing = Boolean(selectedNode || skillRelationshipToAdd);
  const isEditLocked = isSubmitting || Boolean(submissionOutcome);

  /** Sends the reviewed graph to the administrator. */
  async function handleSubmit() {
    if (
      !addedBy ||
      !accessToken ||
      isSubmitting ||
      submissionOutcome ||
      isEditing
    )
      return;
    setIsSubmitting(true);
    setSubmitError("");
    try {
      const outcome = await createPerkAPIClient().submitIngestion(
        tree,
        addedBy,
        accessToken,
      );
      setSubmissionOutcome(outcome);
    } catch (error) {
      setSubmitError(
        (axios.isAxiosError<{ error?: string }>(error) &&
          error.response?.data?.error) ||
          (error instanceof Error
            ? error.message
            : "Unable to submit the graph. Please try again."),
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  /**
   * Updates the selected node without changing its ID or links.
   *
   * @param updatedNode - The edited skill.
   */
  function saveSkill(updatedNode: WBNode) {
    if (isEditLocked) return;
    setTree((currentTree) => ({
      ...currentTree,
      nodes: currentTree.nodes.map((node) =>
        node.uuid === updatedNode.uuid ? updatedNode : node,
      ),
    }));
    setSelectedNodeId(null);
  }

  /**
   * Adds a skill and connects it to the analyzed URL in the chosen direction.
   *
   * @param node - The skill node to add.
   */
  function addSkill(node: WBNode) {
    if (isEditLocked || !skillRelationshipToAdd) return;
    setTree((currentTree) => {
      const urlNode = currentTree.nodes.find(
        (candidate) => candidate.type === "url",
      );
      if (!urlNode) {
        throw new Error("An edit tree requires an analyzed URL node");
      }

      const link: Link = {
        source:
          skillRelationshipToAdd === "prerequisite" ? node.uuid : urlNode.uuid,
        target:
          skillRelationshipToAdd === "prerequisite" ? urlNode.uuid : node.uuid,
        uuid: crypto.randomUUID(),
      };
      return {
        ...currentTree,
        links: [...currentTree.links, link],
        nodes: [...currentTree.nodes, node],
      };
    });
    setSkillRelationshipToAdd(null);
  }

  /** Removes a skill and all relationships that reference it. */
  function deleteSelectedSkill() {
    if (isEditLocked || !selectedNode) return;
    const deletedNodeId = selectedNode.uuid;
    setTree((currentTree) => ({
      ...currentTree,
      links: currentTree.links.filter(
        (link) =>
          link.source !== deletedNodeId && link.target !== deletedNodeId,
      ),
      nodes: currentTree.nodes.filter((node) => node.uuid !== deletedNodeId),
    }));
    setSelectedNodeId(null);
  }

  return (
    <Box component="main" sx={{ p: 3 }}>
      <AccountIndicator />
      <Box
        aria-label="Instructions"
        component="section"
        sx={{
          border: "1px dashed grey",
          mb: 2,
          minHeight: 96,
          p: 3,
        }}
      >
        Instructions: Lorem ipsum dolor sit amet consectetur adipisicing elit.
        Eos debitis incidunt quam quidem. Atque minima adipisci voluptatum!
        Facere deleniti dicta veniam nemo, consectetur, laborum iste commodi eum
        fugiat quod autem.
      </Box>
      <Box
        component="section"
        sx={{
          display: "grid",
          gap: 2,
          gridTemplateColumns: {
            xs: "minmax(0, 1fr)",
            md: "minmax(0, 2fr) minmax(280px, 1fr)",
          },
          mb: 2,
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, mb: 1 }}>
            <Button
              disabled={isEditLocked}
              onClick={() => setSkillRelationshipToAdd("prerequisite")}
              variant="outlined"
            >
              Add prerequisite skill
            </Button>
            <Button
              disabled={isEditLocked}
              onClick={() => setSkillRelationshipToAdd("objective")}
              variant="outlined"
            >
              Add objective skill
            </Button>
          </Box>
          <EditSigmaGraph
            onSkillClick={(nodeId) => {
              if (!isSubmitting && !submissionOutcome)
                setSelectedNodeId(nodeId);
            }}
            tree={tree}
          />
        </Box>
        <Box
          aria-labelledby="analyzed-content-title"
          component="aside"
          sx={{
            border: 1,
            borderColor: "divider",
            borderRadius: 1,
            height: "60vh",
            minHeight: 320,
            overflowY: "auto",
            p: 2,
          }}
        >
          <Typography
            component="h2"
            id="analyzed-content-title"
            sx={{ borderBottom: 1, borderColor: "divider", mb: 1, pb: 1 }}
            variant="h6"
          >
            {analyzeResponse.title}
          </Typography>
          <Typography
            component="p"
            sx={{ m: 0, overflowWrap: "anywhere", whiteSpace: "pre-wrap" }}
            variant="body2"
          >
            {analyzeResponse.content}
          </Typography>
        </Box>
      </Box>
      {selectedNode && (
        <EditSkillDialog
          disabled={isEditLocked}
          isNewSkill={isNewSkill}
          node={selectedNode}
          onClose={() => setSelectedNodeId(null)}
          onDelete={deleteSelectedSkill}
          onSave={saveSkill}
        />
      )}
      {skillRelationshipToAdd && (
        <AddSkillDialog
          disabled={isEditLocked}
          existingSkillNames={tree.nodes
            .filter((node) => node.type === "skill")
            .map((node) => node.name)}
          onClose={() => setSkillRelationshipToAdd(null)}
          onSave={addSkill}
          relationship={skillRelationshipToAdd}
        />
      )}
      {submitError && <Alert severity="error">{submitError}</Alert>}
      {submissionOutcome && (
        <Alert severity="success">
          {submissionOutcome === "executed"
            ? "Submission executed successfully."
            : "Submission sent for administrator review."}
        </Alert>
      )}
      <Box
        component="footer"
        sx={{
          borderTop: 1,
          borderColor: "divider",
          display: "flex",
          gap: 1,
          justifyContent: "flex-end",
          pt: 2,
        }}
      >
        <Button variant="outlined">Cancel</Button>
        <Tooltip
          title={
            isEditing
              ? "Save or cancel skill editing before submitting."
              : addedBy && accessToken
                ? ""
              : session
                ? addedBy
                  ? "Your sign-in session is unavailable. Sign in again to submit."
                  : "The signed-in user has no email address."
                : "No user is currently signed in. Sign in to submit."
          }
        >
          <span>
            <Button
              disabled={
                !addedBy ||
                !accessToken ||
                isSubmitting ||
                !!submissionOutcome ||
                isEditing
              }
              onClick={handleSubmit}
              variant="contained"
            >
              {isSubmitting ? "Submitting..." : "Submit"}
            </Button>
          </span>
        </Tooltip>
      </Box>
    </Box>
  );
}

export default Edit;

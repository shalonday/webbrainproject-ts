import { useCallback, useMemo, useState } from "react";

import { BASE_URL } from "../../common-constants";
import type { Tree, WBNode } from "../../types/types";
import {
  getLocalProgress,
  saveLocalProgress,
} from "../../utils/progressStorage";
import {
  computeMoveForward,
  DEFAULT_START_NODE_ID,
  isMoveForwardEnabled,
  type MoveForwardResult,
} from "./search-utils";

interface UseLearningPathNavigatorParams {
  selectedResultId: string | null;
  universalTree: Tree | null;
}

interface UseLearningPathNavigatorResult {
  currentNode: WBNode | null;
  currentNodeId: string | null;
  doneLinkIds: string[];
  doneLinkTimestamps: Record<string, string>;
  doneNodeIds: string[];
  doneNodeTimestamps: Record<string, string>;
  handleConfirmSkill: () => void;
  handleGeneratePath: () => Promise<void>;
  handleMoveForward: () => void;
  isMoveForwardEnabled: () => boolean;
  isSkillModalOpen: boolean;
  isSkillConfirmed: boolean;
  markedForStudyNodeIds: string[];
  pathTree: Tree | null;
  refreshFromStorage: () => void;
  resetPath: () => void;
  setIsSkillConfirmed: (value: boolean) => void;
  setIsSkillModalOpen: (value: boolean) => void;
}

/**
 * Finds and returns the current node in the path tree by ID.
 *
 * @param pathTree - The tree structure representing the learning path.
 * @param currentNodeId - The ID of the current node.
 * @returns The current node object, or null if not found.
 */
function findCurrentNode(pathTree: Tree | null, currentNodeId: string | null) {
  if (!pathTree || !currentNodeId) return null;
  return pathTree.nodes.find((node) => node.uuid === currentNodeId) || null;
}

/**
 * Reads persisted progress from localStorage and returns initial state
 * for hydrating the hook on mount. Runs once per hook instance.
 */
function hydrateInitialState() {
  const progress = getLocalProgress();
  if (!progress) {
    return {
      doneLinkIds: [] as string[],
      doneLinkTimestamps: {} as Record<string, string>,
      doneNodeIds: [] as string[],
      doneNodeTimestamps: {} as Record<string, string>,
      markedForStudyNodeIds: [] as string[],
    };
  }
  return {
    doneLinkIds: Object.keys(progress.doneLinkTimestamps),
    doneLinkTimestamps: progress.doneLinkTimestamps,
    doneNodeIds: Object.keys(progress.doneNodeTimestamps),
    doneNodeTimestamps: progress.doneNodeTimestamps,
    markedForStudyNodeIds: progress.markedForStudyNodeIds ?? [],
  };
}

/**
 * Fetches a learning path for the selected target node.
 *
 * @param selectedResultId - The target node UUID.
 * @returns The generated path tree.
 */
async function fetchLearningPathTree(selectedResultId: string): Promise<Tree> {
  const response = await fetch(
    `${BASE_URL}/paths/${DEFAULT_START_NODE_ID}/${selectedResultId}`,
  );

  if (!response.ok) {
    throw new Error(`Failed to fetch path: ${response.statusText}`);
  }

  const data = await response.json();
  return { nodes: data.nodes, links: data.links };
}

/** Updated in-memory completion state for a node. */
interface DoneNodeProgress {
  ids: string[];
  timestamps: Record<string, string>;
}

/** Updated in-memory and persisted completion state for links. */
interface DoneLinkProgress {
  ids: string[];
  timestamps: Record<string, string>;
}

/**
 * Adds the current node to the completed node IDs and timestamps.
 */
function createDoneNodeProgress(
  currentNodeId: string,
  doneNodeIds: string[],
  doneNodeTimestamps: Record<string, string>,
  timestamp: string,
): DoneNodeProgress {
  return {
    ids: doneNodeIds.includes(currentNodeId)
      ? doneNodeIds
      : [...doneNodeIds, currentNodeId],
    timestamps: doneNodeTimestamps[currentNodeId]
      ? doneNodeTimestamps
      : { ...doneNodeTimestamps, [currentNodeId]: timestamp },
  };
}

/**
 * Adds newly completed links to their timestamp map when a next node exists.
 */
function createDoneLinkProgress(
  result: MoveForwardResult,
  doneLinkTimestamps: Record<string, string>,
  timestamp: string,
): DoneLinkProgress {
  if (!result.nextNode) {
    return { ids: [], timestamps: doneLinkTimestamps };
  }

  const timestamps = { ...doneLinkTimestamps };
  for (const linkId of result.newDoneLinkIds) {
    timestamps[linkId] = timestamp;
  }

  return { ids: result.newDoneLinkIds, timestamps };
}

/**
 * Adds a completed node's reachable targets to the traversal and pending queues.
 *
 * @param currentNode - The completed node whose outgoing links are processed.
 * @param pathTree - The generated learning path.
 * @param doneNodeIds - IDs of nodes already completed.
 * @param visitedNodeIds - IDs already processed during traversal.
 * @param traversalQueue - FIFO worklist of completed nodes; branching may require
 *   inspecting multiple nodes before finding the unfinished frontier.
 * @param pendingNodeIds - Queue of unfinished nodes available to land on.
 */
function enqueueInitialPathTargets(
  currentNode: WBNode,
  pathTree: Tree,
  doneNodeIds: string[],
  visitedNodeIds: Set<string>,
  traversalQueue: string[],
  pendingNodeIds: string[],
): void {
  const outgoingLinks = pathTree.links.filter(
    (link) => link.source === currentNode.uuid,
  );

  for (const link of outgoingLinks) {
    const targetNode = pathTree.nodes.find((node) => node.uuid === link.target);
    if (!targetNode) {
      throw new Error(
        `Path link "${link.uuid}" from "${link.source}" targets missing node "${link.target}".`,
      );
    }
    if (visitedNodeIds.has(targetNode.uuid)) continue;

    if (doneNodeIds.includes(targetNode.uuid)) {
      // Target is done: continue BFS through it.
      traversalQueue.push(targetNode.uuid);
    } else if (!pendingNodeIds.includes(targetNode.uuid)) {
      if (currentNode.type === "url" && targetNode.type === "skill") {
        // URL priority: prepend taught skills for immediate practice.
        pendingNodeIds.unshift(targetNode.uuid);
      } else {
        // Default: append unfinished targets to the back of the queue.
        pendingNodeIds.push(targetNode.uuid);
      }
    }
  }
}

/**
 * Selects the first unfinished node from the pending queue.
 *
 * @param pendingNodeIds - IDs of unfinished nodes available to land on.
 * @param pathTree - The generated learning path.
 * @param doneNodeIds - IDs of nodes already completed.
 * @returns The landing node and remaining queue, or null if none is unfinished.
 */
function findQueuedLandingState(
  pendingNodeIds: string[],
  pathTree: Tree,
  doneNodeIds: string[],
): { currentNode: WBNode; queue: string[] } | null {
  for (const queuedId of pendingNodeIds) {
    const queuedNode = pathTree.nodes.find((node) => node.uuid === queuedId);
    if (queuedNode && !doneNodeIds.includes(queuedNode.uuid)) {
      return {
        currentNode: queuedNode,
        queue: pendingNodeIds.filter((id) => id !== queuedId),
      };
    }
  }

  return null;
}

/**
 * Traverses from a completed start node to find the next landing node.
 *
 * @param pathTree - The generated learning path.
 * @param startNode - The completed start node for this path.
 * @param doneNodeIds - IDs of nodes already completed.
 * @returns The landing node and remaining queue.
 */
function findLandingStateAfterCompletedStart(
  pathTree: Tree,
  startNode: WBNode,
  doneNodeIds: string[],
): { currentNode: WBNode | null; queue: string[] } {
  // BFS from the start through done nodes, queuing taught skills from done URLs.
  // Track traversal separately from completion to avoid reprocessing cycles or converging paths.
  const visitedNodeIds = new Set<string>();
  // Hold unfinished candidates in visit order; URL-taught skills go to the front.
  const pendingNodeIds: string[] = [];
  // Called only when the start node is done; add completed targets of processed
  // nodes to this queue as traversal proceeds.
  const traversalQueue: string[] = [startNode.uuid];

  while (traversalQueue.length > 0) {
    const currentId = traversalQueue.shift()!;
    if (visitedNodeIds.has(currentId)) continue; // paths can converge e.g. when 2 urls teach the same skill, or 2 skills are prerequisite to the same url
    visitedNodeIds.add(currentId);

    const currentNode = pathTree.nodes.find((node) => node.uuid === currentId);
    if (!currentNode) {
      throw new Error(
        `Node "${currentId}" is missing from the generated path.`,
      );
    }

    // If this node is not done, it is the current frontier.
    if (!doneNodeIds.includes(currentNode.uuid)) {
      return { currentNode, queue: pendingNodeIds };
    }

    enqueueInitialPathTargets(
      currentNode,
      pathTree,
      doneNodeIds,
      visitedNodeIds,
      traversalQueue,
      pendingNodeIds,
    );
  }

  // All traversed nodes were done; try any unfinished nodes still queued.
  const queuedLandingState = findQueuedLandingState(
    pendingNodeIds,
    pathTree,
    doneNodeIds,
  );
  return queuedLandingState ?? { currentNode: null, queue: pendingNodeIds };
}

/**
 * Simulates path traversal through already-done nodes to determine the
 * appropriate landing node and queue state on path generation.
 *
 * When a URL node is done, immediately pull its taught skills (targets) into the queue
 * for practice, mirroring the Move Forward "URL priority" behavior of prepending skills.
 *
 * @param pathTree - The generated learning path.
 * @param doneNodeIds - Already-completed node IDs.
 * @returns Object with frontier landing node and queue state to initialize.
 */
function getInitialLandingState(
  pathTree: Tree,
  _universalTree: Tree | null,
  doneNodeIds: string[],
): { currentNode: WBNode | null; queue: string[] } {
  const startNode = pathTree.nodes.find(
    (n) => n.uuid === DEFAULT_START_NODE_ID,
  );
  if (!startNode) {
    throw new Error("Generated path is missing the configured start node.");
  }

  // Start at the root with an empty queue. Move Forward adds outgoing nodes
  // to the queue as it advances through the path.
  if (!doneNodeIds.includes(startNode.uuid)) {
    return { currentNode: startNode, queue: [] };
  }

  return findLandingStateAfterCompletedStart(pathTree, startNode, doneNodeIds);
}

/**
 * Hook for managing learning path generation and navigation state.
 * Handles path fetching, node traversal, prerequisite checking, and backtracking.
 *
 * @param params - Hook parameters.
 * @param params.universalTree - The complete graph of all nodes and links.
 * @param params.selectedResultId - The ID of the selected target node.
 * @returns Learning path state and navigation handlers.
 */
export function useLearningPathNavigator({
  universalTree,
  selectedResultId,
}: UseLearningPathNavigatorParams): UseLearningPathNavigatorResult {
  // Hydrate initial done state from localStorage (runs once on mount)
  const [hydrated] = useState(hydrateInitialState);

  const [pathTree, setPathTree] = useState<Tree | null>(null);
  const [currentNodeId, setCurrentNodeId] = useState<string | null>(null);
  const [doneNodeIds, setDoneNodeIds] = useState<string[]>(
    hydrated.doneNodeIds,
  );
  const [doneLinkIds, setDoneLinkIds] = useState<string[]>(
    hydrated.doneLinkIds,
  );
  const [doneNodeTimestamps, setDoneNodeTimestamps] = useState<
    Record<string, string>
  >(hydrated.doneNodeTimestamps);
  const [doneLinkTimestamps, setDoneLinkTimestamps] = useState<
    Record<string, string>
  >(hydrated.doneLinkTimestamps);
  const [markedForStudyNodeIds, setMarkedForStudyNodeIds] = useState<string[]>(
    hydrated.markedForStudyNodeIds,
  );
  const [nodeQueue, setNodeQueue] = useState<string[]>([]);
  const [isSkillModalOpen, setIsSkillModalOpen] = useState(false);
  const [isSkillConfirmed, setIsSkillConfirmed] = useState(false);

  const currentNode = useMemo(
    () => findCurrentNode(pathTree, currentNodeId),
    [currentNodeId, pathTree],
  );

  /**
   * Clears only the active path-navigation session state.
   *
   * We keep persisted progress state (`done*` and study markers) intact so
   * users can regenerate/search paths without losing completion history that
   * was hydrated from localStorage.
   */
  const resetPath = useCallback(() => {
    setPathTree(null);
    setCurrentNodeId(null);
    setNodeQueue([]);
  }, []);

  const handleLandOnNode = useCallback((node: WBNode) => {
    if (node.type === "skill" && node.uuid !== DEFAULT_START_NODE_ID) {
      // Open the skill-test tab and show modal for confirmation
      window.open(`/skill-test/${node.uuid}`, "_blank");
      setIsSkillModalOpen(true);
      setIsSkillConfirmed(false);
      return;
    }
    if (node.type === "url") {
      window.open(node.name, "_blank");
      return;
    }
  }, []);

  /**
   * Sets the generated path and selects its initial navigation position.
   *
   * @param nextPathTree - The fetched learning path.
   */
  const initializePathNavigation = useCallback(
    (nextPathTree: Tree) => {
      setPathTree(nextPathTree);

      // Simulate traversal through done nodes to find the landing node and queue.
      const { currentNode: landingNode, queue: initialQueue } =
        getInitialLandingState(nextPathTree, universalTree, doneNodeIds);

      setCurrentNodeId(landingNode?.uuid ?? null);
      setNodeQueue(initialQueue);

      if (landingNode) {
        handleLandOnNode(landingNode);
      }
    },
    [doneNodeIds, handleLandOnNode, universalTree],
  );

  const handleGeneratePath = useCallback(async () => {
    if (!selectedResultId) return;

    resetPath();

    try {
      const nextPathTree = await fetchLearningPathTree(selectedResultId);
      initializePathNavigation(nextPathTree);
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error("Error generating path:", error);
      resetPath();
    }
  }, [initializePathNavigation, resetPath, selectedResultId]);

  const handleMoveForward = useCallback(() => {
    if (!pathTree || !currentNodeId) {
      return;
    }

    const now = new Date().toISOString();

    const doneNodeProgress = createDoneNodeProgress(
      currentNodeId,
      doneNodeIds,
      doneNodeTimestamps,
      now,
    );
    setDoneNodeIds(doneNodeProgress.ids);
    setDoneNodeTimestamps(doneNodeProgress.timestamps);

    const result = computeMoveForward(
      pathTree,
      universalTree,
      currentNodeId,
      doneNodeIds,
      nodeQueue,
    );

    setNodeQueue(result.updatedQueue);

    const doneLinkProgress = createDoneLinkProgress(
      result,
      doneLinkTimestamps,
      now,
    );
    if (result.nextNode) {
      setDoneLinkIds((prev) => [...prev, ...doneLinkProgress.ids]);
      setDoneLinkTimestamps(doneLinkProgress.timestamps);
      setCurrentNodeId(result.nextNode.uuid);
      handleLandOnNode(result.nextNode);
    }

    // Persist updated progress to localStorage
    saveLocalProgress({
      schemaVersion: "1",
      lastUpdated: now,
      doneNodeTimestamps: doneNodeProgress.timestamps,
      doneLinkTimestamps: doneLinkProgress.timestamps,
      markedForStudyNodeIds,
    });
  }, [
    currentNodeId,
    doneLinkTimestamps,
    doneNodeIds,
    doneNodeTimestamps,
    handleLandOnNode,
    markedForStudyNodeIds,
    nodeQueue,
    pathTree,
    universalTree,
  ]);

  const handleConfirmSkill = useCallback(() => {
    if (!currentNode || currentNode.type !== "skill") {
      return;
    }

    const now = new Date().toISOString();
    const doneNodeProgress = createDoneNodeProgress(
      currentNode.uuid,
      doneNodeIds,
      doneNodeTimestamps,
      now,
    );

    setDoneNodeIds(doneNodeProgress.ids);
    setDoneNodeTimestamps(doneNodeProgress.timestamps);
    saveLocalProgress({
      schemaVersion: "1",
      lastUpdated: now,
      doneNodeTimestamps: doneNodeProgress.timestamps,
      doneLinkTimestamps,
      markedForStudyNodeIds,
    });
    setIsSkillConfirmed(true);
  }, [
    currentNode,
    doneLinkTimestamps,
    doneNodeIds,
    doneNodeTimestamps,
    markedForStudyNodeIds,
  ]);

  /**
   * Re-reads persisted progress from localStorage and updates all in-memory
   * state. Call after mutations that bypass the hook (e.g., import).
   */
  const refreshFromStorage = useCallback(() => {
    const progress = getLocalProgress();
    if (progress) {
      setDoneNodeIds(Object.keys(progress.doneNodeTimestamps));
      setDoneLinkIds(Object.keys(progress.doneLinkTimestamps));
      setDoneNodeTimestamps(progress.doneNodeTimestamps);
      setDoneLinkTimestamps(progress.doneLinkTimestamps);
      setMarkedForStudyNodeIds(progress.markedForStudyNodeIds ?? []);
    } else {
      setDoneNodeIds([]);
      setDoneLinkIds([]);
      setDoneNodeTimestamps({});
      setDoneLinkTimestamps({});
      setMarkedForStudyNodeIds([]);
    }
  }, []);

  const isMoveForwardEnabledCb = useCallback(
    () => nodeQueue.length > 0 || isMoveForwardEnabled(pathTree, currentNodeId),
    [currentNodeId, nodeQueue, pathTree],
  );

  return {
    currentNode,
    currentNodeId,
    doneLinkIds,
    doneLinkTimestamps,
    doneNodeIds,
    doneNodeTimestamps,
    handleConfirmSkill,
    handleGeneratePath,
    handleMoveForward,
    isMoveForwardEnabled: isMoveForwardEnabledCb,
    isSkillConfirmed,
    isSkillModalOpen,
    markedForStudyNodeIds,
    pathTree,
    refreshFromStorage,
    resetPath,
    setIsSkillConfirmed,
    setIsSkillModalOpen,
  };
}

import * as d3 from "d3";

import type { Link } from "../../../types/types";

interface ForceLayoutNode extends d3.SimulationNodeDatum {
  name?: string;
  uuid: string;
  type?: string;
  embedding?: number[];
}

const SIMULATION_TICKS = 300;
const LINK_DISTANCE = 20;

/**
 * Creates a deterministic pseudo-random number generator from a numeric seed.
 *
 * @param seed - Seed value used to initialize the generator state.
 * @returns A repeatable random number generator that yields values in the range [0, 1).
 */
function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;

  return () => {
    state += 0x6d2b79f5;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);

    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Computes a stable hash for node and link IDs used by the layout.
 *
 * @param nodes - Nodes to include in the layout seed.
 * @param links - Links to include in the layout seed.
 * @returns A 32-bit unsigned hash suitable for seeding deterministic layout output.
 */
function hashLayoutSeed(nodes: ForceLayoutNode[], links: Link[]): number {
  let hash = 2166136261;
  const values = [
    ...nodes.map((node) => node.uuid),
    ...links.flatMap((link) => [link.uuid, link.source, link.target]),
  ];

  for (const value of values) {
    for (let index = 0; index < value.length; index += 1) {
      hash ^= value.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
  }

  return hash >>> 0;
}

/**
 * Builds stable 2D positions for the Sigma graph using D3's force algorithm.
 *
 * The simulation uses the same link, charge, and centering forces as the D3
 * chart, with a shorter link distance. It runs a fixed number of ticks so Sigma
 * receives static coordinates in the simulation's native units.
 *
 * @param nodes - The nodes to position.
 * @param links - Relationships that pull connected nodes together.
 * @returns A map from node UUIDs to Sigma-compatible 2D coordinates.
 */
export function buildDeterministicForceLayoutPositions(
  nodes: ForceLayoutNode[],
  links: Link[],
): Record<string, { x: number; y: number }> {
  if (nodes.length === 0) {
    return {};
  }

  const nodeIds = new Set(nodes.map((node) => node.uuid));
  const validLinks = links.filter(
    (link) => nodeIds.has(link.source) && nodeIds.has(link.target),
  );
  const simulatedNodes: ForceLayoutNode[] = nodes.map((node) => ({ ...node }));
  const simulatedLinks: d3.SimulationLinkDatum<ForceLayoutNode>[] =
    validLinks.map(({ source, target }) => ({ source, target }));

  const simulation = d3
    .forceSimulation<ForceLayoutNode>(simulatedNodes)
    .randomSource(createSeededRandom(hashLayoutSeed(nodes, validLinks)))
    .force(
      "link",
      d3
        .forceLink<ForceLayoutNode, d3.SimulationLinkDatum<ForceLayoutNode>>( // Adds a spring-like force for each relationship
          simulatedLinks,
        )
        .id((node) => node.uuid) //tells D3 how to match a link endpoint UUID to a node.
        .distance(LINK_DISTANCE), //sets the link’s target length; it’s not a guaranteed maximum or exact final distance.
    )
    .force("charge", d3.forceManyBody().strength(-30)) // Adds repulsion between nodes. The negative strength helps keep them from collapsing onto one point
    .force("x", d3.forceX(0))
    .force("y", d3.forceY(0)) // Pulls nodes toward the origin (0, 0), keeping the overall layout centered.
    .stop(); // alongside simulation.tick, stops D3’s normal timer-driven animation and advances the simulation a fixed number of steps synchronously. That way, the function can return completed positions immediately.

  simulation.tick(SIMULATION_TICKS);

  const positions: Record<string, { x: number; y: number }> = {};

  for (const node of simulatedNodes) {
    positions[node.uuid] = {
      x: Number((node.x ?? 0).toFixed(3)),
      y: Number((node.y ?? 0).toFixed(3)),
    };
  }

  return positions;
}

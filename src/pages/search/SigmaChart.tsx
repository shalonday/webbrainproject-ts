import { getCameraStateToFitViewportToNodes } from "@sigma/utils";
import type { Attributes } from "graphology-types";
import { useEffect, useMemo, useRef } from "react";
import Sigma from "sigma";

import { MINOR_RADIUS, RADIUS } from "../../common-constants";
import type { WBNode } from "../../types/types";
import type { GraphRendererProps } from "./graph-renderer-types";
import { createSearchSigmaGraph } from "./sigma/createSigmaGraph";

type SigmaChartProps = GraphRendererProps;

const PULSE_DURATION_MS = 1500;
const PULSE_EXPANSION_PX = 18;
const PULSE_GAP_PX = 4;
const PULSE_STROKE_COLOR = "#1976d2";

const SIGMA_SETTINGS = {
  defaultEdgeType: "arrow",
  defaultNodeType: "circle",
  autoRescale: false,
  enableCameraPanning: true,
  enableCameraRotation: false,
  enableCameraZooming: true,
  hideEdgesOnMove: false,
  hideLabelsOnMove: false,
  labelDensity: 0.15,
  labelFont: "Arial",
  labelRenderedSizeThreshold: 0,
  labelSize: 14,
  renderEdgeLabels: false,
  renderLabels: false,
  zIndex: true,
} as const;

/**
 *
 */
function getNodeDisplayRadius(nodeType: WBNode["type"]): number {
  return nodeType === "skill" ? RADIUS : MINOR_RADIUS;
}

/**
 *
 */
function formatNodeTypeLabel(type: WBNode["type"]): string {
  return type === "url" ? "URL" : "Skill";
}

/**
 *
 */
function SigmaChart({
  tree,
  onNodeClick = () => {},
  pathTree = null,
  selectedNodeIds = [],
  currentNode = null,
  doneNodeIds = [],
  doneLinkIds = [],
  doneNodeTimestamps = {},
  initialFocusNodeId = null,
  markedForStudyNodeIds = [],
}: SigmaChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pulseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sigmaGraph = useMemo(
    () =>
      createSearchSigmaGraph({
        currentNode,
        doneLinkIds,
        doneNodeIds,
        doneNodeTimestamps,
        markedForStudyNodeIds,
        pathTree,
        selectedNodeIds,
        tree,
      }),
    [
      currentNode,
      doneLinkIds,
      doneNodeIds,
      doneNodeTimestamps,
      markedForStudyNodeIds,
      pathTree,
      selectedNodeIds,
      tree,
    ],
  );
  const currentNodeId = currentNode?.uuid ?? null;
  const isPathActive = Boolean(
    pathTree?.nodes?.length && currentNodeId && sigmaGraph.hasNode(currentNodeId),
  );

  useEffect(() => {
    const container = containerRef.current;
    const pulseCanvas = pulseCanvasRef.current;

    if (!container) {
      return;
    }

    const renderer = new Sigma(sigmaGraph, container, SIGMA_SETTINGS);

    renderer.on("clickNode", ({ node }: { node: string }) => {
      onNodeClick(node);
    });

    let animationFrameId: number | null = null;
    let drawStaticPulse: (() => void) | null = null;

    if (isPathActive && currentNodeId) {
      if (!pulseCanvas) {
        renderer.kill();
        throw new Error("Current-node pulse canvas is unavailable.");
      }

      const context = pulseCanvas.getContext("2d");

      if (!context) {
        renderer.kill();
        throw new Error("Unable to create the current-node pulse canvas context.");
      }

      /**
       * Draws the current node's expanding ring without changing the node itself.
       *
       * @param progress - Pulse progress between zero and one.
       */
      const drawPulse = (progress: number): void => {
        const bounds = pulseCanvas.getBoundingClientRect();
        const pixelRatio = window.devicePixelRatio || 1;
        const width = Math.round(bounds.width * pixelRatio);
        const height = Math.round(bounds.height * pixelRatio);

        if (pulseCanvas.width !== width || pulseCanvas.height !== height) {
          pulseCanvas.width = width;
          pulseCanvas.height = height;
          context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
        }

        context.clearRect(0, 0, bounds.width, bounds.height);

        const node = renderer.getNodeDisplayData(currentNodeId);

        if (!node) {
          return;
        }

        // Display data is already normalized, so use the framed conversion.
        const position = renderer.framedGraphToViewport({
          x: node.x,
          y: node.y,
        });
        const nodeRadius = renderer.scaleSize(node.size);

        context.beginPath();
        context.arc(
          position.x,
          position.y,
          nodeRadius + PULSE_GAP_PX + progress * PULSE_EXPANSION_PX,
          0,
          Math.PI * 2,
        );
        context.strokeStyle = PULSE_STROKE_COLOR;
        context.lineWidth = 2;
        context.globalAlpha = 1 - progress;
        context.stroke();
        context.globalAlpha = 1;
      };

      const prefersReducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;

      if (prefersReducedMotion) {
        /**
         * Redraws a steady ring after Sigma updates its camera or viewport.
         */
        drawStaticPulse = function drawStaticCurrentNodePulse(): void {
          drawPulse(0);
        };
        drawStaticPulse();
        renderer.on("afterRender", drawStaticPulse);
      } else {
        const startedAt = performance.now();
        /**
         * Advances the ring animation using the browser's animation clock.
         *
         * @param timestamp - Current animation frame timestamp.
         */
        const animatePulse = (timestamp: number): void => {
          const progress =
            ((timestamp - startedAt) % PULSE_DURATION_MS) / PULSE_DURATION_MS;
          drawPulse(progress);
          animationFrameId = window.requestAnimationFrame(animatePulse);
        };

        animationFrameId = window.requestAnimationFrame(animatePulse);
      }
    }

    if (initialFocusNodeId && sigmaGraph.hasNode(initialFocusNodeId)) {
      const newCameraState = getCameraStateToFitViewportToNodes(
        renderer as unknown as Sigma<Attributes, Attributes, Attributes>,
        [initialFocusNodeId],
      );
      renderer.getCamera().animate(newCameraState);
    }

    return () => {
      if (animationFrameId !== null) {
        window.cancelAnimationFrame(animationFrameId);
      }
      if (drawStaticPulse) {
        renderer.off("afterRender", drawStaticPulse);
      }
      const context = pulseCanvas?.getContext("2d");
      if (pulseCanvas && context) {
        context.clearRect(0, 0, pulseCanvas.width, pulseCanvas.height);
      }
      renderer.kill();
    };
  }, [
    currentNodeId,
    initialFocusNodeId,
    isPathActive,
    onNodeClick,
    sigmaGraph,
  ]);

  return (
    <div
      style={{
        backgroundColor:
          pathTree && pathTree.nodes?.length ? "#f5f5f5" : "transparent",
        height: "85vh",
        position: "relative",
        width: "100vw",
      }}
    >
      <div ref={containerRef} style={{ height: "100%", width: "100%" }} />
      <canvas
        aria-hidden="true"
        ref={pulseCanvasRef}
        style={{
          height: "100%",
          left: 0,
          pointerEvents: "none",
          position: "absolute",
          top: 0,
          width: "100%",
          zIndex: 1,
        }}
      />

      <div
        aria-hidden="true"
        data-testid="sigma-observability"
        style={{ display: "none" }}
      >
        <div data-testid="sigma-nodes">
          {sigmaGraph.nodes().map((nodeId) => {
            const node = sigmaGraph.getNodeAttributes(nodeId);
            const doneTimestamp = doneNodeTimestamps[nodeId];

            return (
              <span
                key={nodeId}
                data-current={node.isCurrent ? "true" : "false"}
                data-done={node.isDone ? "true" : "false"}
                data-fill={node.color}
                data-label={
                  doneTimestamp
                    ? `${formatNodeTypeLabel(node.wbType)}: ${node.label}\nCompleted on ${doneTimestamp}`
                    : `${formatNodeTypeLabel(node.wbType)}: ${node.label}`
                }
                data-node-id={nodeId}
                data-node-type={node.wbType}
                data-opacity={node.opacity}
                data-radius={getNodeDisplayRadius(node.wbType)}
                data-study={node.isMarkedForStudy ? "true" : "false"}
              />
            );
          })}
        </div>
        <div data-testid="sigma-edges">
          {sigmaGraph.edges().map((edgeId) => {
            const edge = sigmaGraph.getEdgeAttributes(edgeId);

            return (
              <span
                key={edgeId}
                data-done={edge.isDone ? "true" : "false"}
                data-edge-id={edgeId}
                data-fill={edge.color}
                data-in-path={edge.isInPath ? "true" : "false"}
                data-opacity={edge.opacity}
                data-size={edge.size}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default SigmaChart;

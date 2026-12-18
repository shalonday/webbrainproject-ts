import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Tree } from "../../types/types";
import SigmaChart from "./SigmaChart";

const sigmaInstances = (globalThis as { __sigmaMockInstances?: Array<{ handlers: Record<string, (...args: unknown[]) => void> }> }).__sigmaMockInstances ?? [];

const TREE: Tree = {
  links: [{ source: "skill-1", target: "url-1", uuid: "edge-1" }],
  nodes: [
    {
      embedding: [0.2, 0.6, 0.2],
      name: "Skill 1",
      type: "skill",
      uuid: "skill-1",
    },
    {
      embedding: [0.6, 0.2, 0.2],
      name: "https://example.com",
      type: "url",
      uuid: "url-1",
    },
  ],
};

/**
 * Creates the minimal canvas context methods used by SigmaChart tests.
 *
 * @returns A mock 2D canvas context.
 */
function createMockCanvasContext(): CanvasRenderingContext2D {
  return {
    arc: vi.fn(),
    beginPath: vi.fn(),
    clearRect: vi.fn(),
    setTransform: vi.fn(),
    stroke: vi.fn(),
  } as unknown as CanvasRenderingContext2D;
}

afterEach(() => {
  sigmaInstances.length = 0;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("SigmaChart", () => {
  it("draws and cleans up an outward pulse around the current path node", () => {
    let scheduledFrame: FrameRequestCallback | undefined;
    const requestAnimationFrameMock = vi.fn(
      (callback: FrameRequestCallback) => {
        scheduledFrame = callback;
        return 1;
      },
    );
    const cancelAnimationFrameMock = vi.fn();
    vi.stubGlobal("requestAnimationFrame", requestAnimationFrameMock);
    vi.stubGlobal("cancelAnimationFrame", cancelAnimationFrameMock);

    const canvasContext = createMockCanvasContext();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      canvasContext,
    );
    vi.spyOn(
      HTMLCanvasElement.prototype,
      "getBoundingClientRect",
    ).mockReturnValue({
      bottom: 600,
      height: 600,
      left: 0,
      right: 800,
      top: 0,
      width: 800,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    vi.spyOn(performance, "now").mockReturnValue(1000);

    const { unmount } = render(
      <SigmaChart
        currentNode={TREE.nodes[0]}
        pathTree={TREE}
        tree={TREE}
      />,
    );

    expect(requestAnimationFrameMock).toHaveBeenCalledOnce();
    scheduledFrame?.(1750);
    expect(canvasContext.arc).toHaveBeenCalledWith(
      expect.any(Number),
      expect.any(Number),
      23,
      0,
      Math.PI * 2,
    );
    expect(canvasContext.stroke).toHaveBeenCalledOnce();

    unmount();
    expect(cancelAnimationFrameMock).toHaveBeenCalledWith(1);
  });

  it("exposes renderer-neutral node and edge markers", () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      createMockCanvasContext(),
    );

    render(
      <SigmaChart
        currentNode={TREE.nodes[0]}
        doneLinkIds={["edge-1"]}
        doneNodeIds={["skill-1"]}
        doneNodeTimestamps={{ "skill-1": "2026-07-12T12:00:00Z" }}
        markedForStudyNodeIds={["url-1"]}
        pathTree={TREE}
        selectedNodeIds={["skill-1"]}
        tree={TREE}
      />,
    );

    const observability = screen.getByTestId("sigma-observability");
    expect(observability).toBeInTheDocument();

    const nodeMarkers = screen.getByTestId("sigma-nodes");
    const edgeMarkers = screen.getByTestId("sigma-edges");

    expect(nodeMarkers.querySelectorAll("[data-node-id]")).toHaveLength(2);
    expect(edgeMarkers.querySelectorAll("[data-edge-id]")).toHaveLength(1);

    const skillMarker = nodeMarkers.querySelector('[data-node-id="skill-1"]');
    expect(skillMarker?.getAttribute("data-done")).toBe("true");
    expect(skillMarker?.getAttribute("data-label")).toBe(
      "Skill: Skill 1\nCompleted on 2026-07-12T12:00:00Z",
    );

    const edgeMarker = edgeMarkers.querySelector('[data-edge-id="edge-1"]');
    expect(edgeMarker?.getAttribute("data-done")).toBe("true");
    expect(edgeMarker?.getAttribute("data-in-path")).toBe("true");
  });

  it("maps Sigma click events to the node click callback", () => {
    const onNodeClick = vi.fn();

    render(<SigmaChart onNodeClick={onNodeClick} tree={TREE} />);

    expect(sigmaInstances).toHaveLength(1);
    sigmaInstances[0].handlers.clickNode({ node: "skill-1" });

    expect(onNodeClick).toHaveBeenCalledWith("skill-1");
  });
});

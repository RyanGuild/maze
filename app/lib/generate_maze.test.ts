import { MazeGraph, type SerializedMazeGraph, type MazeConfig, type Player } from "./generate_maze.js";

/**
 * Test cases for MazeGraph serializer and deserializer
 */

// Helper to create a test config
function createTestConfig(overrides: Partial<MazeConfig> = {}): MazeConfig {
  return {
    gridWidth: 10,
    gridHeight: 10,
    tileSize: 10,
    players: [
      { name: "Player 1", color: "🔴" },
      { name: "Player 2", color: "🟢" },
    ],
    ...overrides,
  };
}

// Helper to compare two graphs for equality
function graphsEqual(graph1: MazeGraph, graph2: MazeGraph): boolean {
  // Compare configs
  if (
    graph1.getMaze().nodes().length !== graph2.getMaze().nodes().length ||
    graph1.getPlayers().length !== graph2.getPlayers().length
  ) {
    return false;
  }

  // Compare players
  const players1 = graph1.getPlayers();
  const players2 = graph2.getPlayers();
  for (let i = 0; i < players1.length; i++) {
    const p1 = players1[i]!;
    const p2 = players2[i]!;
    if (
      p1.id !== p2.id ||
      p1.name !== p2.name ||
      p1.x !== p2.x ||
      p1.y !== p2.y ||
      p1.color !== p2.color
    ) {
      return false;
    }
  }

  // Compare nodes
  const nodes1 = graph1.getMaze().nodes();
  const nodes2 = graph2.getMaze().nodes();
  const nodeSet1 = new Set(nodes1);
  const nodeSet2 = new Set(nodes2);
  if (nodeSet1.size !== nodeSet2.size) return false;

  for (const nodeId of nodes1) {
    if (!nodeSet2.has(nodeId)) return false;

    const node1 = graph1.getMaze().getNodeAttributes(nodeId);
    const node2 = graph2.getMaze().getNodeAttributes(nodeId);
    if (!node1 || !node2) return false;

    if (node1.x !== node2.x || node1.y !== node2.y) return false;

    // Compare tile templates
    const hasTemplate1 = !!(node1 as any).tileTemplate;
    const hasTemplate2 = !!(node2 as any).tileTemplate;
    if (hasTemplate1 !== hasTemplate2) return false;

    if (hasTemplate1) {
      const template1 = (node1 as any).tileTemplate;
      const template2 = (node2 as any).tileTemplate;
      if (template1.id !== template2.id) return false;
    }
  }

  // Compare edges
  const edges1 = graph1.getMaze().edges();
  const edges2 = graph2.getMaze().edges();
  const edgeSet1 = new Set(
    edges1.map((e) => {
      const source = graph1.getMaze().source(e);
      const target = graph1.getMaze().target(e);
      return `${source}->${target}`;
    })
  );
  const edgeSet2 = new Set(
    edges2.map((e) => {
      const source = graph2.getMaze().source(e);
      const target = graph2.getMaze().target(e);
      return `${source}->${target}`;
    })
  );

  if (edgeSet1.size !== edgeSet2.size) return false;
  for (const edge of edgeSet1) {
    if (!edgeSet2.has(edge)) return false;
  }

  return true;
}

// Test runner
function runTest(name: string, testFn: () => void | boolean | Promise<void | boolean>): void {
  try {
    const result = testFn();
    if (result instanceof Promise) {
      result
        .then((r) => {
          if (r === false) {
            console.log(`❌ ${name}: Test returned false`);
          } else {
            console.log(`✅ ${name}: PASSED`);
          }
        })
        .catch((err) => {
          console.log(`❌ ${name}: FAILED - ${err.message}`);
          console.error(err);
        });
    } else {
      if (result === false) {
        console.log(`❌ ${name}: Test returned false`);
      } else {
        console.log(`✅ ${name}: PASSED`);
      }
    }
  } catch (err: any) {
    console.log(`❌ ${name}: FAILED - ${err.message}`);
    console.error(err);
  }
}

// =============================================================================
// TEST CASES
// =============================================================================

console.log("\n🧪 Running MazeGraph Serializer/Deserializer Tests\n");

// Test 1: Basic serialization and deserialization
runTest("Test 1: Basic serialization/deserialization", () => {
  const config = createTestConfig();
  const graph1 = new MazeGraph(config);
  const serialized = graph1.serialize();
  const graph2 = MazeGraph.deserialize(serialized);

  if (!graphsEqual(graph1, graph2)) {
    throw new Error("Graphs are not equal after serialization/deserialization");
  }
  return true;
});

// Test 2: Serialization preserves all nodes (revealed and unrevealed)
runTest("Test 2: All nodes preserved", () => {
  const config = createTestConfig({ gridWidth: 5, gridHeight: 5 });
  const graph1 = new MazeGraph(config);
  const nodeCount1 = graph1.getMaze().nodes().length;

  const serialized = graph1.serialize();
  if (serialized.nodes.length !== nodeCount1) {
    throw new Error(
      `Node count mismatch: original has ${nodeCount1}, serialized has ${serialized.nodes.length}`
    );
  }

  const graph2 = MazeGraph.deserialize(serialized);
  const nodeCount2 = graph2.getMaze().nodes().length;

  if (nodeCount1 !== nodeCount2) {
    throw new Error(
      `Node count mismatch: original has ${nodeCount1}, deserialized has ${nodeCount2}`
    );
  }
  return true;
});

// Test 3: Serialization preserves all edges (including unrevealed tile connections)
runTest("Test 3: All edges preserved", () => {
  const config = createTestConfig({ gridWidth: 5, gridHeight: 5 });
  const graph1 = new MazeGraph(config);
  const edgeCount1 = graph1.getMaze().edges().length;

  const serialized = graph1.serialize();
  if (serialized.edges.length !== edgeCount1) {
    throw new Error(
      `Edge count mismatch: original has ${edgeCount1}, serialized has ${serialized.edges.length}`
    );
  }

  const graph2 = MazeGraph.deserialize(serialized);
  const edgeCount2 = graph2.getMaze().edges().length;

  if (edgeCount1 !== edgeCount2) {
    throw new Error(
      `Edge count mismatch: original has ${edgeCount1}, deserialized has ${edgeCount2}`
    );
  }
  return true;
});

// Test 4: Serialization preserves player positions
runTest("Test 4: Player positions preserved", () => {
  const config = createTestConfig();
  const graph1 = new MazeGraph(config);
  const players1 = graph1.getPlayers();

  const serialized = graph1.serialize();
  const graph2 = MazeGraph.deserialize(serialized);
  const players2 = graph2.getPlayers();

  if (players1.length !== players2.length) {
    throw new Error("Player count mismatch");
  }

  for (let i = 0; i < players1.length; i++) {
    const p1 = players1[i]!;
    const p2 = players2[i]!;
    if (p1.x !== p2.x || p1.y !== p2.y) {
      throw new Error(
        `Player ${i} position mismatch: (${p1.x}, ${p1.y}) vs (${p2.x}, ${p2.y})`
      );
    }
  }
  return true;
});

// Test 5: Serialization preserves revealed tiles (tile templates)
runTest("Test 5: Revealed tiles preserved", () => {
  const config = createTestConfig();
  const graph1 = new MazeGraph(config);

  // Count revealed tiles (nodes with tileTemplate)
  let revealedCount1 = 0;
  for (const nodeId of graph1.getMaze().nodes()) {
    const node = graph1.getMaze().getNodeAttributes(nodeId) as any;
    if (node?.tileTemplate) {
      revealedCount1++;
    }
  }

  const serialized = graph1.serialize();
  const revealedInSerialized = serialized.nodes.filter((n) => n.tileTemplate).length;

  if (revealedCount1 !== revealedInSerialized) {
    throw new Error(
      `Revealed tile count mismatch: original has ${revealedCount1}, serialized has ${revealedInSerialized}`
    );
  }

  const graph2 = MazeGraph.deserialize(serialized);
  let revealedCount2 = 0;
  for (const nodeId of graph2.getMaze().nodes()) {
    const node = graph2.getMaze().getNodeAttributes(nodeId) as any;
    if (node?.tileTemplate) {
      revealedCount2++;
    }
  }

  if (revealedCount1 !== revealedCount2) {
    throw new Error(
      `Revealed tile count mismatch: original has ${revealedCount1}, deserialized has ${revealedCount2}`
    );
  }
  return true;
});

// Test 6: Serialization preserves graph connectivity
runTest("Test 6: Graph connectivity preserved", () => {
  const config = createTestConfig({ gridWidth: 10, gridHeight: 10 });
  const graph1 = new MazeGraph(config);
  const connected1 = graph1.isMazeConnected();

  const serialized = graph1.serialize();
  const graph2 = MazeGraph.deserialize(serialized);
  const connected2 = graph2.isMazeConnected();

  if (connected1 !== connected2) {
    throw new Error(
      `Connectivity mismatch: original is ${connected1 ? "connected" : "disconnected"}, deserialized is ${connected2 ? "connected" : "disconnected"}`
    );
  }
  return true;
});

// Test 7: Serialization after player moves
runTest("Test 7: Serialization after player moves", () => {
  const config = createTestConfig();
  const graph1 = new MazeGraph(config);

  // Move a player to reveal a new tile
  const player = graph1.getPlayers()[0]!;
  const validMoves = graph1.getValidPlayerMoves(player.id);
  if (validMoves.length > 0) {
    try {
      graph1.movePlayerToNode(player.id, validMoves[0]!);
    } catch (err: any) {
      // If move fails (e.g., connectivity constraint), that's okay - just test with current state
      if (!err.message.includes("maintains connectivity")) {
        throw err;
      }
    }
  }

  const serialized = graph1.serialize();
  const graph2 = MazeGraph.deserialize(serialized);

  if (!graphsEqual(graph1, graph2)) {
    throw new Error("Graphs are not equal after move and serialization");
  }
  return true;
});

// Test 8: Multiple serialization/deserialization cycles
runTest("Test 8: Multiple serialization cycles", () => {
  const config = createTestConfig();
  let graph = new MazeGraph(config);

  // Serialize and deserialize multiple times
  for (let i = 0; i < 3; i++) {
    const serialized = graph.serialize();
    graph = MazeGraph.deserialize(serialized);
  }

  // Final graph should still be valid
  const nodeCount = graph.getMaze().nodes().length;
  const edgeCount = graph.getMaze().edges().length;
  const playerCount = graph.getPlayers().length;

  if (nodeCount === 0 || edgeCount === 0 || playerCount === 0) {
    throw new Error("Graph is invalid after multiple cycles");
  }
  return true;
});

// Test 9: Serialization preserves unrevealed tile edges
runTest("Test 9: Unrevealed tile edges preserved", () => {
  const config = createTestConfig({ gridWidth: 5, gridHeight: 5 });
  const graph1 = new MazeGraph(config);

  // Find an unrevealed tile (no tileTemplate)
  let unrevealedNodeId: string | null = null;
  for (const nodeId of graph1.getMaze().nodes()) {
    const node = graph1.getMaze().getNodeAttributes(nodeId) as any;
    if (!node?.tileTemplate) {
      unrevealedNodeId = nodeId;
      break;
    }
  }

  if (!unrevealedNodeId) {
    // All tiles are revealed, skip this test
    return true;
  }

  // Get edges from unrevealed node
  const edges1 = graph1.getMaze().outboundNeighbors(unrevealedNodeId);

  const serialized = graph1.serialize();
  const graph2 = MazeGraph.deserialize(serialized);
  const edges2 = graph2.getMaze().outboundNeighbors(unrevealedNodeId);

  if (edges1.length !== edges2.length) {
    throw new Error(
      `Unrevealed node edge count mismatch: original has ${edges1.length}, deserialized has ${edges2.length}`
    );
  }

  const edgeSet1 = new Set(edges1);
  const edgeSet2 = new Set(edges2);
  for (const edge of edgeSet1) {
    if (!edgeSet2.has(edge)) {
      throw new Error(`Missing edge: ${edge}`);
    }
  }
  return true;
});

// Test 10: JSON serialization round-trip
runTest("Test 10: JSON serialization round-trip", () => {
  const config = createTestConfig();
  const graph1 = new MazeGraph(config);
  const serialized = graph1.serialize();

  // Convert to JSON and back
  const json = JSON.stringify(serialized);
  const parsed = JSON.parse(json) as SerializedMazeGraph;

  const graph2 = MazeGraph.deserialize(parsed);

  if (!graphsEqual(graph1, graph2)) {
    throw new Error("Graphs are not equal after JSON round-trip");
  }
  return true;
});

console.log("\n✨ All tests completed!\n");


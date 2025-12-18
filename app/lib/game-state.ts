import { MazeGraph } from './generate_maze';
import { getTileById } from './tiles';
import type { GameState } from './kv';
import type { SerializedSaveData, MoveRecord } from './validators';

/**
 * Reconstruct a MazeGraph from a GameState
 */
export function reconstructGrid(state: GameState): MazeGraph {
  if (!state.initialized || !state.maze) {
    throw new Error('Game state not initialized');
  }

  // Use MazeGraph.deserialize to reconstruct the graph
  const graph = MazeGraph.deserialize(state.maze);
  
  // Reconstruct tile templates for revealed nodes
  const maze = graph.getMaze();
  for (const nodeId of maze.nodes()) {
    const nodeData = maze.getNodeAttributes(nodeId) as any;
    if (nodeData?.tileTemplateId) {
      const tileTemplate = getTileById(nodeData.tileTemplateId);
      if (tileTemplate) {
        // Update node with tile template
        maze.setNodeAttribute(nodeId, 'tileTemplate', tileTemplate);
        maze.setNodeAttribute(nodeId, 'tileTemplateId', nodeData.tileTemplateId);
        maze.setNodeAttribute(nodeId, 'rotation', nodeData.rotation ?? 0);
      }
    } else if (state.maze.nodes) {
      // Also check serialized nodes for tileTemplateId
      const serializedNode = state.maze.nodes.find(n => n.id === nodeId);
      if (serializedNode?.tileTemplateId) {
        const tileTemplate = getTileById(serializedNode.tileTemplateId);
        if (tileTemplate) {
          maze.setNodeAttribute(nodeId, 'tileTemplate', tileTemplate);
          maze.setNodeAttribute(nodeId, 'tileTemplateId', serializedNode.tileTemplateId);
        }
      }
    }
  }

  return graph;
}

/**
 * Convert a MazeGraph back to GameState format
 */
export function gridToState(graph: MazeGraph, previousState: GameState): GameState {
  const serialized = graph.serialize();
  
  // Preserve move history from previous state
  const moveHistory: MoveRecord[] = previousState.maze?.moveHistory || [];
  
  return {
    initialized: true,
    maze: {
      ...serialized,
      moveHistory,
    },
  };
}


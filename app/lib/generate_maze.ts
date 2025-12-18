import yargs from "yargs";
import { hideBin } from "yargs/helpers";
import { appendFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { getRandomTile, getTilesForDoors, getTileById } from "./tiles";
import { MazeConfig, PlayerData, type TileTemplate } from "./validators";
// #region agent log
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const DEBUG_LOG = join(__dirname, "../../.cursor/debug.log");
function debugLog(location: string, message: string, data: any, hypothesisId: string) {
  try {
    const logEntry = JSON.stringify({ timestamp: Date.now(), location, message, data, hypothesisId }) + "\n";
    appendFileSync(DEBUG_LOG, logEntry);
  } catch {}
}
// #endregion

// =============================================================================
// TYPES & CONSTANTS
// =============================================================================

export type Direction = "north" | "south" | "east" | "west";

export const OPPOSITE: Record<Direction, Direction> = {
  north: "south",
  south: "north",
  east: "west",
  west: "east",
};

export const DIRECTION_DELTA: Record<Direction, { dx: number; dy: number }> = {
  north: { dx: 0, dy: -1 },
  south: { dx: 0, dy: 1 },
  east: { dx: 1, dy: 0 },
  west: { dx: -1, dy: 0 },
};

export const ALL_DIRECTIONS: Direction[] = ["north", "south", "east", "west"];

export interface Tile {
  x: number;
  y: number;
  doors: Set<Direction>;
  playersPresent: Set<number>; // player IDs
  tileTemplateId?: string | null; // ID of assigned tile template
  rotation?: number; // Rotation in degrees clockwise (0, 90, 180, or 270)
}



export const DEFAULT_CONFIG: MazeConfig = {
  gridWidth: 10,
  gridHeight: 10,
  tileSize: 10,
  players: [
    { id: 0, name: "Player 1", color: "🔴" },
    { id: 1, name: "Player 2", color: "🟢" },
    { id: 2, name: "Player 3", color: "🔵" },
    { id: 3, name: "Player 4", color: "🟡" },
  ],
};

import { DirectedGraph } from "graphology";
import { PlayerPosition, MazeNode, SerializedSaveData } from "./validators";


export class MazeGraph {

  

  readonly config: MazeConfig;
  readonly players: PlayerData[];
  private positions: PlayerPosition[];
  private maze: DirectedGraph<MazeNode>;

  getPlayers(): (PlayerData & PlayerPosition)[] {
    return this.players.map(p => ({ ...p, ...this.positions.find(pos => pos.id === p.id)! }));
  }

  getPlayerAtPosition(x: number, y: number): (PlayerData & PlayerPosition) | null {
    return this.positions.filter(pos => pos.x === x && pos.y === y).map(pos => this.getPlayer(pos.id))[0] ?? null;
  }

  getNodeIds(): string[] {
    return this.maze.nodes();
  }

  hasEdge(nodeId: string, neighborId: string): boolean {
    return this.maze.hasEdge(nodeId, neighborId);
  }


  constructor(config: MazeConfig) {
    this.config = config;
    this.maze = new DirectedGraph();
    this.players = [];

    // Helper to get node ID from coordinates
    const getNodeId = (x: number, y: number): string => `${x},${y}`;

    // Place players (unique positions). We prefer spreading them out to reduce
    // start-position collisions that can create "no door" edge-cases.
    const used = new Set<string>();
    const maxAttemptsPerPlayer = 200;
    for (let i = 0; i < config.players.length; i++) {
      const player = config.players[i];
      let x = 0;
      let y = 0;
      let placed = false;
      for (let attempt = 0; attempt < maxAttemptsPerPlayer; attempt++) {
        const candidateX = Math.floor(Math.random() * config.gridWidth);
        const candidateY = Math.floor(Math.random() * config.gridHeight);
        const key = `${candidateX},${candidateY}`;
        if (used.has(key)) continue;
        x = candidateX;
        y = candidateY;
        used.add(key);
        placed = true;
        break;
      }
      if (!placed) {
        // Fallback: deterministic scan for any free tile.
        outer: for (let sx = 0; sx < config.gridWidth; sx++) {
          for (let sy = 0; sy < config.gridHeight; sy++) {
            const key = `${sx},${sy}`;
            if (!used.has(key)) {
              x = sx;
              y = sy;
              used.add(key);
              placed = true;
              break outer;
            }
          }
        }
      }
      this.players.push({ ...player, id: i });
      this.positions.push({ id: i, x, y });
    }

    // Create nodes with MazeNode data structure
    for (let x = 0; x < config.gridWidth; x++) {
      for (let y = 0; y < config.gridHeight; y++) {
        const nodeId = getNodeId(x, y);
        const nodeData = this.getNode(nodeId);
        this.maze.addNode(nodeId, nodeData);
      }
    }

    // Generate square graph: connect each node to its four neighbors
    for (let x = 0; x < config.gridWidth; x++) {
      for (let y = 0; y < config.gridHeight; y++) {
        const currentNode = getNodeId(x, y);
        
        // Connect to neighbors in all four directions
        for (const direction of ALL_DIRECTIONS) {
          const delta = DIRECTION_DELTA[direction];
          const neighborX = x + delta.dx;
          const neighborY = y + delta.dy;
          
          // Check if neighbor is within bounds
          if (
            neighborX >= 0 &&
            neighborX < config.gridWidth &&
            neighborY >= 0 &&
            neighborY < config.gridHeight
          ) {
            const neighborNode = getNodeId(neighborX, neighborY);
            // Add bidirectional edge (directed graph, so add both directions)
            if (!this.maze.hasEdge(currentNode, neighborNode)) {
              this.maze.addEdge(currentNode, neighborNode);
            }
            if (!this.maze.hasEdge(neighborNode, currentNode)) {
              this.maze.addEdge(neighborNode, currentNode);
            }
          }
        }
      }
    }


    // assign a tile template to each player starting position
    for (const player of this.getPlayers()) {
      this.movePlayerToNode(player.id, this.getNodeId(player.x, player.y));
    }
  }

  getPlayer(playerId: number): PlayerData & PlayerPosition {
    return { ...this.players.find((p) => p.id === playerId)!, ...this.positions.find(pos => pos.id === playerId)! };
  }


  getNodeId(x: number, y: number): string {
    return `${x},${y}`;
  }

  getNode(nodeId: string): (MazeNode  & {templateData: TileTemplate | null}) | null {
    const nodeData = this.maze.getNodeAttributes(nodeId);
    if (!nodeData) return null;
    let templateData = nodeData.tileTemplateId ? getTileById(nodeData.tileTemplateId) : null;
    return { ...nodeData, templateData };
  }

  /**
   * Assign a tile template to a node at the given position, ensuring it has at least one door.
   * This is used both during initialization and reconstruction to guarantee players never start stuck.
   */
  assignTileToNode(x: number, y: number, excludePlayers: (PlayerData & PlayerPosition)[] = []): void {
    const nodeId = this.getNodeId(x, y);
    const nodeData = this.maze.getNodeAttributes(nodeId);
    if (!nodeData) return;

    // Calculate valid door directions (not blocked by other players or out of bounds)
    const doors: Direction[] = [];
    for (const direction of ALL_DIRECTIONS) {
      const delta = DIRECTION_DELTA[direction];
      const neighborX = x + delta.dx;
      const neighborY = y + delta.dy;
      if (
        !excludePlayers.some((p) => p.x === neighborX && p.y === neighborY) &&
        neighborX >= 0 &&
        neighborX < this.config.gridWidth &&
        neighborY >= 0 &&
        neighborY < this.config.gridHeight
      ) {
        doors.push(direction);
      }
    }

    // Force at least one door if completely boxed in
    if (doors.length === 0) {
      const inBoundsDirs = ALL_DIRECTIONS.filter((direction) => {
        const delta = DIRECTION_DELTA[direction];
        const nx = x + delta.dx;
        const ny = y + delta.dy;
        return nx >= 0 && nx < this.config.gridWidth && ny >= 0 && ny < this.config.gridHeight;
      });
      if (inBoundsDirs.length > 0) {
        doors.push(inBoundsDirs[Math.floor(Math.random() * inBoundsDirs.length)]!);
      }
    }

    // Pick a tile matching the door configuration
    let tileResult = getRandomTile(doors);
    if (!tileResult && doors.length > 1) {
      for (const single of doors) {
        tileResult = getRandomTile([single]);
        if (tileResult) break;
      }
    }
    if (!tileResult) {
      for (const single of ALL_DIRECTIONS) {
        tileResult = getRandomTile([single]);
        if (tileResult) break;
      }
    }

    if (!tileResult) {
      throw new Error(`Failed to assign tile at (${x}, ${y}) - no tiles available for doors: ${doors.join(", ")}`);
    }

    nodeData.tileTemplateId = tileResult.id;
    this.modifyGraphEdgesForTile(this.maze, nodeId);

    // Verify at least one door exists after edge modification
    const edgesAfter = ALL_DIRECTIONS.map(dir => {
      const d = DIRECTION_DELTA[dir];
      const neighborId = this.getNodeId(x + d.dx, y + d.dy);
      return { dir, hasEdge: this.maze.hasNode(neighborId) && this.maze.hasEdge(nodeId, neighborId) };
    });
    const validDoors = edgesAfter.filter(e => e.hasEdge).map(e => e.dir);

    if (validDoors.length === 0) {
      // Emergency fallback: force at least one door
      const inBoundsDirs = ALL_DIRECTIONS.filter((direction) => {
        const delta = DIRECTION_DELTA[direction];
        const nx = x + delta.dx;
        const ny = y + delta.dy;
        return nx >= 0 && nx < this.config.gridWidth && ny >= 0 && ny < this.config.gridHeight;
      });

      if (inBoundsDirs.length > 0) {
        const forcedDir = inBoundsDirs[Math.floor(Math.random() * inBoundsDirs.length)]!;
        const delta = DIRECTION_DELTA[forcedDir];
        const neighborX = x + delta.dx;
        const neighborY = y + delta.dy;
        const neighborNodeId = this.getNodeId(neighborX, neighborY);

        if (!this.maze.hasEdge(nodeId, neighborNodeId)) {
          this.maze.addEdge(nodeId, neighborNodeId);
        }
        if (!this.maze.hasEdge(neighborNodeId, nodeId)) {
          this.maze.addEdge(neighborNodeId, nodeId);
        }
      }
    }
  }


  getMaze(): DirectedGraph<MazeNode> {
    return this.maze;
  }

  getNeighboringTiles(x: number, y: number): string[] {
    const nodeId = this.getNodeId(x, y);
    return this.maze.outboundNeighbors(nodeId)
  }

  /**
   * For an unrevealed node, derive door constraints from adjacent revealed tiles.
   *
   * Unrevealed nodes begin with full grid adjacency in the underlying graph, but
   * that adjacency is NOT a door commitment. The only hard constraints come from
   * already-revealed neighbors: they either have a door toward this node or they don't.
   */
  private getDoorConstraintsFromRevealedNeighbors(
    graph: DirectedGraph,
    nodeId: string
  ): { required: Set<Direction>; forbidden: Set<Direction>; optional: Set<Direction> } {
    const node = graph.getNodeAttributes(nodeId);
    const required = new Set<Direction>();
    const forbidden = new Set<Direction>();
    const optional = new Set<Direction>();

    if (!node) return { required, forbidden, optional };

    const { x, y } = node;
    for (const direction of ALL_DIRECTIONS) {
      const delta = DIRECTION_DELTA[direction];
      const nx = x + delta.dx;
      const ny = y + delta.dy;

      if (nx < 0 || nx >= this.config.gridWidth || ny < 0 || ny >= this.config.gridHeight) {
        continue;
      }

      const neighborId = this.getNodeId(nx, ny);
      const neighborNode = graph.getNodeAttributes(neighborId);
      if (!neighborNode) continue;

      if (neighborNode.tileTemplate) {
        // Neighbor is revealed: if neighbor can traverse into nodeId, we must have a door here.
        // If not, we must NOT open a door into a revealed wall.
        if (graph.hasEdge(neighborId, nodeId)) required.add(direction);
        else forbidden.add(direction);
      } else {
        // Neighbor is unrevealed: no constraint yet.
        optional.add(direction);
      }
    }

    return { required, forbidden, optional };
  }

  /**
   * Enumerate candidate door-sets for a node given required/forbidden/optional constraints.
   * The tiles library is keyed by exact door-set, so we try supersets of required.
   */
  private enumerateDoorSets(
    required: Set<Direction>,
    forbidden: Set<Direction>,
    optional: Set<Direction>
  ): Direction[][] {
    // If constraints are impossible, return no candidates.
    for (const d of required) {
      if (forbidden.has(d)) return [];
    }

    const req = Array.from(required);
    const opt = Array.from(optional).filter((d) => !forbidden.has(d) && !required.has(d));

    const results: Direction[][] = [];
    const optCount = opt.length;

    for (let mask = 0; mask < (1 << optCount); mask++) {
      const doors: Direction[] = [...req];
      for (let i = 0; i < optCount; i++) {
        if (mask & (1 << i)) doors.push(opt[i]!);
      }

      const unique = Array.from(new Set(doors));
      if (unique.length < 1 || unique.length > 4) continue;
      if (unique.some((d) => forbidden.has(d))) continue;

      unique.sort((a, b) => ALL_DIRECTIONS.indexOf(a) - ALL_DIRECTIONS.indexOf(b));
      results.push(unique);
    }

    // Prefer smaller door-sets first (keeps corridors from exploding).
    results.sort((a, b) => a.length - b.length);
    return results;
  }

  getValidPlayerMoves(playerId: number): string[] {
    const player = this.positions.find((p) => p.id === playerId);
    if (!player) {
      throw new Error(`Player ${playerId} not found`);
    }
    const { x, y } = player;
    return this.getNeighboringTiles(x, y);
  }


  /**
   * Modify graph edges for a node based on tile connections.
   * Creates edges for door connections and removes edges for directions without connections.
   */
  modifyGraphEdgesForTile(graph: DirectedGraph, nodeId: string): void {
    const node = graph.getNodeAttributes(nodeId) ;
    if (!node || !node.tileTemplate) return;
    
    const { x, y } = node;
    const edgesRemoved: string[] = [];
    const edgesAdded: string[] = [];
    
    // First, collect all directions that have connections
    const connectedDirections = new Set<Direction>();
    
    // Loop over the tile's connections and create edges
    for (const connection of node.tileTemplate.connections) {
      if (connection.type === "door") {
        const direction = connection.direction;
        connectedDirections.add(direction);
        
        const delta = DIRECTION_DELTA[direction];
        const neighborX = x + delta.dx;
        const neighborY = y + delta.dy;
        
        // Check if neighbor is within bounds
        if (
          neighborX >= 0 &&
          neighborX < this.config.gridWidth &&
          neighborY >= 0 &&
          neighborY < this.config.gridHeight
        ) {
          const neighborNodeId = this.getNodeId(neighborX, neighborY);
          
          // Create bidirectional edges for door connections
          if (!graph.hasEdge(nodeId, neighborNodeId)) {
            graph.addEdge(nodeId, neighborNodeId);
            edgesAdded.push(`${nodeId}->${neighborNodeId}`);
          }
          if (!graph.hasEdge(neighborNodeId, nodeId)) {
            graph.addEdge(neighborNodeId, nodeId);
            edgesAdded.push(`${neighborNodeId}->${nodeId}`);
          }
        }
      }
      // Future: handle portal and catapult connections here
      // else if (connection.type === "portal") { ... }
      // else if (connection.type === "catapult") { ... }
    }
    
    // Remove edges for directions that don't have connections
    for (const direction of ALL_DIRECTIONS) {
      if (!connectedDirections.has(direction)) {
        const delta = DIRECTION_DELTA[direction];
        const neighborX = x + delta.dx;
        const neighborY = y + delta.dy;
        
        // Check if neighbor is within bounds
        if (
          neighborX >= 0 &&
          neighborX < this.config.gridWidth &&
          neighborY >= 0 &&
          neighborY < this.config.gridHeight
        ) {
          const neighborNodeId = this.getNodeId(neighborX, neighborY);
          const neighborNode = graph.getNodeAttributes(neighborNodeId) ;
          
          // Remove edge FROM this node (revealed tile has no door this direction)
          if (graph.hasEdge(nodeId, neighborNodeId)) {
            graph.dropEdge(nodeId, neighborNodeId);
            edgesRemoved.push(`${nodeId}->${neighborNodeId}`);
          }
          
          // Only remove edge TO this node if neighbor is also revealed
          // Unrevealed tiles keep all their edges
          if (neighborNode?.tileTemplate && graph.hasEdge(neighborNodeId, nodeId)) {
            graph.dropEdge(neighborNodeId, nodeId);
            edgesRemoved.push(`${neighborNodeId}->${nodeId}`);
          }
        }
      }
    }
    
    // #region agent log
    debugLog("modifyGraphEdges", "Edges modified", { nodeId, connectedDirs: Array.from(connectedDirections), edgesAdded, edgesRemoved }, "D");
    // #endregion
  }



  private setPlayerPosition(playerId: number, x: number, y: number): void {
    const index = this.positions.findIndex(pos => pos.id === playerId);
    this.positions[index] = { ...this.positions[index]!, x, y };
  }


  movePlayerToNode(playerId: number, nodeId: string): void {
    // #region agent log
    const connectivityBefore = this.isMazeConnected();
    debugLog("movePlayerToNode:entry", "Starting move", { playerId, nodeId, connectivityBefore }, "A");
    // #endregion
    
    const validMoves = this.getValidPlayerMoves(playerId);
    if (!validMoves.includes(nodeId)) {
      throw new Error(`Player ${playerId} cannot move to node ${nodeId}`);
    }
    
    // Check if node already has a tile template
    const nodeData = this.maze.getNodeAttributes(nodeId);
    if (nodeData?.tileTemplateId) {
      // Node already has a tile, just move the player
      const node = this.maze.getNodeAttributes(nodeId);
      this.setPlayerPosition(playerId, node.x, node.y);

      return;
    }
    
    // Derive door constraints from adjacent revealed tiles (not from base-grid edges).
    const { required, forbidden, optional } = this.getDoorConstraintsFromRevealedNeighbors(this.maze, nodeId);
    const requiredDoorsArray = Array.from(required);
    // #region agent log
    debugLog(
      "movePlayerToNode:requiredDoors",
      "Door constraints from revealed neighbors",
      {
        nodeId,
        requiredDoors: requiredDoorsArray,
        forbiddenDoors: Array.from(forbidden),
        optionalDoors: Array.from(optional),
      },
      "B"
    );
    // #endregion
    
    // Get candidate tiles for any door-set compatible with constraints.
    const doorSetsToTry = this.enumerateDoorSets(required, forbidden, optional);
    const tilesById = new Map<string, TileTemplate>();
    for (const doorSet of doorSetsToTry) {
      const tiles = getTilesForDoors(doorSet);
      for (const t of tiles) tilesById.set(t.id, t);
    }
    const availableTiles = Array.from(tilesById.values());
    
    if (availableTiles.length === 0) {
      throw new Error(
        `No tiles available for required doors: ${requiredDoorsArray.join(", ")} (forbidden: ${Array.from(forbidden).join(", ")})`
      );
    }
    
    // Try tiles until we find one that maintains connectivity
    const triedTiles = new Set<string>();
    let selectedTile: TileTemplate | null = null;
    let modifiedGraph: DirectedGraph<MazeNode> | null = null;
    
    // Shuffle tiles to try them in random order
    const shuffledTiles = [...availableTiles].sort(() => Math.random() - 0.5);
    
    for (const tile of shuffledTiles) {
      // Skip if we've already tried this tile
      if (triedTiles.has(tile.id)) {
        continue;
      }
      triedTiles.add(tile.id);
      
      // Copy the graph
      const graphCopy = this.maze.copy();
      
      // Assign tile template to node in the graph copy
      const nodeDataCopy = graphCopy.getNodeAttributes(nodeId) ;
      if (nodeDataCopy) {
        nodeDataCopy.tileTemplateId = tile.id;
      }
      
      // Modify graph edges based on tile connections
      this.modifyGraphEdgesForTile(graphCopy, nodeId);
      
      // Check if revealed portion remains connected (unrevealed tiles are ignored here)
      if (this.isRevealedMazeConnected(graphCopy)) {
        selectedTile = tile;
        modifiedGraph = graphCopy;
        break;
      }
    }
    
    if (!selectedTile || !modifiedGraph) {

      throw new Error(`No tile found that maintains connectivity for node ${nodeId}`);
    }
    


    
    // Apply the changes to the actual graph
    this.maze = modifiedGraph;
    
    // Assign tile template to node
    if (nodeData) {
      nodeData.tileTemplateId = selectedTile.id;
    }
    
    // Move the player
    const node = this.maze.getNodeAttributes(nodeId);
    this.setPlayerPosition(playerId, node.x, node.y);
  }


  /**
   * Get door directions from a node by checking which edges exist in the graph.
   * The graph is the source of truth - tiles will be matched to fit the graph structure.
   */
  private getDoorsFromNode(nodeId: string): Set<Direction> {
    const doors = new Set<Direction>();
    const node = this.maze.getNodeAttributes(nodeId);
    
    if (!node) {
      return doors;
    }
    
    const { x, y } = node;
    
    // Check each direction to see if an edge exists in the graph
    for (const direction of ALL_DIRECTIONS) {
      const delta = DIRECTION_DELTA[direction];
      const neighborX = x + delta.dx;
      const neighborY = y + delta.dy;
      
      // Check if neighbor is within bounds
      if (
        neighborX >= 0 &&
        neighborX < this.config.gridWidth &&
        neighborY >= 0 &&
        neighborY < this.config.gridHeight
      ) {
        const neighborNodeId = this.getNodeId(neighborX, neighborY);
        
        // If an edge exists from this node to the neighbor, there's a door in this direction
        if (this.maze.hasEdge(nodeId, neighborNodeId)) {
          doors.add(direction);
        }
      }
    }
    
    return doors;
  }


  /**
   * Check if an edge exists in a given graph.
   * Unrevealed tiles (no template) are considered fully connected to all neighbors.
   */
  private isEdgeTraversableInGraph(graph: DirectedGraph, sourceNodeId: string, targetNodeId: string): boolean {
    const sourceNode = graph.getNodeAttributes(sourceNodeId) ;
    const targetNode = graph.getNodeAttributes(targetNodeId) ;
    
    if (!sourceNode || !targetNode) return false;
    
    // Check if nodes are actually adjacent
    const dx = Math.abs(targetNode.x - sourceNode.x);
    const dy = Math.abs(targetNode.y - sourceNode.y);
    const isAdjacent = (dx === 1 && dy === 0) || (dx === 0 && dy === 1);
    
    if (!isAdjacent) return false;
    
    // Ensure unrevealed tiles remain connected to adjacent unrevealed tiles.
    // But when a revealed tile is involved, only the revealed tile's door edges count.

    // Both unrevealed: treat as connected (doors not decided yet).
    if (!sourceNode.tileTemplate && !targetNode.tileTemplate) {
      return true;
    }

    // Revealed -> unrevealed: only traversable if the revealed tile has a door.
    if (sourceNode.tileTemplate && !targetNode.tileTemplate) {
      return graph.hasEdge(sourceNodeId, targetNodeId);
    }

    // Unrevealed -> revealed: only traversable if the revealed tile has a door back.
    if (!sourceNode.tileTemplate && targetNode.tileTemplate) {
      return graph.hasEdge(targetNodeId, sourceNodeId);
    }

    // Both revealed: edge must exist.
    return graph.hasEdge(sourceNodeId, targetNodeId);
  }

  /**
   * Brute force connectivity check: can all nodes reach all other nodes?
   * Returns true if the graph is fully connected.
   * Uses memoization to cache reachable sets and prune subtrees.
   * @param graph The graph to check (defaults to this.maze)
   */
  isMazeConnected(graph: DirectedGraph = this.maze): boolean {
    const allNodes = graph.nodes();
    
    // Memoization: cache the set of all nodes reachable from each source
    // This allows us to prune entire subtrees when we know a node's reachability set
    const reachableSetCache = new Map<string, Set<string>>();
    
    /**
     * Get all nodes reachable from a source node using DFS
     * Results are memoized to avoid redundant searches
     */
    const getReachableSet = (source: string, visited: Set<string> = new Set()): Set<string> => {
      // Check cache first - if we've computed this before, return cached result
      if (reachableSetCache.has(source)) {
        return reachableSetCache.get(source)!;
      }
      
      // Base case: node can reach itself
      const reachable = new Set<string>([source]);
      
      // Avoid cycles in current path
      if (visited.has(source)) {
        return reachable;
      }
      
      visited.add(source);
      
      // Get all adjacent nodes (both revealed and unrevealed)
      // We'll check traversability separately
      const sourceNode = graph.getNodeAttributes(source);
      const neighbors: string[] = [];
      const { x, y } = sourceNode;
      
      for (const direction of ALL_DIRECTIONS) {
        const delta = DIRECTION_DELTA[direction];
        const neighborX = x + delta.dx;
        const neighborY = y + delta.dy;
        
        if (
          neighborX >= 0 &&
          neighborX < this.config.gridWidth &&
          neighborY >= 0 &&
          neighborY < this.config.gridHeight
        ) {
          const neighborNodeId = this.getNodeId(neighborX, neighborY);
          if (graph.hasNode(neighborNodeId)) {
            neighbors.push(neighborNodeId);
          }
        }
      }
      
      // For each traversable edge, recursively get reachable nodes
      for (const neighbor of neighbors) {
        if (this.isEdgeTraversableInGraph(graph, source, neighbor)) {
          // Check if we already know this neighbor's reachable set
          let neighborReachable: Set<string>;
          if (reachableSetCache.has(neighbor)) {
            // Use cached result - this prunes the subtree
            neighborReachable = reachableSetCache.get(neighbor)!;
          } else {
            // Recursively compute (with new visited set to avoid cycles)
            neighborReachable = getReachableSet(neighbor, new Set(visited));
          }
          
          // Add all nodes reachable from neighbor to our reachable set
          for (const node of neighborReachable) {
            reachable.add(node);
          }
        }
      }
      
      // Cache the result before returning
      reachableSetCache.set(source, reachable);
      return reachable;
    };
    
    // Check if every node can reach all other nodes
    if (allNodes.length === 0) return true;
    
    // Check connectivity from first node
    const firstNode = allNodes[0];
    const reachable = getReachableSet(firstNode);
    
    // If first node can't reach all other nodes, graph is not fully connected
    if (reachable.size < allNodes.length) {
      // #region agent log
      const unreachable = allNodes.filter(n => !reachable.has(n)).slice(0, 5);
      const unreachableWithInfo = unreachable.map(n => {
        const node = graph.getNodeAttributes(n) ;
        return { id: n, hasTemplate: !!node?.tileTemplate };
      });
      debugLog("isMazeConnected:fail", "Graph not fully connected", { reachableCount: reachable.size, totalNodes: allNodes.length, unreachableWithInfo }, "C");
      // #endregion
      return false;
    }
    
    return true; // All nodes can reach all other nodes
  }

  /**
   * Connectivity check over REVEALED tiles only.
   *
   * This is the invariant we care about for "the explored maze shouldn't split":
   * unrevealed tiles are intentionally ignored (they are unknown space, not corridors
   * you can route through yet).
   *
   * Uses an undirected interpretation of doors: if either direction edge exists between
   * two revealed adjacent nodes, they're considered connected.
   */
  isRevealedMazeConnected(graph: DirectedGraph = this.maze): boolean {
    const revealed = graph.nodes().filter((id) => {
      const n = graph.getNodeAttributes(id);
      return !!n?.tileTemplate;
    });

    if (revealed.length <= 1) return true;

    const revealedSet = new Set(revealed);
    const start = revealed[0]!;
    const stack = [start];
    const visited = new Set<string>([start]);

    while (stack.length) {
      const current = stack.pop()!;
      const node = graph.getNodeAttributes(current) ;
      const { x, y } = node;

      for (const direction of ALL_DIRECTIONS) {
        const delta = DIRECTION_DELTA[direction];
        const nx = x + delta.dx;
        const ny = y + delta.dy;
        if (nx < 0 || nx >= this.config.gridWidth || ny < 0 || ny >= this.config.gridHeight) continue;

        const neighborId = this.getNodeId(nx, ny);
        if (!revealedSet.has(neighborId)) continue;

        // Undirected connectivity across a door edge.
        if (!graph.hasEdge(current, neighborId) && !graph.hasEdge(neighborId, current)) continue;

        if (!visited.has(neighborId)) {
          visited.add(neighborId);
          stack.push(neighborId);
        }
      }
    }

    if (visited.size !== revealed.length) {
      // #region agent log
      const unreachable = revealed.filter((id) => !visited.has(id)).slice(0, 5);
      debugLog(
        "isRevealedMazeConnected:fail",
        "Revealed graph not fully connected",
        { reachableCount: visited.size, totalRevealed: revealed.length, unreachable },
        "C"
      );
      // #endregion
      return false;
    }

    return true;
  }

  /**
   * Serialize the entire maze graph state to a JSON-serializable object.
   * Includes all nodes (revealed and unrevealed) and all edges.
   */
  serialize(): SerializedSaveData {
    const nodes: MazeNode[] = [];
    // Serialize all nodes
    for (const nodeId of this.maze.nodes()) {
      const nodeData = this.maze.getNodeAttributes(nodeId) ;
      if (!nodeData) continue;

      

      // Include tile template if present (revealed tile)
      if (nodeData.tileTemplateId) {
        const serializedNode: MazeNode = {
          id: nodeId,
          x: nodeData.x,
          y: nodeData.y,
          tileTemplateId: nodeData.tileTemplateId
        };
        nodes.push(serializedNode);
      }
    }

    return {
      config: this.config,
      positions: this.positions,
      nodes,
      moveHistory: [],
    };
  }

  /**
   * Deserialize a maze graph from a serialized state.
   * Reconstructs the complete graph including all nodes and edges.
   */
  static deserialize(serialized: SerializedSaveData): MazeGraph {
    // Create a new instance with the serialized config
    const instance = new MazeGraph(serialized.config);
    instance.positions = serialized.positions;
    instance.maze = new DirectedGraph();

    // Reconstruct all nodes
    for (const nodeData of serialized.nodes) {
      instance.maze.addNode(nodeData.id, nodeData);
    }


    for (let x = 0; x < instance.config.gridWidth; x++) {
      for (let y = 0; y < instance.config.gridHeight; y++) {
        const nodeId = instance.getNodeId(x, y);
        const nodeData = instance.getNode(nodeId);
        if (!nodeData) {
          instance.maze.addNode(nodeId, { id: nodeId, x: x, y: y });
        }
      }
    }



    return instance;
  }

}


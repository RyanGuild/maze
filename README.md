# The Marsh Maze

A Pathfinder 2e maze exploration game built with Next.js and Vercel KV.

## Setup

### Prerequisites

- Node.js 18+ 
- npm or yarn
- Vercel account (for KV storage)

### Installation

1. Install dependencies:
```bash
npm install
```

2. Set up Vercel KV:
   - Create a KV store in your Vercel dashboard
   - Copy the environment variables to `.env.local`:
     ```
     KV_REST_API_URL=your_kv_url
     KV_REST_API_TOKEN=your_kv_token
     ```

3. For local development, pull environment variables:
```bash
vercel env pull
```

### Development

Run the development server:
```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Building for Production

```bash
npm run build
npm start
```

### Deployment to Vercel

1. Connect your repository to Vercel
2. Ensure your KV store is linked to the project
3. Deploy - Vercel will automatically detect Next.js and build

## Project Structure

- `app/` - Next.js app directory (pages, components, API routes)
- `server/api/` - tRPC API routes
- `lib/` - Shared utilities (KV storage, game state management)
- `tools/` - CLI tools for maze generation and PF2e search
- `data/` - Static data files (tiles.json)

## Key Features

- **Vercel KV Storage**: All game state is stored in Vercel KV instead of local files
- **Next.js App Router**: Modern React server components and API routes
- **tRPC**: Type-safe API with automatic TypeScript inference
- **Real-time Updates**: Game state updates propagate to all clients

## CLI Tools

The project includes several CLI tools for managing the game:

- `npm run pf2e:search` - Search Pathfinder 2e content
- `npm run maze:generate` - Generate maze configurations
- `npm run tiles` - Manage tile templates
- `npm run encounters` - Manage encounter tables

## Migration Notes

This project was migrated from Vite to Next.js. Key changes:

- File-based storage (`data/*.json`) → Vercel KV
- Express server → Next.js API routes
- WebSocket subscriptions → Polling (can be upgraded to Server-Sent Events)
- Vite build → Next.js build system


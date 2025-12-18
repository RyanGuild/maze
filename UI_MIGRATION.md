# UI Folder Migration to App Router

All files from the `ui/` folder have been copied into the Next.js App Router structure.

## Files Copied

### Components (`ui/src/components/` → `app/components/`)
- ✅ `EncounterModal.tsx`
- ✅ `Header.tsx`
- ✅ `HistoryPanel.tsx`
- ✅ `MazeMap.tsx`
- ✅ `NewGameModal.tsx`
- ✅ `PlayersPanel.tsx`
- ✅ `TileDetail.tsx`

**Note:** These were already migrated earlier, but verified to be present.

### Utilities (`ui/src/utils/` → `app/utils/`)
- ✅ `tiles.ts` - Tile utility functions (getDoorDirections, findTileTemplate)

### Styles (`ui/src/styles.css` → `app/globals.css`)
- ✅ All CSS styles copied (already done earlier)

## Files Not Copied (Not Needed for Next.js)

- `ui/index.html` - Next.js uses `app/layout.tsx` instead
- `ui/src/main.tsx` - Next.js handles entry point automatically
- `ui/src/App.tsx` - Migrated to `app/page.tsx`
- `ui/src/lib/trpc.ts` - Using Next.js version in `lib/trpc.ts` instead

## Import Path Updates

All imports have been updated to reflect the new structure:

- Components import from `../utils/tiles` instead of `../../ui/src/utils/tiles`
- Utils import from `../../tools/shared/validators` for types
- Components use `../../../lib/trpc` for tRPC client

## Verification

- ✅ All files copied successfully
- ✅ Import paths updated
- ✅ No linter errors
- ✅ Structure matches Next.js App Router conventions


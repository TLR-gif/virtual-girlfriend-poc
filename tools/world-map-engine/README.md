# World & Map Engine v0.1.0

Independent deterministic JavaScript module and browser tester; no Perchance, AI or third-party map service. Open `tools/world-map-engine/` through a static server or GitHub Pages.

## API
- `createWorld(seed)` creates a single coastal city in a world container. `generateCity(seed,{cityId,name})` is independently reusable for future expansion; intercity travel is intentionally absent.
- `activeCity(world)` finds the current city.
- `ensureHome(world, characterId, character, cityId?)` generates a home once, with stable ID and persisted geometry. Pass the Character Lab `character` object and a stable game-wide character ID. It uses general outfit style, interests/loves, dislikes, optional economic level. No economic level is invented. Age and occupation are kept in the home profile for later rules. Residential parcels represent apartment buildings with capacity, not individually defined inhabitants.
- `serialize(world)` and `deserialize(json)` persist complete structured map data, not just seeds. The tester autosaves to its own localStorage key; export JSON for durable backups. Integration with actual game saves is a future task.
- `worker.mjs` supports nonblocking new city generation; the game can start this worker while Discover is available. The lab uses it directly. The production Discover lifecycle is not modified.

## Current defaults (provisional)
100 venues from the proposed catalogue, 18×12 city blocks with 150 m cells, coastline and diagonal boulevard, potential residential capacity of several thousand. No districts. All venue maps are generated upfront; no dwelling interiors until character creation. All place IDs are city-scoped. Shared home assignment, detailed routing/transport times, workplace assignment, precise architectural layouts and interaction/visibility logic are future iterations. The plans are schematic grids, with corridor/access connections, furniture, windows, and multi-floor hotel/home examples. Background residential blocks are capacity placeholders. City geometry is illustrative, not real Barcelona data.

## tests
`node --input-type=module -e "import {runChecks} from './tools/world-map-engine/checks.mjs'; console.log(runChecks().join('\\n'))"`

The Lab provides the same diagnostics, category/search filter, zoom/pan, floor selection, room inspection, character import, and full world import/export.

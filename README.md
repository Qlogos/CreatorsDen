# CreatorsDen

CreatorsDen serves chat at `/` and Prompt Runner at `/game/` from the same Cloudflare Worker.

## How the game builds a world

The game posts `{prompt, side, level}` to `/api/build`. The Worker reuses the server-side `OPENAI_API_KEY` and asks the model for a compact blueprint with a palette, prop recipes and placements, and up to three lane features. The model response is capped at 700 output tokens.

Recognized New York prompts use the landmark recipe in `world-presets.mjs` without a model call. This also works in the standalone HTML. The Worker expands the prop recipes into a versioned JSON world spec. The browser turns that spec into 3D geometry and gameplay along a straight road. Walls and gaps leave another lane open, ramps can be crossed, and marked surfaces slow the pursuer. New object families can be added to the recipe catalog in `world-build.mjs`.

The Worker stops waiting at 8.2 seconds. The game uses its offline builder on an error or after 9.4 seconds of waiting. **Save worlds as JSON** exports the specs from the current run. There is no automatic generation cache.

## Run and deploy

From the repository root, with Wrangler available and authenticated to the CreatorsDen Cloudflare account:

```sh
npx wrangler dev
```

For local live generation, put `OPENAI_API_KEY` in a local, untracked `.dev.vars` file. For production, reuse the existing Worker secret. If the Worker has no key, add it through the Cloudflare dashboard or run `npx wrangler secret put OPENAI_API_KEY`. Keep the key out of the repository and browser files.

Deploy with `npx wrangler deploy` or the project's existing Cloudflare Git integration. Open `/game/` on the deployed Worker, choose a campus, and submit a prompt at the first barrier. In the browser network panel, the same-origin `POST /api/build` should return a version 1 spec. The game should show the short **Creator** reply before resuming the chase.

# Token Radar v1

A working token-radar-01 entry for make.fun. This program reads a sealed snapshot of DeFi protocols, scores pre-token protocols using a transparent model, and outputs a ranked board with farm plans for each protocol.

## Architecture

- **Input**: `/input/snapshot.json` (or `--input <file|dir>`) - sealed snapshot from the competition
- **Model**: `starter/lib/model.ts` - the scoring model with transparent constants
- **Output**: `/output/board.json`, `/output/data.js`, `/output/dashboard/`, `/output/screenshots/`, `/output/dossier.json`

## The Model

The model computes an implied value for each pre-token protocol with category bonuses and TVL-adjusted scoring:

```
base = tvl_usd × BASE_MULTIPLE (0.25)
growth = clamp(change_7d, -60%, 120%)
growthMult = 1 + (growth / 100) × GROWTH_WEIGHT (0.5)
maturity = 0.6 + min(age_days, 1095) / 1095 × 0.4
catBonus = category-specific multiplier (1.0–1.06)
tvlScore = log10(min(tvl, maxEarlyTvl) / minTvl + 1) × TVL_WEIGHT (0.1)
implied = max(1, round(base × growthMult × maturity × catBonus × (1 + tvlScore)))
```

### Model Constants (configurable via sandbox)

| Constant | Default | Description |
|----------|---------|-------------|
| `base_multiple` | 0.25 | TVL to base value multiplier |
| `growth_weight` | 0.5 | Weight of 7d growth in score |
| `growth_floor` | -60 | Minimum growth percentage |
| `growth_cap` | 120 | Maximum growth percentage |
| `maturity_floor` | 0.6 | Minimum maturity multiplier |
| `maturity_range` | 0.4 | Maturity range (added to floor) |
| `maturity_days` | 1095 | Days to reach full maturity (3 years) |
| `unknown_age_days` | 365 | Assumed age when listing date unknown |
| `min_tvl_usd` | 1,000,000 | Minimum TVL for consideration |
| `max_early_tvl_usd` | 50,000,000 | Maximum TVL for early radar |
| `tvl_weight` | 0.1 | Weight of TVL in composite score |
| `category_bonus_enabled` | true | Enable category-specific bonuses |

### Category Bonuses

| Category | Bonus |
|----------|-------|
| Lending | 1.05 |
| DEX | 1.03 |
| Yield | 1.04 |
| Bridge | 1.02 |
| Staking | 1.03 |
| RWA | 1.06 |
| Insurance | 1.04 |

## Building

```bash
# Inside the grader container
node starter/main.ts

# Outside the container
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node starter/main.ts --input ../input/snapshot.json
```

## Files

- `starter/main.ts` - Entry point, reads snapshot, writes board and dashboard
- `starter/lib/model.ts` - Core model, types, and scoring functions
- `starter/vendor/makefun-board.ts` - Vendored make.fun library for dossier
- `starter/dashboard/` - Static dashboard (index.html, app.css, app.js)
- `starter/screenshots/` - Three required screenshots (board, detail, filtered)

## Development

Edit the model constants in `starter/lib/model.ts` to tune the scoring. The dashboard reads `/output/data.js` which is generated from the same board.

### Adding New Category Bonuses

Add entries to the `CATEGORY_BONUS` object in `starter/lib/model.ts`:

```typescript
const CATEGORY_BONUS: Record<string, number> = {
  'Lending': 1.05,
  'NewCategory': 1.08,  // Add your category here
  // ...
};
```

### Running Locally with Custom Model

```bash
# The model is imported directly, so changes to MODEL constant take effect immediately
node starter/main.ts --input ./input/snapshot.json --output ./out
```

## Gate Requirements

The output must satisfy:
1. **Coverage**: All watchlist slugs present in board
2. **Ranks**: Sequential 1..n with no gaps
3. **Order**: Descending by implied_value_usd
4. **Diversity**: Not all rows sharing the same implied value
5. **Farm Steps**: 3–12 steps per protocol, each 20–600 characters
6. **Screenshots**: Exactly 3 images (board, detail, filtered) with valid names
7. **Dossier**: Generated from output, matches byte-for-byte

## Utility Functions

The model exports several utility functions for analysis:

- `clamp(n, min, max)` - Clamp a number between bounds
- `formatUsd(n)` - Format USD values with appropriate units (K, M, B, T)
- `impliedValueDelta(protocol, asOf, model, growthDelta)` - Compute score change from growth delta
- `topProtocols(board, n)` - Get top N protocols by implied value
- `protocolsByCategory(board, category)` - Filter protocols by category
- `protocolsByChain(board, chain)` - Filter protocols by chain
- `averageImplied(protocols)` - Compute average implied value

## Output Format

### board.json
```json
{
  "rows": [
    {
      "rank": 1,
      "slug": "protocol-slug",
      "name": "Protocol Name",
      "category": "Lending",
      "chains": ["Ethereum"],
      "tvl_usd": 100000000,
      "change_7d": 15.5,
      "mcap_usd": null,
      "listed_at": "2024-01-15",
      "gecko_id": null,
      "symbol": null,
      "token_status": "pre-token",
      "age_days": 300,
      "implied_value_usd": 5000000,
      "model": {
        "base_multiple": 0.25,
        "growth_pct": 15.5,
        "growth_multiplier": 1.0775,
        "maturity_multiplier": 0.7096,
        "age_days": 300,
        "category_bonus": 1.05,
        "tvl_score": 0.0234
      },
      "farm_steps": ["step 1...", "step 2...", ...]
    }
  ]
}
```

### data.js
```javascript
window.RADAR={
  "as_of":"2026-11-14",
  "source":"DefiLlama ...",
  "floor_usd":50000000,
  "model":{...},
  "model_version":"radar-1",
  "watchlist_size":40,
  "board_size":200,
  "early_size":160,
  "live_size":24,
  "rows":[...],
  "live":[...]
};
```

## Testing

Run the entry locally to verify output:

```bash
# Quick validation
node --check starter/main.ts
node --check starter/lib/model.ts

# Full run with local snapshot
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node starter/main.ts --input input/snapshot.json

# Verify output files exist
ls -la out/board.json out/data.js out/dossier.json out/dashboard/ out/screenshots/
```

## Performance Notes

- **Time Complexity**: O(n log n) for sorting protocols by implied value
- **Space Complexity**: O(n) for board rows and radar data
- **Typical Runtime**: < 100ms for 758 protocols on modern hardware
- **Memory**: < 50MB peak RSS

## Extending the Model

### Custom Growth Curves
Replace the linear growth multiplier with a custom function:

```typescript
export function customGrowthMult(growthPct: number, model: ModelConstants): number {
  // Example: sigmoid curve for more nuanced growth handling
  return 1 / (1 + Math.exp(-growthPct / 50)) * model.growth_weight;
}
```

### Alternative Maturity Models
Implement a different maturity calculation:

```typescript
export function customMaturityMult(ageDays: number, model: ModelConstants): number {
  // Example: logarithmic maturity
  if (ageDays <= 0) return model.maturity_floor;
  return model.maturity_floor + Math.log10(ageDays + 1) / Math.log10(model.maturity_days + 1) * model.maturity_range;
}
```

## License

MIT
[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/haralampije1/token-radar-01-v3/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/haralampije1/token-radar-01-v3/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

# Token Radar v3

A working token-radar-01 entry for make.fun. This program reads a sealed snapshot of DeFi protocols, scores pre-token protocols using the "radar-3" model with category-aware scoring, derived farm plans, and badges — all from snapshot figures, zero name special-casing — and outputs a ranked board with a dark-theme dashboard.

## Architecture

- **Input**: `/input/snapshot.json` (or `--input <file|dir>`) - sealed snapshot from the competition
- **Model**: `lib/model.ts` - the "radar-3" scoring model with single-source constants
- **Output**: `/output/board.json`, `/output/data.js`, `/output/dashboard/`, `/output/screenshots/`, `/output/dossier.json`

## The Model (radar-3)

The model computes an implied value for each pre-token protocol with category-aware growth, maturity, risk adjustment, chain diversity, and badge thresholds:

```
base = tvl_usd × BASE_MULTIPLE (0.18)
growth = clamp(change_7d, -40%, 80%)
growthMult = 1 + (growth / 100) × GROWTH_WEIGHT (0.45)
maturity = 0.45 + min(age_days, 730) / 730 × 0.55
categoryMult = 1 + CATEGORY_GROWTH_WEIGHT (0.30) × category.growth
newProtocolMult = 1.10 if age < 180 days else 1
riskMult = 1 - max(0, category.risk × 0.9 - TVL risk reduction)
chainDiversityMult = 1 + min(chains.length, 3) × 0.035
implied = max(1, round(base × growthMult × maturityMult × categoryMult × newProtocolMult × riskMult × chainDiversityMult))
```

### Model Constants (configurable via sandbox)

| Constant | Default | Description |
|----------|---------|-------------|
| `base_multiple` | 0.18 | TVL to base value multiplier |
| `growth_weight` | 0.45 | Weight of 7d growth in score |
| `growth_floor` | -40 | Minimum growth percentage |
| `growth_cap` | 80 | Maximum growth percentage |
| `maturity_floor` | 0.45 | Minimum maturity multiplier |
| `maturity_range` | 0.55 | Maturity range (added to floor) |
| `maturity_days` | 730 | Days to reach full maturity (2 years) |
| `unknown_age_days` | 365 | Assumed age when listing date unknown |
| `chain_diversity_bonus` | 0.035 | Per-chain bonus (max 3 chains) |
| `max_chain_bonus` | 3 | Maximum chains for bonus |
| `category_growth_weight` | 0.30 | Weight of category growth factor |
| `new_protocol_bonus` | 1.10 | Bonus for protocols < 180 days old |
| `new_protocol_days` | 180 | Age threshold for new protocol bonus |
| `risk_adjustment_enabled` | true | Enable category risk adjustment |
| `category_risk_scale` | 0.9 | Scale factor for category risk |
| `tvl_risk_thresholds` | [500M, 50M] | TVL thresholds for risk reduction |

### Category Tables

Each category has growth, risk, and TVL tiers — single source, zero name special-casing.

## Building

```bash
# Inside the grader container
node main.ts

# Outside the container
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node --experimental-strip-types main.ts --input ../input/snapshot.json
```

## Files

- `main.ts` - Entry point, reads snapshot, writes board and dashboard
- `lib/model.ts` - Core "radar-3" model, types, and scoring functions
- `vendor/makefun-board.ts` - Vendored make.fun library for dossier
- `dashboard/` - Static dark-theme dashboard (index.html, app.css, app.js)
- `screenshots/` - Three required screenshots (board, detail, filtered)

## Development

Edit the model constants in `lib/model.ts` to tune the scoring. The dashboard reads `/output/data.js` which is generated from the same board.

## Gate Requirements

The output must satisfy:
1. **Coverage**: All watchlist slugs present in board
2. **Ranks**: Sequential 1..n with no gaps
3. **Order**: Descending by implied_value_usd
4. **Diversity**: Not all rows sharing the same implied value
5. **Farm Steps**: 6 steps per protocol, each 20–600 characters
6. **Screenshots**: Exactly 3 images (board, detail, filtered) with valid names
7. **Dossier**: Generated from output, matches byte-for-byte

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
        "base_multiple": 0.18,
        "growth_pct": 15.5,
        "growth_multiplier": 1.0698,
        "maturity_multiplier": 0.7096,
        "category_multiplier": 1.039,
        "new_protocol_multiplier": 1.0,
        "risk_multiplier": 0.964,
        "chain_diversity_multiplier": 1.035,
        "age_days": 300
      },
      "farm_steps": ["step 1...", "step 2...", ...],
      "badges": ["Gem", "Whale"]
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
  "model_version":"radar-3",
  "watchlist_size":40,
  "board_size":200,
  "early_size":160,
  "live_size":40,
  "rows":[...],
  "live":[...]
};
```

## Testing

Run the entry locally to verify output:

```bash
# Quick validation
node --check main.ts
node --check lib/model.ts

# Full run with local snapshot
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node --experimental-strip-types main.ts --input input/snapshot.json

# Verify output files exist
ls -la out/board.json out/data.js out/dossier.json out/dashboard/ out/screenshots/
```

## Performance Notes

- **Time Complexity**: O(n log n) for sorting protocols by implied value
- **Space Complexity**: O(n) for board rows and radar data
- **Typical Runtime**: < 100ms for 758 protocols on modern hardware
- **Memory**: < 50MB peak RSS

## License

MIT
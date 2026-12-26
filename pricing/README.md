# SonaKeep pricing

## Try it locally

From the repository root, run `bash start-ios.sh` on a Mac with Xcode, Expo Go and the Expo dependencies installed. With no configured Worker origin the launcher starts a development-only loopback service. Current gold and FX need no key. For historical estimates put a single line `GOLD_API_KEY=your-key` in `pricing/.dev.vars` and restart the launcher. Keep this file private. The simulator service requests an entire calendar year on first use, coalesces matching requests and caches observations under ignored `pricing/.cache/`. It allows up to eight uncached years per rolling hour per process. Restarting does not reset the provider quota.

In Rates, enter a jeweller's 24K amount per 1 g or 10 g. Local quotes are stored per currency on the device until cleared with **Use market rate**. A quote already reflects 99.9% fineness. We scale 22K by 0.916 / 0.999. Local overrides do not change purchase history or generate market movements.

## Sources and calculations

- [Gold-API](https://gold-api.com/docs) supplies XAU in USD per troy ounce. Use 31.1034768 g per troy ounce. [Terms §9](https://gold-api.com/terms) allow commercial mobile app use. [Pricing](https://gold-api.com/pricing) lists ten shared history/OHLC calls per hour on the free tier.
- [Frankfurter v2](https://frankfurter.dev/) supplies blended INR and AED per USD. Join by UTC date. Ignore prepended business days and never substitute today's FX for historical FX.
- Exact dates use a daily average. Month estimates average daily metal values in each currency with at least 12 observations in that currency. Receipt conversion uses the mean FX on paired days. Estimated metal conversion uses the ratio of the monthly metal values. Current prices show changes against the preceding UTC day's average when available.
- These are intrinsic international metal estimates. They exclude stones, retail premiums, tax and making charges. Missing quotes remain unavailable. Enter receipts independently.

## Checks

Run `node --test pricing/*.test.mjs` offline after installing Expo dependencies. For live validation run `node --env-file=pricing/.dev.vars pricing/verify.mjs` with Node 20.19+ from the repository root. This consumes four history calls. It checks annual means against [World Bank monthly gold via DataHub](https://datahub.io/core/gold-prices) and [World Bank annual FX](https://data.worldbank.org/indicator/PA.NUS.FCRF). A 3% gold or 1% FX deviation triggers review. The benchmarks have different sampling conventions. These thresholds flag anomalies and do not guarantee accuracy on a specific day.

December 2026 checks covered 1995, 2005, 2015 and 2024. Largest annual differences were 0.142% for gold and 0.128% for FX. December 1995 had only nine paired AED observations. That estimate stays unavailable. Separate samples confirmed February 1990 INR and November 2026 INR. Coverage between samples can vary.

## Hosted service (separate deployment)

1. Create a dedicated Cloudflare KV namespace and configure its ID in wrangler.toml. Set HISTORY_START to the oldest date you intend to support (the simulator starts at 1990-01-01). Keep upstream keys out of Expo and Git. From pricing/ use `wrangler secret put GOLD_API_KEY` and deploy with Wrangler. Retire unused secrets on any prior deployment.
2. The scheduler updates spot at :15 and :45 UTC. At :15 it additionally works back one calendar year at a time or refreshes the trailing week at 01:15. A failed archive does not advance the cursor. Check logs for gaps and repeated failures. The public handler only reads KV. Configure rate limits and avoid retaining request paths or IPs in logs.
3. Check /latest, /month/2005-10 and /2024-03-14 after backfill. Confirm 404 for missing observations. Use only the HTTPS service origin in EXPO_PUBLIC_PRICING_ORIGIN and rebuild. Without a hosted origin, production builds support inventory and manual rates only.
4. Device caches recheck current quotes after 30 minutes and reject them after four days. Monthly estimates expire in one hour, daily estimates in 30 days. Saved purchases keep their original basis. Monitor provider terms, quota, cache usage and upstream timestamp freshness.

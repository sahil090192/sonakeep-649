# Pricing release gate

Leave pricing off until the provider gives written approval. A paid plan alone is insufficient.
Record approval privately and set a renewal reminder. Ask MetalpriceAPI via https://metalpriceapi.com/contact

> Can our commercial iOS app display derived valuations, serve normalized USD gold and INR/AED quotes
> through a public read-only endpoint, keep shared daily observations in KV, store purchase estimates
> with the user's items and cache quotes on devices (4 days for latest, 30 for history)?
> Please confirm termination obligations, the earliest continuous XAU/INR/AED date, UTC closing
> convention, 365-day timeframe access, billable units and plan price.

1. Verify responses for a recent close, a weekend, a pre-2009 date and the earliest supported date.
   Compare UTC dates, price direction and same-day FX against independent published observations.
   Do not enable if the license or actual records differ from this contract.
2. Create an isolated Cloudflare KV namespace using Wrangler, replace the placeholder ID and
   configure a Worker rate limit. Store METAL_KEY with `wrangler secret put METAL_KEY`.
   Retire any previous mobile key. Never log keys or request dates. Disable request logging at the edge.
3. Set HISTORY_START to verified YYYY-MM-DD coverage and RIGHTS_UNTIL to the exclusive UTC end
   of approved use. Set RIGHTS_APPROVED to yes only once cleared. Run `node --test pricing/*.test.mjs`
   from the repo root after installing Expo dependencies, then `wrangler deploy` from pricing.
4. Check /latest after the first hourly run at :15 UTC. Backfill processes up to 365 days per hour
   newest first except 01:15 UTC, which reconciles the previous seven days. Verify cursor completion
   and check missing dates against provider holidays. A missing day returns 404, never a guessed price.
   To correct older gaps reset the cursor to the last affected UTC midnight in epoch milliseconds.
5. Set EXPO_PUBLIC_PRICING_ORIGIN to the Worker HTTPS origin in local and EAS environments.
   Rebuild. Check the timestamp and compare valuations in USD, INR and AED. Test offline and revoked access.
6. Monitor Worker errors, KV reads, provider usage, last successful timestamp and archive cursor.
   31-day budget assuming one billed request per endpoint: 744 latest + 31 reconciliation + ~51 initial
   calls for 50 years. No client requests invoke the provider. Disable the trigger if usage differs.
   On revocation disable access and purge KV per agreement. Offline copies cannot be remotely recalled
   before expiry. Do not launch if immediate recall is required.

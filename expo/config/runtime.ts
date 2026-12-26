// Public service origin only. Credentials belong exclusively to the scheduler.
export function priceEndpoint(key: string) {
  const origin = process.env.EXPO_PUBLIC_PRICING_ORIGIN?.trim();
  if (!origin || !/^https:\/\/[a-z0-9.-]+\/?$/i.test(origin)) throw Error('Pricing service not configured');
  return origin.replace(/\/$/, '') + '/' + key;
}

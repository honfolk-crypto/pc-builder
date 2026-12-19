export * from './types';
export * from './compat';
export * from './fans';
export * from './presets';
export * from './caseTemplate';
export * from './pump';
export * from './colour';
export * from './power';
export * from './retired';
export * from './colourItems';

/** Format cents as a dollar string without trailing .00 when whole. */
export function formatPrice(cents: number): string {
  const dollars = cents / 100;
  return '$' + (Number.isInteger(dollars) ? String(dollars) : dollars.toFixed(2));
}
export * from './affiliate';
export * from './priceHistory';
export * from './pgridHistory';

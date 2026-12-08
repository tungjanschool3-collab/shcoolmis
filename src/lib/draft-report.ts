export function completeSum(values: readonly (number | null | undefined)[]): number | null {
  if (!values.length || values.some(value => value == null || !Number.isFinite(value))) return null;
  return (values as number[]).reduce((sum, value) => sum + value, 0);
}

export function completeAverage(values: readonly (number | null | undefined)[]): number | null {
  const total = completeSum(values);
  return total === null ? null : total / values.length;
}

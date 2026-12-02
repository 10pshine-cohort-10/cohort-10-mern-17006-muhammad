export async function catchError(
  fn: () => Promise<unknown>,
): Promise<unknown | null> {
  try {
    await fn();
  } catch (error: unknown) {
    return error;
  }
  return null;
}

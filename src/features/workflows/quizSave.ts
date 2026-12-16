import type { Result } from "../../domain/core/result";

export async function saveAndAccept<T, E>(
  save: () => Promise<Result<void, E>>,
  accept: () => Result<T, unknown>,
): Promise<boolean> {
  const saved = await save();
  if (!saved.ok) return false;
  const accepted = accept();
  return accepted.ok;
}

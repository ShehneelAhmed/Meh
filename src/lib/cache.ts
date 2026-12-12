import { revalidatePath } from "next/cache";

export function revalidateStorefrontPaths(extraPaths: string[] = []): void {
  const paths = ["/", "/shop", "/men", "/women", "/kids", "/new-arrivals", "/best-sellers", "/collections", ...extraPaths];
  for (const p of paths) {
    try {
      revalidatePath(p);
    } catch {
      // Safe no-op when executed outside Next.js request lifecycle (e.g. CLI scripts or Vitest)
    }
  }
}

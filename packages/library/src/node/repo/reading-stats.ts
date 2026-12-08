/**
 * `data/reading-stats.json`: the reading statistics pulled from KOReader (kobo/reading-stats.ts). One document per user
 * (Turso table `reading_stats`, row `kobo`). Validated with `ReadingStatsSchema`; an invalid file is an
 * `InvalidDataError`.
 */
import path from "node:path";
import { type ReadingStats, ReadingStatsSchema } from "../../shared/schema.ts";
import { InvalidDataError } from "./errors.ts";
import { formatJson, readTextIfExists, writeFileAtomic } from "./fs.ts";

export const READING_STATS_FILE = "reading-stats.json";

export function readingStatsPath(dataDir: string): string {
  return path.join(dataDir, READING_STATS_FILE);
}

/** The saved statistics, or null when nothing was pulled yet. */
export async function readReadingStats(dataDir: string): Promise<ReadingStats | null> {
  const file = readingStatsPath(dataDir);
  const text = await readTextIfExists(file);
  if (text === null) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    throw new InvalidDataError(file, `invalid JSON: ${(error as Error).message}`, [], error);
  }
  const parsed = ReadingStatsSchema.safeParse(raw);
  if (!parsed.success) throw InvalidDataError.fromZod(file, parsed.error);
  return parsed.data;
}

export async function writeReadingStats(dataDir: string, stats: ReadingStats): Promise<ReadingStats> {
  const file = readingStatsPath(dataDir);
  const parsed = ReadingStatsSchema.safeParse(stats);
  if (!parsed.success) throw InvalidDataError.fromZod(file, parsed.error);
  await writeFileAtomic(file, formatJson(parsed.data));
  return parsed.data;
}

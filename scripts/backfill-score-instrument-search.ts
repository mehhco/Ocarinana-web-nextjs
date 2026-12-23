import { createClient } from '@supabase/supabase-js';
import type { ScoreDocument } from '../lib/editor/types.ts';
import { buildInstrumentSearchMetadata } from '../lib/scores/instrument-search.ts';

const BATCH_SIZE = 200;
const dryRun = process.argv.includes('--dry-run');
const supabaseUrl =
  process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  throw new Error(
    'Missing SUPABASE_URL/NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY'
  );
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function arraysEqual(left: string[] | null | undefined, right: string[]): boolean {
  if (!Array.isArray(left) || left.length !== right.length) return false;
  return left.every((value, index) => value === right[index]);
}

async function main() {
  let offset = 0;
  let total = 0;
  let pendingUpdates = 0;
  let unchanged = 0;
  let failed = 0;

  for (;;) {
    const { data, error } = await supabase
      .from('scores')
      .select(
        'score_id, document, converted_instrument_types, instrument_search_rule_version'
      )
      .order('score_id', { ascending: true })
      .range(offset, offset + BATCH_SIZE - 1);

    if (error) {
      throw new Error(`Read scores failed: ${error.message}`);
    }
    if (!data?.length) break;

    total += data.length;

    for (const row of data) {
      const metadata = buildInstrumentSearchMetadata(
        row.document as Partial<ScoreDocument> | null
      );
      const isCurrent =
        row.instrument_search_rule_version ===
          metadata.instrument_search_rule_version &&
        arraysEqual(row.converted_instrument_types, metadata.converted_instrument_types);

      if (isCurrent) {
        unchanged += 1;
        continue;
      }

      pendingUpdates += 1;
      if (dryRun) continue;

      const { error: updateError } = await supabase
        .from('scores')
        .update(metadata)
        .eq('score_id', row.score_id);

      if (updateError) {
        failed += 1;
        console.error(`Update ${row.score_id} failed: ${updateError.message}`);
      }
    }

    offset += data.length;
    if (data.length < BATCH_SIZE) break;
  }

  console.log(
    JSON.stringify({
      dryRun,
      total,
      [dryRun ? 'wouldUpdate' : 'updated']: pendingUpdates - failed,
      unchanged,
      failed,
    })
  );

  if (failed > 0) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

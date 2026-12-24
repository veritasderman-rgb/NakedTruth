import { createHash } from 'crypto';
import { getSql } from '@/lib/db';

// Counts this attempt and says whether the key (an address, or what is sending)
// is still under its daily limit. Keyed by a hash, so the table holds no
// addresses.
export async function underMailLimit(value: string, limit: number): Promise<boolean> {
  const key = createHash('sha256').update(value).digest('hex');
  const [row] = await getSql()`
    insert into mail_throttle (key, day, count) values (${key}, current_date, 1)
    on conflict (key, day) do update set count = mail_throttle.count + 1
    returning count`;
  return row.count <= limit;
}

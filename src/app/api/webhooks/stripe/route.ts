import type Stripe from 'stripe';
import { stripe } from '@/lib/stripe';
import { getSql } from '@/lib/db';
import { countEvent } from '@/lib/events';
import { fulfil } from '@/lib/purchase';

export const dynamic = 'force-dynamic';

// Stripe webhook. Unlocks what a completed checkout paid for. The page the
// buyer returns to does the same, so this is the safety net for buyers who
// close the tab before returning. Every unlock is idempotent.
export async function POST(req: Request) {
  if (!stripe) return Response.json({ error: 'stripe_not_configured' }, { status: 503 });

  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return Response.json({ error: 'webhook_secret_missing' }, { status: 503 });

  const signature = req.headers.get('stripe-signature');
  const rawBody = await req.text();

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature ?? '', secret);
  } catch (e) {
    console.error('[webhook] signature verification failed', e);
    return Response.json({ error: 'invalid_signature' }, { status: 400 });
  }

  // Stripe retries deliveries; handle each event only once. An event counts
  // as handled only when processed_at is set, so one that failed half-way is
  // worked again. The claim keeps two deliveries from working it at once; a
  // claim left behind by a crash can be taken over after a minute.
  try {
    const claimed = await getSql()`
      insert into stripe_events (id) values (${event.id})
      on conflict (id) do update set received_at = now()
        where stripe_events.processed_at is null and stripe_events.received_at < now() - interval '1 minute'
      returning id`;
    if (claimed.length === 0) {
      const [row] = await getSql()`select processed_at from stripe_events where id = ${event.id}`;
      if (row?.processed_at) return Response.json({ received: true, duplicate: true });
      return Response.json({ error: 'in_progress' }, { status: 409 });
    }
  } catch (e) {
    console.error('[webhook] could not record event', e);
    return Response.json({ error: 'storage_failed' }, { status: 500 });
  }

  // False when something the event calls for is still owed (an unlock that
  // threw, a confirmation e-mail that did not go out): Stripe is then asked
  // to deliver the event again.
  let done = true;

  // async_payment_succeeded covers delayed payment methods, where the session
  // completes unpaid and the money arrives later.
  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
    const session = event.data.object as Stripe.Checkout.Session;
    if (session.metadata?.kind === 'tip') {
      // Tips unlock nothing; a confirmed one is counted here, once.
      if (session.payment_status === 'paid') await countEvent('tip_paid', session.metadata.locale);
    } else if (session.payment_status === 'unpaid') {
      // A delayed payment that has not arrived yet: wait for the async event.
    } else {
      // A report, a couple report or premium: unlock what was paid for.
      try {
        const result = await fulfil(session);
        if (!result) console.warn('[webhook] paid checkout session with nothing to unlock', session.id);
        else if (!result.confirmed) done = false;
      } catch (e) {
        console.error('[webhook] failed to unlock purchase', e);
        done = false;
      }
    }
  }

  if (!done) {
    // Answer with an error so Stripe delivers the event again, and release
    // the claim so that the retry need not wait for it to expire. If this
    // write fails too, the claim simply expires. Every step above is idempotent.
    await getSql()`update stripe_events set received_at = now() - interval '1 hour' where id = ${event.id} and processed_at is null`.catch((e) =>
      console.error('[webhook] could not release event', e)
    );
    return Response.json({ error: 'incomplete' }, { status: 500 });
  }

  try {
    await getSql()`update stripe_events set processed_at = now() where id = ${event.id}`;
  } catch (e) {
    // Not marked as handled: Stripe retries and the idempotent steps run again.
    console.error('[webhook] could not mark event as processed', e);
    return Response.json({ error: 'storage_failed' }, { status: 500 });
  }

  return Response.json({ received: true });
}

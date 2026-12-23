'use client';

import { useEffect, useState } from 'react';
import { MessageCircle, Share } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { track } from '@/lib/track';
import CopyLink from './CopyLink';

// Ways to send the Kinkometr invite: WhatsApp, the system share sheet where
// there is one, and copying the link.
export default function InviteLink({
  path,
  text,
  shareLabel,
  ...copy
}: {
  path: string;
  // Message sent along with the link.
  text: string;
  shareLabel: string;
  label: string;
  copiedLabel: string;
  promptLabel: string;
}) {
  const [canShare, setCanShare] = useState(false);
  useEffect(() => setCanShare(typeof navigator.share === 'function'), []);

  const url = () => `${window.location.origin}${path}`;

  const whatsApp = () => {
    track('invite_shared');
    window.open(`https://wa.me/?text=${encodeURIComponent(`${text} ${url()}`)}`, '_blank', 'noopener');
  };

  const share = async () => {
    try {
      await navigator.share({ text, url: url() });
      track('invite_shared');
    } catch {
      // share sheet dismissed
    }
  };

  return (
    <div className="space-y-2">
      <div className={canShare ? 'grid grid-cols-2 gap-2' : ''}>
        <Button type="button" variant="outline" className="h-11 w-full" onClick={whatsApp}>
          <MessageCircle className="mr-2 h-4 w-4 text-emerald-400" />
          WhatsApp
        </Button>
        {canShare && (
          <Button type="button" variant="outline" className="h-11 w-full" onClick={share}>
            <Share className="mr-2 h-4 w-4" />
            {shareLabel}
          </Button>
        )}
      </div>
      <CopyLink path={path} {...copy} />
    </div>
  );
}

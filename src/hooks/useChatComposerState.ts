import { useState } from 'react';
import { type ComposerReplyTarget } from '../components/DiscordComposer';

export function useChatComposerState() {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [replyTarget, setReplyTarget] = useState<ComposerReplyTarget | null>(null);
  const [attachedImageUrl, setAttachedImageUrl] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  return { draft, setDraft, sending, setSending, replyTarget, setReplyTarget, attachedImageUrl, setAttachedImageUrl, uploadingImage, setUploadingImage };
}

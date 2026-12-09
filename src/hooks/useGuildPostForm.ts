import { useState } from 'react';
import { type GuildBoardPost } from '../services/botApi';

export function useGuildPostForm() {
  const [postFormOpen, setPostFormOpen] = useState(false);
  const [postCategory, setPostCategory] = useState<'announcement' | 'raid' | 'event'>('announcement');
  const [postTitle, setPostTitle] = useState('');
  const [postCaption, setPostCaption] = useState('');
  const [postImageUrl, setPostImageUrl] = useState('');
  const [postImageDataUrl, setPostImageDataUrl] = useState('');
  const [postingNotice, setPostingNotice] = useState(false);
  const [deletingPostIds, setDeletingPostIds] = useState<Set<string>>(() => new Set());
  const [leaderPosts, setLeaderPosts] = useState<GuildBoardPost[]>([]);
  const [loadingLeaderPosts, setLoadingLeaderPosts] = useState(false);
  return { postFormOpen, setPostFormOpen, postCategory, setPostCategory, postTitle, setPostTitle, postCaption, setPostCaption, postImageUrl, setPostImageUrl, postImageDataUrl, setPostImageDataUrl, postingNotice, setPostingNotice, deletingPostIds, setDeletingPostIds, leaderPosts, setLeaderPosts, loadingLeaderPosts, setLoadingLeaderPosts };
}

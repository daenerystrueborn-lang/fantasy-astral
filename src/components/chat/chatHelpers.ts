export const GLOBAL_STARTERS = [
  'Anyone up for a dungeon run?',
  'Check out my latest build!',
  'GGs everyone today',
];

export const DM_STARTERS = [
  'Hey! Wanna team up for a dungeon?',
  'GGs! Ready when you are.',
];

/** Firestore wrapper errors are JSON strings; validation errors (moderation, length) are plain text. */
export function isTransportFailure(err: unknown): boolean {
  return err instanceof Error && err.message.trim().startsWith('{');
}

export const QUICK_REACTIONS = [
  { emoji: '🍅', label: 'Throw tomato' },
  { emoji: '💣', label: 'Bomb' },
  { emoji: '🤝', label: 'Handshake' },
  { emoji: '👏', label: 'Clap' },
  { emoji: '😂', label: 'Laugh' },
  { emoji: '🎉', label: 'Celebrate' },
];

export const REACTION_EMOJIS = new Set(QUICK_REACTIONS.map(({ emoji }) => emoji));

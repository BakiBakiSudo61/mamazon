import { maxPracticeBots } from '../../../shared/casinoRooms';

export interface CasinoIdentity {
  userId: string;
  name: string;
  bot?: boolean;
}

export const practiceRoomOnly = { error: 'Bot対戦は作成したプレイヤーだけが参加できます。', status: 403 } as const;

export function practiceBotCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= maxPracticeBots;
}

export function createRoomPlayers<Player>(owner: CasinoIdentity, botCount: number, createPlayer: (identity: CasinoIdentity, seat: number) => Player): Player[] {
  const bots = Array.from({ length: practiceBotCount(botCount) ? botCount : 0 }, (_, index) =>
    createPlayer({ userId: `bot:${index + 1}`, name: `Bot ${index + 1}`, bot: true }, index + 2),
  );
  return [createPlayer(owner, 1), ...bots];
}

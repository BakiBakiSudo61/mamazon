import type { BlackjackRoom } from './durable-objects/BlackjackRoom';
import type { DiceDuelRoom } from './durable-objects/DiceDuelRoom';
import type { AntiFairplayPokerRoom } from './durable-objects/AntiFairplayPokerRoom';

import type { BlindBidRoom } from './durable-objects/BlindBidRoom';

import type { PvpTable } from './durable-objects/PvpTable';

export interface Env {
  PVP_TABLES: DurableObjectNamespace<PvpTable>;
  DB: D1Database;
  SESSIONS: KVNamespace;
  CARTS: KVNamespace;
  IMAGES: R2Bucket;
  BLACKJACK_ROOMS: DurableObjectNamespace<BlackjackRoom>;
  DICE_DUEL_ROOMS: DurableObjectNamespace<DiceDuelRoom>;
  POKER_ROOMS: DurableObjectNamespace<AntiFairplayPokerRoom>;
  BLIND_BID_ROOMS: DurableObjectNamespace<BlindBidRoom>;
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  JWT_SECRET: string;
  FRONTEND_URL?: string;
  ALLOWED_ORIGINS?: string;
  COOKIE_DOMAIN?: string;
}

export interface SessionData {
  userId: string;
  email: string;
  exp: number;
}

export interface JWTPayload {
  sub: string;
  email: string;
  exp: number;
}

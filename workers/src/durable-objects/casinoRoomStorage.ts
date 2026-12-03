const roomLifetime = 2 * 60 * 60 * 1000;

interface PersistedRoom { revision: number; expiresAt: number }

export class CasinoRoomStorage<T extends PersistedRoom> {
  private readonly storage: DurableObjectStorage;

  constructor(storage: DurableObjectStorage) {
    this.storage = storage;
    storage.sql.exec('CREATE TABLE IF NOT EXISTS room (id INTEGER PRIMARY KEY, state TEXT NOT NULL)');
  }

  read(): T | null {
    const [row] = this.storage.sql.exec<{ state: string }>('SELECT state FROM room WHERE id = 1').toArray();
    return row ? JSON.parse(row.state) as T : null;
  }

  active(now: number): T | null {
    const room = this.read();
    return room && room.expiresAt > now ? room : null;
  }

  save(room: T, now: number) {
    room.revision++;
    room.expiresAt = now + roomLifetime;
    this.storage.sql.exec(
      'INSERT INTO room (id, state) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET state = excluded.state',
      JSON.stringify(room),
    );
  }

  clear() {
    this.storage.sql.exec('DELETE FROM room');
  }

  async schedule(room: T, deadline = room.expiresAt) {
    await this.storage.setAlarm(Math.min(room.expiresAt, deadline));
  }

  async cleanup() {
    const room = this.active(Date.now());
    if (room) await this.schedule(room);
    else this.clear();
  }
}

export function randomIndex(size: number): number {
  const entropy = new Uint32Array(1);
  const limit = 2 ** 32 - (2 ** 32 % size);
  do { crypto.getRandomValues(entropy); } while (entropy[0] >= limit);
  return entropy[0] % size;
}

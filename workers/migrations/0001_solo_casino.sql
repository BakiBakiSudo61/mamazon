CREATE TABLE casino_solo_rounds (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  game TEXT NOT NULL,
  started INTEGER NOT NULL,
  stake INTEGER NOT NULL CHECK (stake > 0),
  status TEXT NOT NULL CHECK (status IN ('active', 'won', 'lost')),
  data TEXT NOT NULL,
  payout INTEGER NOT NULL DEFAULT 0 CHECK (payout >= 0),
  revision INTEGER NOT NULL DEFAULT 0,
  due INTEGER
);
CREATE UNIQUE INDEX casino_solo_active ON casino_solo_rounds(user_id, game) WHERE status = 'active';
CREATE INDEX casino_solo_recent ON casino_solo_rounds(user_id, game, started DESC);
CREATE INDEX casino_solo_due ON casino_solo_rounds(due) WHERE due IS NOT NULL;

-- The stake and any instant payout move with the round in the same transaction.
CREATE TRIGGER casino_solo_start AFTER INSERT ON casino_solo_rounds BEGIN
  UPDATE users SET finance_balance = CAST(finance_balance - NEW.stake + NEW.payout AS TEXT)
    WHERE id = NEW.user_id;
END;
CREATE TRIGGER casino_solo_finish AFTER UPDATE OF status ON casino_solo_rounds
WHEN OLD.status = 'active' AND NEW.status <> 'active' AND NEW.payout > 0 BEGIN
  UPDATE users SET finance_balance = CAST(finance_balance + NEW.payout AS TEXT)
    WHERE id = NEW.user_id;
END;

-- The room retries reservations and settlement using the same match ID.
CREATE TABLE casino_pvp_entries (
  match_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id),
  fee INTEGER NOT NULL CHECK (fee >= 0),
  award INTEGER CHECK (award >= 0),
  PRIMARY KEY (match_id, user_id)
);
CREATE TRIGGER casino_pvp_reserve AFTER INSERT ON casino_pvp_entries BEGIN
  UPDATE users SET finance_balance = CAST(CAST(finance_balance AS NUMERIC) - NEW.fee AS TEXT)
    WHERE id = NEW.user_id AND CAST(finance_balance AS NUMERIC) >= NEW.fee;
  SELECT RAISE(ABORT, 'pvp_insufficient_balance') WHERE changes() <> 1;
END;
CREATE TRIGGER casino_pvp_award AFTER UPDATE OF award ON casino_pvp_entries
WHEN OLD.award IS NULL AND NEW.award > 0 BEGIN
  UPDATE users SET finance_balance = CAST(CAST(finance_balance AS NUMERIC) + NEW.award AS TEXT)
    WHERE id = NEW.user_id;
END;

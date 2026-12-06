-- ファイナンス残高の家計簿。残高を変える文は users.ledger_note に「何で動いたか」を書き、
-- このトリガーがその文と同じトランザクションで1行記録してメモを消す。
ALTER TABLE users ADD COLUMN ledger_note TEXT;

CREATE TABLE finance_ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  at INTEGER NOT NULL,
  delta REAL NOT NULL,
  balance REAL NOT NULL,
  note TEXT
);
CREATE INDEX finance_ledger_user ON finance_ledger(user_id, at);

CREATE TRIGGER finance_ledger_record AFTER UPDATE OF finance_balance ON users BEGIN
  INSERT INTO finance_ledger(user_id, at, delta, balance, note)
    SELECT NEW.id, CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER),
      CAST(NEW.finance_balance AS NUMERIC) - CAST(OLD.finance_balance AS NUMERIC),
      CAST(NEW.finance_balance AS NUMERIC), NEW.ledger_note
    WHERE CAST(NEW.finance_balance AS NUMERIC) <> CAST(OLD.finance_balance AS NUMERIC);
  UPDATE users SET ledger_note = NULL WHERE id = NEW.id AND ledger_note IS NOT NULL;
END;

-- 全員で育てるジャックポット（1行だけ）
CREATE TABLE casino_jackpot (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  pool INTEGER NOT NULL,
  winner TEXT,
  won INTEGER,
  won_at INTEGER,
  game TEXT
);
INSERT INTO casino_jackpot(id, pool) VALUES (1, 1000000);

-- 既存の残高トリガーにメモを付け、ひとり用カジノの税金は制作者（最初の管理者）へ送る
DROP TRIGGER casino_solo_start;
CREATE TRIGGER casino_solo_start AFTER INSERT ON casino_solo_rounds BEGIN
  UPDATE users SET finance_balance = CAST(finance_balance - NEW.stake + NEW.payout AS TEXT),
    ledger_note = json_object('k', 'casino', 'l', NEW.game, 't', json_extract(NEW.data, '$.tax'))
    WHERE id = NEW.user_id;
  UPDATE users SET finance_balance = CAST(CAST(finance_balance AS NUMERIC) + json_extract(NEW.data, '$.tax') AS TEXT),
    ledger_note = json_object('k', 'taxin', 'l', NEW.game)
    WHERE json_extract(NEW.data, '$.tax') > 0
      AND id = (SELECT id FROM users WHERE is_admin = 1 ORDER BY created_at, id LIMIT 1);
END;
DROP TRIGGER casino_solo_finish;
CREATE TRIGGER casino_solo_finish AFTER UPDATE OF status ON casino_solo_rounds
WHEN OLD.status = 'active' AND NEW.status <> 'active' AND NEW.payout > 0 BEGIN
  UPDATE users SET finance_balance = CAST(finance_balance + NEW.payout AS TEXT),
    ledger_note = json_object('k', 'casino', 'l', NEW.game, 't', json_extract(NEW.data, '$.tax'))
    WHERE id = NEW.user_id;
  UPDATE users SET finance_balance = CAST(CAST(finance_balance AS NUMERIC) + json_extract(NEW.data, '$.tax') AS TEXT),
    ledger_note = json_object('k', 'taxin', 'l', NEW.game)
    WHERE json_extract(NEW.data, '$.tax') > 0
      AND id = (SELECT id FROM users WHERE is_admin = 1 ORDER BY created_at, id LIMIT 1);
END;

DROP TRIGGER casino_pvp_reserve;
CREATE TRIGGER casino_pvp_reserve AFTER INSERT ON casino_pvp_entries BEGIN
  UPDATE users SET finance_balance = CAST(CAST(finance_balance AS NUMERIC) - NEW.fee AS TEXT),
    ledger_note = json_object('k', 'pvp', 'l', '参加費')
    WHERE id = NEW.user_id AND CAST(finance_balance AS NUMERIC) >= NEW.fee;
  SELECT RAISE(ABORT, 'pvp_insufficient_balance') WHERE changes() <> 1;
END;
DROP TRIGGER casino_pvp_award;
CREATE TRIGGER casino_pvp_award AFTER UPDATE OF award ON casino_pvp_entries
WHEN OLD.award IS NULL AND NEW.award > 0 BEGIN
  UPDATE users SET finance_balance = CAST(CAST(finance_balance AS NUMERIC) + NEW.award AS TEXT),
    ledger_note = json_object('k', 'pvp', 'l', CASE WHEN NEW.award > NEW.fee THEN '賞金' ELSE '払い戻し' END)
    WHERE id = NEW.user_id;
END;

DROP TRIGGER IF EXISTS scratch_finance_debit;
CREATE TRIGGER scratch_finance_debit AFTER UPDATE ON scratch_accounts
WHEN NEW.debit_from IS NOT NULL
BEGIN
  UPDATE users SET finance_balance = NEW.debit_to,
    ledger_note = json_object('k', 'scratch', 'l',
      CASE WHEN CAST(NEW.debit_to AS NUMERIC) < CAST(NEW.debit_from AS NUMERIC) THEN 'Gに交換' ELSE 'Gを換金' END)
    WHERE id = NEW.user_id AND finance_balance = NEW.debit_from;
  SELECT RAISE(ABORT, 'scratch_balance_changed') WHERE changes() <> 1;
END;

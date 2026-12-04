CREATE TABLE IF NOT EXISTS scratch_accounts (
  user_id TEXT PRIMARY KEY REFERENCES users(id),
  game TEXT NOT NULL,
  vouchers TEXT NOT NULL DEFAULT '[false,false,false,false,false]',
  revision INTEGER NOT NULL DEFAULT 0,
  debit_from TEXT,
  debit_to TEXT,
  redeemed_product TEXT
);

-- Both the debit and the order are part of the same statement as the game save.
CREATE TRIGGER IF NOT EXISTS scratch_finance_debit AFTER UPDATE ON scratch_accounts
WHEN NEW.debit_from IS NOT NULL
BEGIN
  UPDATE users SET finance_balance = NEW.debit_to
    WHERE id = NEW.user_id AND finance_balance = NEW.debit_from;
  SELECT RAISE(ABORT, 'scratch_balance_changed') WHERE changes() <> 1;
END;

CREATE TRIGGER IF NOT EXISTS scratch_issue_order AFTER UPDATE ON scratch_accounts
WHEN NEW.redeemed_product IS NOT NULL
BEGIN
  INSERT INTO orders (id,buyer_user_id,total_amount,payment_method,shipping_addr,status)
    VALUES ('SCR-' || NEW.user_id || '-' || NEW.revision, NEW.user_id,'0','scratch_ticket','{}','delivered');
  INSERT INTO order_items (id,order_id,product_id,quantity,unit_price)
    VALUES ('SCR-' || NEW.user_id || '-' || NEW.revision,'SCR-' || NEW.user_id || '-' || NEW.revision,NEW.redeemed_product,1,'0');
END;

CREATE TRIGGER IF NOT EXISTS scratch_return_ticket AFTER UPDATE OF status ON orders
WHEN NEW.payment_method='scratch_ticket' AND NEW.status='returned' AND OLD.status='delivered'
BEGIN
  UPDATE scratch_accounts SET vouchers=json_set(vouchers,
    '$[' || (SELECT CAST(substr(product_id,-1) AS INTEGER)-1 FROM order_items WHERE order_id=NEW.id LIMIT 1) || ']',json('true')),
    revision=revision+1, debit_from=NULL, debit_to=NULL, redeemed_product=NULL WHERE user_id=NEW.buyer_user_id;
END;

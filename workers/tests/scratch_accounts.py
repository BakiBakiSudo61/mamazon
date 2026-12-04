"""Run with python3 workers/tests/scratch_accounts.py."""
import sqlite3
import unittest
from pathlib import Path

SQL = Path(__file__).resolve().parents[1] / "src/db"


class ScratchSettlement(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.addCleanup(self.db.close)
        self.db.execute("PRAGMA foreign_keys=ON")
        for name in ["schema", "migrate_made_to_order", "seed",
                     "migrate_scratch_machines", "migrate_scratch_accounts"]:
            self.db.executescript((SQL / (name + ".sql")).read_text())
        self.db.execute("INSERT INTO users(id,email,display_name,finance_balance) VALUES ('u','a@b','u','100.75')")
        self.db.execute("INSERT INTO scratch_accounts(user_id,game) VALUES ('u','{}')")

    def test_charge_is_atomic_and_revision_is_single_use(self):
        charge = """UPDATE scratch_accounts SET game='{"money":1}', revision=1,
            debit_from=?,debit_to='0.75' WHERE user_id='u' AND revision=0"""
        with self.assertRaisesRegex(sqlite3.IntegrityError, "scratch_balance_changed"):
            self.db.execute(charge, ("200",))
        self.assertEqual(self.db.execute("SELECT game,revision FROM scratch_accounts").fetchone(), ("{}", 0))
        self.assertEqual(self.db.execute(charge, ("100.75",)).rowcount, 1)
        self.assertEqual(self.db.execute(charge, ("100.75",)).rowcount, 0)
        self.assertEqual(self.db.execute("SELECT finance_balance FROM users WHERE id='u'").fetchone()[0], "0.75")

    def test_return_restores_one_voucher_with_no_cash(self):
        self.db.execute("""UPDATE scratch_accounts SET redeemed_product='scratch-auto-lane-2', revision=1""")
        self.assertEqual(self.db.execute("SELECT payment_method,total_amount FROM orders").fetchone(), ("scratch_ticket", "0"))
        self.assertEqual(self.db.execute("SELECT product_id FROM order_items").fetchone()[0], "scratch-auto-lane-2")
        for _ in range(2):
            self.db.execute("UPDATE orders SET status='returned'")
        self.assertEqual(self.db.execute("SELECT revision,vouchers FROM scratch_accounts").fetchone(),
                         (2, "[false,true,false,false,false]"))


if __name__ == "__main__":
    unittest.main()

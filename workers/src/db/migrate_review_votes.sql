-- レビューの「役に立った」投票（1人1票）
CREATE TABLE IF NOT EXISTS review_votes (
  review_id  TEXT NOT NULL REFERENCES reviews(id),
  user_id    TEXT NOT NULL REFERENCES users(id),
  created_at TEXT DEFAULT (datetime('now')),
  PRIMARY KEY (review_id, user_id)
);

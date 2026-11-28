DELETE FROM ledger_accounts account
WHERE account.code = 'REFUNDS_PAYABLE'
  AND NOT EXISTS (
      SELECT 1 FROM ledger_entries entry WHERE entry.ledger_account_id = account.id
  );

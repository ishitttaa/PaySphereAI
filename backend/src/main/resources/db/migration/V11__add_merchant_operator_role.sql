INSERT INTO roles (name, description)
VALUES ('MERCHANT_OPERATOR', 'Read-only access to orders, payments, refunds, ledger and reports for own merchant')
ON CONFLICT (name) DO NOTHING;

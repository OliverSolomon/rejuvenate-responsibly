-- A mobile number on a dashboard account, so someone who signs in to their own
-- client dashboard with that number (or the account's email) is offered the
-- way across to the admin side. Additive and safe to run twice. The number is
-- kept as typed; matching reduces both sides to digits.
alter table rmi_admins
  add column if not exists phone text not null default '';

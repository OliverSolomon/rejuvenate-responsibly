-- A mobile number on the assessment, so a respondent can sign in to their own
-- dashboard with a one-time code sent to an email address or a phone number.
-- Additive and safe to run twice.
alter table public.rmi_assessments
  add column if not exists phone text not null default '';

create index if not exists rmi_assessments_email_idx on public.rmi_assessments (lower(email));
create index if not exists rmi_assessments_phone_idx on public.rmi_assessments (phone) where phone <> '';

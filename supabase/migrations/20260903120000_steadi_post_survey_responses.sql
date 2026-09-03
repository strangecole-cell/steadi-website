-- ============================================================
-- Steadi 30-Day Follow-Up Survey
-- Table: public.steadi_post_survey_responses
--
-- One row per submitted survey. Anonymous: no name, email, phone,
-- address, IP, device or account identifier is stored.
--
-- Security model: the public survey page inserts directly from the
-- browser using the project's publishable (anon) key. Row Level
-- Security allows INSERT only. The public roles get no SELECT,
-- UPDATE or DELETE, so a survey visitor can never read, change or
-- remove anyone's responses.
--
-- Run this once in the Supabase SQL editor (or via `supabase db push`).
-- ============================================================

create table if not exists public.steadi_post_survey_responses (
  id                              uuid primary key default gen_random_uuid(),
  submitted_at                    timestamptz not null default now(),
  survey_version                  text        not null default '30_day_follow_up_v1',
  completed_full_survey           boolean     not null,

  -- Preliminary usage question (always answered)
  q0_product_usage                text        not null
    check (q0_product_usage in (
      'did_not_take','few_capsules','few_to_half','more_than_half','finished_bottle'
    )),

  -- Questions 1-10. All nullable: a respondent who chose
  -- "I didn't take any" legitimately has no answers here.
  q1_menopause_stage              text
    check (q1_menopause_stage in (
      'perimenopause','menopause_postmenopause','surgical_menopause','not_sure','other'
    )),

  q2_overall_satisfaction         text
    check (q2_overall_satisfaction in (
      'very_dissatisfied','dissatisfied','neutral','satisfied','very_satisfied'
    )),

  q3_appetite_cravings            text
    check (q3_appetite_cravings in (
      'noticeably_worse','slightly_worse','no_difference','slightly_better','noticeably_better','not_applicable'
    )),
  q3_weight_management            text
    check (q3_weight_management in (
      'noticeably_worse','slightly_worse','no_difference','slightly_better','noticeably_better','not_applicable'
    )),
  q3_hot_flashes_night_sweats     text
    check (q3_hot_flashes_night_sweats in (
      'noticeably_worse','slightly_worse','no_difference','slightly_better','noticeably_better','not_applicable'
    )),
  q3_mood_emotional_steadiness    text
    check (q3_mood_emotional_steadiness in (
      'noticeably_worse','slightly_worse','no_difference','slightly_better','noticeably_better','not_applicable'
    )),
  q3_brain_fog_mental_clarity     text
    check (q3_brain_fog_mental_clarity in (
      'noticeably_worse','slightly_worse','no_difference','slightly_better','noticeably_better','not_applicable'
    )),
  q3_sleep                        text
    check (q3_sleep in (
      'noticeably_worse','slightly_worse','no_difference','slightly_better','noticeably_better','not_applicable'
    )),

  q4_most_meaningful_improvement  text
    check (q4_most_meaningful_improvement in (
      'appetite_cravings','weight_management','hot_flashes_night_sweats','mood',
      'brain_fog_mental_clarity','sleep','something_else','no_meaningful_improvement'
    )),

  q5_biggest_change               text,

  q6_repurchase_likelihood        text
    check (q6_repurchase_likelihood in (
      'definitely_would_not','probably_would_not','not_sure','probably_would','definitely_would'
    )),

  q7_repurchase_reason            text,
  q8_friend_description           text,
  q9_negative_feedback            text,
  q10_one_thing_known_for         text
);

comment on table public.steadi_post_survey_responses is
  'Anonymous 30-day follow-up survey responses from early Steadi testers. One row per submission. No personal identifiers.';

-- ------------------------------------------------------------
-- Row Level Security: public may INSERT, nothing else.
-- ------------------------------------------------------------

alter table public.steadi_post_survey_responses enable row level security;

drop policy if exists "Public survey can insert responses"
  on public.steadi_post_survey_responses;

create policy "Public survey can insert responses"
  on public.steadi_post_survey_responses
  for insert
  to anon, authenticated
  with check (true);

-- Explicitly remove read/modify privileges from the public roles.
revoke all on public.steadi_post_survey_responses from anon, authenticated;
grant insert on public.steadi_post_survey_responses to anon, authenticated;

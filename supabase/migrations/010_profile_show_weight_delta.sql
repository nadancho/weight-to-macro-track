-- Add show_weight_delta preference to profiles
-- Controls the day-over-day weight change indicator on the log screen.
-- true = show the indicator (default, preserves existing behavior), false = hide it
ALTER TABLE profiles ADD COLUMN show_weight_delta boolean NOT NULL DEFAULT true;

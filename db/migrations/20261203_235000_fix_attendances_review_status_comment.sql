-- The column comment said "1 Accepted"; the enum (ReviewStatusTypeEnum) value is APPROVED. Documentation only.

COMMENT ON COLUMN public.attendances.review_status IS 'Estado de la revisión del supervisor. Enum: 0 PENDING, 1 APPROVED, 2 REJECTED.';

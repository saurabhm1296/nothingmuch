DROP POLICY IF EXISTS "Anyone authenticated can look up class by code" ON public.classes;

ALTER TABLE public.classes ADD COLUMN IF NOT EXISTS mock_student_count integer;
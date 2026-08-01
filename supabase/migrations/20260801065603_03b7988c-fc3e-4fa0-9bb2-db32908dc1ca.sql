ALTER TABLE public.attendance_sessions ADD COLUMN IF NOT EXISTS title text NOT NULL DEFAULT '';

CREATE POLICY "Teacher marks attendance" ON public.attendance_records
FOR INSERT TO authenticated
WITH CHECK (EXISTS (
  SELECT 1 FROM public.attendance_sessions s
  JOIN public.classes c ON c.id = s.class_id
  WHERE s.id = attendance_records.session_id AND c.teacher_id = auth.uid()
));

CREATE POLICY "Teacher unmarks attendance" ON public.attendance_records
FOR DELETE TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.attendance_sessions s
  JOIN public.classes c ON c.id = s.class_id
  WHERE s.id = attendance_records.session_id AND c.teacher_id = auth.uid()
));
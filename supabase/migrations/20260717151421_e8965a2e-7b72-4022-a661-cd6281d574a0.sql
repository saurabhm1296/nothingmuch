
CREATE OR REPLACE FUNCTION public.is_class_teacher(_class_id uuid, _user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.classes WHERE id = _class_id AND teacher_id = _user_id)
$$;

CREATE OR REPLACE FUNCTION public.is_class_member(_class_id uuid, _user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.class_members WHERE class_id = _class_id AND student_id = _user_id)
$$;

DROP POLICY IF EXISTS "Members view classes" ON public.classes;
DROP POLICY IF EXISTS "Teacher view class members" ON public.class_members;

CREATE POLICY "Members view classes" ON public.classes
FOR SELECT TO authenticated
USING (public.is_class_member(id, auth.uid()));

CREATE POLICY "Anyone authenticated can look up class by code" ON public.classes
FOR SELECT TO authenticated
USING (true);

DROP POLICY IF EXISTS "Members view classes" ON public.classes;

CREATE POLICY "View classes" ON public.classes
FOR SELECT TO authenticated
USING (auth.uid() = teacher_id OR public.is_class_member(id, auth.uid()));

CREATE POLICY "Teacher view class members" ON public.class_members
FOR SELECT TO authenticated
USING (public.is_class_teacher(class_id, auth.uid()));

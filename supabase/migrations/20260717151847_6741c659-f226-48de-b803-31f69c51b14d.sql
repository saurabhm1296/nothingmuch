
CREATE OR REPLACE FUNCTION public.join_class_by_code(_code text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_class_id uuid;
  v_user uuid := auth.uid();
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT id INTO v_class_id FROM public.classes WHERE code = upper(_code);
  IF v_class_id IS NULL THEN
    RAISE EXCEPTION 'Class not found';
  END IF;

  INSERT INTO public.class_members (class_id, student_id)
  VALUES (v_class_id, v_user)
  ON CONFLICT DO NOTHING;

  RETURN v_class_id;
END;
$$;

REVOKE ALL ON FUNCTION public.join_class_by_code(text) FROM public;
GRANT EXECUTE ON FUNCTION public.join_class_by_code(text) TO authenticated;

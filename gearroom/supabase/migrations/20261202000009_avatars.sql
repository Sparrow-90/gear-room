-- Gear Room (stage 3e): profile photos and profile RPCs.
-- Private Storage bucket `avatars`; objects live at `{user_id}/{uuid}.{webp|jpg}`. Everyone writes only into their own
-- folder; the owner and members of the owner's current organisation can read. Access follows current membership, so a
-- removed member loses access to the former team's photos (and the team to theirs) immediately.

-- 1. Profile column
alter table public.profiles add column avatar_path text;

-- 2. Bucket
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 1048576, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

-- 3. Helper for the read policy: workspace of the person whose folder this is. The folder name is compared as text,
--    never cast to uuid, so a malformed folder cannot make reads raise. SECURITY DEFINER: memberships is RLS-scoped.
create function public.avatar_owner_workspace_id(p_folder text) returns uuid
language sql stable security definer set search_path = '' as $$
  select workspace_id from public.memberships where user_id::text = p_folder
$$;
revoke all on function public.avatar_owner_workspace_id(text) from public, anon;
grant execute on function public.avatar_owner_workspace_id(text) to authenticated;

-- 4. RLS on storage.objects (avatars only; anon gets no policy, so no access)
create policy avatars_select on storage.objects for select to authenticated
  using (bucket_id = 'avatars'
         and ((storage.foldername(name))[1] = auth.uid()::text
              or public.avatar_owner_workspace_id((storage.foldername(name))[1]) = public.current_workspace_id()));
create policy avatars_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy avatars_update on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy avatars_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- 5. RPCs (authenticated has SELECT only on profiles)
create function public.set_avatar(p_path text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if p_path is not null and (
       not coalesce(starts_with(p_path, v_uid::text || '/'), false)
       or length(p_path) <= length(v_uid::text) + 1
       or position('..' in p_path) > 0) then
    return jsonb_build_object('ok', false, 'error', 'INVALID_INPUT');
  end if;
  update public.profiles set avatar_path = p_path where id = v_uid;
  return jsonb_build_object('ok', true);
end $$;

create function public.update_profile(p_display_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_name text := btrim(p_display_name);
begin
  if v_name is null or v_name = '' then return jsonb_build_object('ok', false, 'error', 'EMPTY_NAME'); end if;
  if char_length(v_name) > 60 then return jsonb_build_object('ok', false, 'error', 'INVALID_INPUT'); end if;
  update public.profiles set display_name = v_name where id = v_uid;
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.set_avatar(text), public.update_profile(text) from public, anon;
grant execute on function public.set_avatar(text), public.update_profile(text) to authenticated;

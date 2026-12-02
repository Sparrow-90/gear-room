-- Gear Room (stage 3e): 90s avatar preset per person + profile RPCs. No direct UPDATE on profiles for clients;
-- both RPCs only ever touch the caller's own row (auth.uid()), there is no id parameter.

alter table public.profiles add column avatar_key text null
  constraint profiles_avatar_key_check check (avatar_key in ('op90', 'sound90', 'dir90', 'prod90', 'edit90'));

create function public.set_avatar(p_key text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if p_key is not null and p_key not in ('op90', 'sound90', 'dir90', 'prod90', 'edit90') then
    return jsonb_build_object('ok', false, 'error', 'INVALID_INPUT');
  end if;
  update public.profiles set avatar_key = p_key where id = auth.uid();
  return jsonb_build_object('ok', true);
end $$;

create function public.update_profile(p_display_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_name text := regexp_replace(coalesce(p_display_name, ''), '^\s+|\s+$', '', 'g');
begin
  if v_name = '' then return jsonb_build_object('ok', false, 'error', 'EMPTY_NAME'); end if;
  if char_length(v_name) > 60 then return jsonb_build_object('ok', false, 'error', 'INVALID_INPUT'); end if;
  update public.profiles set display_name = v_name where id = auth.uid();
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.set_avatar(text), public.update_profile(text) from public, anon;
grant execute on function public.set_avatar(text), public.update_profile(text) to authenticated;

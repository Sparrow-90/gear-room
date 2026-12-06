-- Gear Room (P5): ten more 90s avatar keys and an optional position (Stanowisko) per person.
-- Existing avatar keys stay valid, so every earlier choice survives. Own row only (auth.uid()), no id parameter.

alter table public.profiles drop constraint profiles_avatar_key_check;
alter table public.profiles add constraint profiles_avatar_key_check check (avatar_key in (
  'op90', 'sound90', 'dir90', 'prod90', 'edit90',
  'bald90', 'curly90', 'beanie90', 'spiky90', 'headset90',
  'pony90', 'locks90', 'bob90', 'buns90', 'cap90'));

alter table public.profiles add column position text null
  constraint profiles_position_check check (position is null or (char_length(position) between 1 and 40));

create or replace function public.set_avatar(p_key text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if p_key is not null and p_key not in (
    'op90', 'sound90', 'dir90', 'prod90', 'edit90',
    'bald90', 'curly90', 'beanie90', 'spiky90', 'headset90',
    'pony90', 'locks90', 'bob90', 'buns90', 'cap90') then
    return jsonb_build_object('ok', false, 'error', 'INVALID_INPUT');
  end if;
  update public.profiles set avatar_key = p_key where id = auth.uid();
  return jsonb_build_object('ok', true);
end $$;

-- Trims ASCII whitespace (same class as update_profile / set_loan_note); blank or null clears the position.
-- char_length counts code points, like the domain's [...s].length.
create function public.set_position(p_position text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_pos text := nullif(regexp_replace(coalesce(p_position, ''), '^[ \t\n\r\f\v]+|[ \t\n\r\f\v]+$', '', 'g'), '');
begin
  if char_length(v_pos) > 40 then return jsonb_build_object('ok', false, 'error', 'INVALID_INPUT'); end if;
  update public.profiles set position = v_pos where id = auth.uid();
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.set_position(text) from public, anon;
grant execute on function public.set_position(text) to authenticated;

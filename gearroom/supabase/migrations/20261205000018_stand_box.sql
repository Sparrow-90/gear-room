-- P3d: floor stand box ('stand_box', slots of mount 'stand') and stand-aware category mounts.
-- Mirrors gearroom/src/domain/fixtureTypes.ts (FIXTURE_TYPES.stand_box, not wall-mounted) and mounts.ts (CATEGORY_MOUNTS).
-- NOTE: category_mounts below and CATEGORY_MOUNTS change together.
-- Only category_mounts changes among the functions: create_asset, update_asset and return_asset go through
-- slot_accepts -> category_mounts, and save_layout reads fixture_types and applies NOT_ON_WALL only to hanger and
-- pegboard, so the floor box is accepted anywhere in the room. Slot check order is unchanged:
-- UNKNOWN_SLOT → SLOT_MOUNT_MISMATCH → SLOT_OCCUPIED.
-- Existing rows: tripods already sitting on shelves are left as they are (they stay valid until moved or edited).

alter table public.fixture_types drop constraint fixture_types_mount_check;
alter table public.fixture_types add constraint fixture_types_mount_check check (mount in ('shelf', 'hook', 'peg', 'stand'));
insert into public.fixture_types (type, width, depth, height, levels, slots_per_level, mount) values
  ('stand_box', 1.0, 0.5, 0.8, 2, 4, 'stand');

alter table public.fixtures drop constraint fixtures_type_check;
alter table public.fixtures add constraint fixtures_type_check check (type in ('shelf', 'cabinet', 'table', 'case', 'hanger', 'pegboard', 'stand_box'));

-- CATEGORY_MOUNTS: tripod stands in a box; light_stand hangs from a hook or stands in a box; headphones and cable rest
-- on a shelf or hang from a peg; the rest is shelf only.
create or replace function public.category_mounts(p_category text) returns text[]
language sql immutable set search_path = '' as $$
  select case
    when p_category = 'tripod' then array['stand']
    when p_category = 'light_stand' then array['hook', 'stand']
    when p_category in ('headphones', 'cable') then array['shelf', 'peg']
    else array['shelf']
  end
$$;

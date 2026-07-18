
begin;

alter table public.profiles
  add column if not exists team_group text,
  add column if not exists display_order integer not null default 999;

update public.profiles
set team_group = case
  when display_name in ('Azuar Fahmi', 'Mia', 'Candice', 'Jeff') then 'executive'
  when display_name in ('Kyo', 'Xion', 'Blanc', 'Arian') then 'engineering'
  when display_name in ('Reo', 'Ilica', 'Haikal', 'Love') then 'research'
  when display_name in ('Kamal', 'Farah') then 'design'
  when display_name in ('Mario', 'Zack', 'Syakila') then 'marketing'
  else coalesce(team_group, 'other')
end
where team_group is null;

update public.profiles
set display_order = case display_name
  when 'Azuar Fahmi' then 1
  when 'Mia' then 2
  when 'Candice' then 3
  when 'Jeff' then 4
  when 'Kyo' then 5
  when 'Xion' then 6
  when 'Blanc' then 7
  when 'Arian' then 8
  when 'Reo' then 9
  when 'Ilica' then 10
  when 'Haikal' then 11
  when 'Love' then 12
  when 'Kamal' then 13
  when 'Farah' then 14
  when 'Mario' then 15
  when 'Zack' then 16
  when 'Syakila' then 17
  else display_order
end;

alter table public.profiles
  drop constraint if exists profiles_team_group_check;

alter table public.profiles
  add constraint profiles_team_group_check
  check (team_group in ('executive', 'engineering', 'research', 'design', 'marketing', 'other'));

commit;

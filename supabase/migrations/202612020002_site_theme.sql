-- One public theme, editable only by verified operators.
create table public.site_settings (
  id boolean primary key default true check (id),
  primary_color text not null default '#1a53ff' check (primary_color ~ '^#[0-9a-f]{6}$')
);
insert into public.site_settings (id) values (true);
alter table public.site_settings enable row level security;
revoke all on public.site_settings from anon, authenticated;
grant select on public.site_settings to anon, authenticated;
create policy site_theme_read on public.site_settings for select to anon, authenticated using (true);

create function public.admin_set_site_color(p_color text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.operators where user_id = public.current_user_id()) then
    raise exception '운영자 권한이 필요합니다.';
  end if;
  if p_color is null or p_color !~ '^#[0-9a-f]{6}$' then
    raise exception '올바른 HEX 색상을 입력해 주세요.';
  end if;
  update public.site_settings set primary_color = p_color where id = true;
  return p_color;
end $$;
revoke all on function public.admin_set_site_color(text) from public, anon;
grant execute on function public.admin_set_site_color(text) to authenticated;

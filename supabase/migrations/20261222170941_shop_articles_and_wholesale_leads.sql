create table public.blog_posts(
 id uuid primary key default gen_random_uuid(),
 title text not null check(char_length(trim(title)) between 1 and 160),
 slug text not null unique check(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug)<=120),
 excerpt text not null default '' check(length(excerpt)<=320),
 author text not null default 'Masto Artisan Roastery',
 body text not null default '' check(length(body)<=60000),
 cover text not null default '' check(cover='' or cover ~ '^https://'),
 alt text not null default '',
 related text not null default '' check(related='' or related in ('/shop','/wholesale') or related ~ '^/product/[a-z0-9-]+$'),
 published boolean not null default false,
 published_at timestamptz,
 updated_at timestamptz not null default now(),
 check(not published or (trim(body)<>'' and trim(author)<>'' and trim(excerpt)<>'' and (cover='' or trim(alt)<>'')))
);
alter table public.blog_posts enable row level security;
revoke all on public.blog_posts from public,anon,authenticated;
grant select on public.blog_posts to anon,authenticated;
grant insert,update on public.blog_posts to authenticated;
create policy articles_live on public.blog_posts for select to anon,authenticated using(published);
create policy articles_admin on public.blog_posts for all to authenticated using(public.has_role(auth.uid(),'admin')) with check(public.has_role(auth.uid(),'admin'));
create table store_private.post_routes(slug text primary key, post_id uuid not null references public.blog_posts(id) on delete cascade);
revoke all on store_private.post_routes from public,anon,authenticated;
create function store_private.stamp_post() returns trigger language plpgsql security definer set search_path='' as $$
begin
 new.updated_at:=clock_timestamp();
 new.published_at:=case when tg_op='UPDATE' then old.published_at end;
 if new.published and new.published_at is null then new.published_at:=new.updated_at; end if;
 if exists(select from store_private.post_routes where slug=new.slug and post_id<>new.id) then raise exception 'This address belongs to another article'; end if;
 return new;
end $$;
create trigger stamp_blog before insert or update on public.blog_posts for each row execute function store_private.stamp_post();
create function store_private.remember_post() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.published then
 insert into store_private.post_routes values(new.slug,new.id) on conflict(slug) do nothing;
 if not exists(select from store_private.post_routes where slug=new.slug and post_id=new.id) then raise exception 'Address already used'; end if;
 end if;
 return new;
end $$;
create trigger remember_blog after insert or update on public.blog_posts for each row execute function store_private.remember_post();
create function public.live_article_slug(old_slug text) returns text language sql stable security definer set search_path='' as $$
 select p.slug from store_private.post_routes r join public.blog_posts p on p.id=r.post_id where r.slug=old_slug and p.published
$$;
revoke all on function public.live_article_slug(text) from public;
grant execute on function public.live_article_slug(text) to anon,authenticated;

alter table public.wholesale_inquiries
 add column location text check(length(location)<=120),
 add column business_type text check(length(business_type)<=50),
 add column preferred_contact text check(preferred_contact in ('Phone','WhatsApp')),
 add column request_kind text check(request_kind in ('Sample','Pricing','Sample and pricing')),
 add column stage text not null default 'Inquiry' check(stage in ('Inquiry','Sample','Tasting','Quote','First order','Repeat order')),
 add column first_contact_at timestamptz,
 add column lead_id uuid;
update public.wholesale_inquiries set lead_id=id;
alter table public.wholesale_inquiries alter column lead_id set not null;
create index inquiry_lead on public.wholesale_inquiries(lead_id);
create function store_private.assign_inquiry() returns trigger language plpgsql security definer set search_path='' as $$
declare key_name text; place text;
begin
 if tg_op='INSERT' then
 new.id:=gen_random_uuid(); new.created_at:=clock_timestamp();
 new.owner_name:=null; new.follow_up:=null; new.outcome:=null; new.stage:='Inquiry'; new.first_contact_at:=null;
 new.sample_status:=case when new.request_kind in ('Sample','Sample and pricing') then 'Requested' else 'Not requested' end;
 key_name:=lower(regexp_replace(trim(new.business),'[[:space:]]+',' ','g'));
 place:=lower(trim(coalesce(new.location,'')));
 if key_name='' or length(new.business)>120 then raise exception 'Business name required'; end if;
 perform pg_advisory_xact_lock(hashtext(key_name),hashtext(place));
 select i.lead_id into new.lead_id from public.wholesale_inquiries i
 where lower(regexp_replace(trim(i.business),'[[:space:]]+',' ','g'))=key_name
 and lower(trim(coalesce(i.location,'')))=place
 and (place<>'' or i.phone=new.phone) order by i.created_at limit 1;
 new.lead_id:=coalesce(new.lead_id,new.id);
 else
 new.lead_id:=old.lead_id;
 new.first_contact_at:=case when old.first_contact_at is null and new.status='contacted' then now() else old.first_contact_at end;
 end if;
 return new;
end $$;
create trigger assign_inquiry before insert or update on public.wholesale_inquiries for each row execute function store_private.assign_inquiry();
grant insert(location,business_type,preferred_contact,request_kind) on public.wholesale_inquiries to anon,authenticated;
revoke all on public.wholesale_inquiries from anon;
grant insert(name,business,phone,monthly_demand,notes,location,business_type,preferred_contact,request_kind) on public.wholesale_inquiries to anon;
grant select,update(stage) on public.wholesale_inquiries to authenticated;
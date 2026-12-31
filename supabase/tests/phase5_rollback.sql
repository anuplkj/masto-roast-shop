-- Test database with an existing shop admin. No writes survive.
begin;
do $$
declare staff uuid:=(select user_id from public.user_roles where role='admin' limit 1);
 key_name text:='Sample cafe '||gen_random_uuid()::text; k uuid; post_id uuid; path text:='test-'||gen_random_uuid()::text; r jsonb; base jsonb;
begin
 perform set_config('request.jwt.claim.sub',staff::text,true);
 execute 'set local role authenticated';
 base:=public.shop_report(30);
 insert into public.blog_posts(title,body,author,slug,excerpt,published) values('Rollback','Sample','Masto',path,'Sample',false) returning id into post_id;
 perform set_config('request.jwt.claim.sub','',true);
 execute 'set local role anon';
 if exists(select from public.blog_posts where id=post_id) then raise exception 'draft exposed'; end if;
 begin perform public.shop_report(30);raise exception 'report exposed';exception when insufficient_privilege then null;end;
 perform public.shop_event('view');perform public.shop_event('add');perform public.shop_event('checkout');
 for j in 1..2 loop
 insert into public.wholesale_inquiries(name,business,phone,monthly_demand,location,business_type,preferred_contact,request_kind) values ('Test user',key_name,'0000000000','10 kg','Test location','Café','Phone','Sample');
 end loop;
 execute 'reset role';
 perform set_config('request.jwt.claim.sub',staff::text,true);
 execute 'set local role authenticated';
 select id into strict k from public.wholesale_inquiries where business=key_name and id=lead_id;
 if (select count(*) from public.wholesale_inquiries where lead_id=k)<>2 then raise exception 'grouping';end if;
 update public.wholesale_inquiries set status='contacted',stage='Repeat order',recurring_kg=12.5,follow_up=current_date-1 where id=k;
 update public.blog_posts set published=true where id=post_id;
 r:=public.shop_report(30);
 if (r#>>'{business,recurring}')::numeric<>(base#>>'{business,recurring}')::numeric+12.5 or (r#>>'{business,converted}')::int<>(base#>>'{business,converted}')::int+1 or (r#>>'{activity,adds}')::int<>(base#>>'{activity,adds}')::int+1 then raise exception 'metrics';end if;
 perform set_config('request.jwt.claim.sub','',true);
 execute 'set local role anon';
 if not exists(select from public.blog_posts where id=post_id) then raise exception 'publish failed';end if;
 perform set_config('request.jwt.claim.sub',staff::text,true);
 execute 'set local role authenticated';
 update public.blog_posts set slug=path||'-new' where id=post_id;
 if public.live_article_slug(path) is distinct from path||'-new' then raise exception 'redirect'; end if;
 update public.blog_posts set published=false where id=post_id;
 perform set_config('request.jwt.claim.sub','',true);
 execute 'set local role anon';
 if public.live_article_slug(path) is not null or exists(select from public.blog_posts where id=post_id) then raise exception 'unpublished visible';end if;
end $$;
select 'passed' result;rollback;

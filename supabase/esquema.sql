-- TemploWeb · Esquema de Supabase (Postgres)
-- Ejecutar completo en el SQL Editor del proyecto Supabase.
-- Seguridad: todo el acceso pasa por RLS. La clave anonima solo puede
-- hacer lo que estas politicas permiten.

create extension if not exists pgcrypto;

-- ============================================================ perfiles
create table if not exists public.perfiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nombre text not null default '',
  es_admin boolean not null default false,
  creado timestamptz not null default now(),
  codigo text unique,
  foto_url text
);

create or replace function public.crear_perfil()
returns trigger language plpgsql security definer set search_path = public as $$
declare cod text; intentos int := 0;
begin
  loop
    select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random()*31)::int, 1), '') into cod from generate_series(1,6);
    exit when not exists (select 1 from public.perfiles where codigo = cod);
    intentos := intentos + 1;
    if intentos > 20 then cod := null; exit; end if;
  end loop;
  insert into public.perfiles (id, nombre, codigo)
  values (new.id, coalesce(nullif(new.raw_user_meta_data ->> 'nombre', ''), new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)), cod)
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists al_crear_usuario on auth.users;
create trigger al_crear_usuario
  after insert on auth.users
  for each row execute function public.crear_perfil();

-- ============================================================ sitios (el tenant)
create table if not exists public.sitios (
  id uuid primary key default gen_random_uuid(),
  dueno_id uuid not null unique references public.perfiles (id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9-]{3,40}$'),
  nombre text not null,
  descripcion text not null default '',
  logo_url text,
  foto_url text,
  fondo_url text,
  rasgos jsonb not null default '[]'::jsonb,
  testimonios jsonb not null default '[]'::jsonb,
  testimonios_titulo text,
  equipo jsonb not null default '[]'::jsonb,
  equipo_titulo text,
  direccion text,
  telefono text,
  horario text,
  mapa_url text,
  quienes_somos text not null default '',
  whatsapp text,
  email text,
  redes jsonb not null default '{}'::jsonb,
  tema text not null default 'crepusculo',
  acento text,
  footer_texto text not null default '',
  plan text not null default 'premium' check (plan in ('basico', 'premium', 'pro')),
  modulos jsonb not null default '{"quienes":true,"destacados":true,"productos":true,"cursos":true,"articulos":true,"documentos":true,"promociones":true,"feed":true}'::jsonb,
  publicado boolean not null default true,
  creado timestamptz not null default now()
);

-- ============================================================ productos y servicios
create table if not exists public.productos (
  id uuid primary key default gen_random_uuid(),
  sitio_id uuid not null references public.sitios (id) on delete cascade,
  tipo text not null default 'fisico' check (tipo in ('fisico', 'digital', 'servicio')),
  pago_anticipado boolean not null default false,
  nombre text not null,
  descripcion text not null default '',
  precio numeric(12, 2),
  moneda text not null default 'ARS',
  imagen_url text,
  destacado boolean not null default false,
  link_pago text,
  publicado boolean not null default true,
  orden int not null default 0,
  creado timestamptz not null default now()
);

-- ============================================================ articulos / blog
create table if not exists public.articulos (
  id uuid primary key default gen_random_uuid(),
  sitio_id uuid not null references public.sitios (id) on delete cascade,
  titulo text not null,
  slug text not null,
  extracto text not null default '',
  cuerpo text not null default '',
  imagen_url text,
  publicado boolean not null default true,
  creado timestamptz not null default now(),
  unique (sitio_id, slug)
);

-- ============================================================ promociones
create table if not exists public.promociones (
  id uuid primary key default gen_random_uuid(),
  sitio_id uuid not null references public.sitios (id) on delete cascade,
  titulo text not null,
  descripcion text not null default '',
  imagen_url text,
  link text,
  activa boolean not null default true,
  orden int not null default 0,
  creado timestamptz not null default now()
);

-- ============================================================ cursos y lecciones
create table if not exists public.cursos (
  id uuid primary key default gen_random_uuid(),
  sitio_id uuid not null references public.sitios (id) on delete cascade,
  titulo text not null,
  descripcion text not null default '',
  imagen_url text,
  precio numeric(12, 2),
  moneda text not null default 'ARS',
  link_pago text,
  publicado boolean not null default true,
  creado timestamptz not null default now()
);

create table if not exists public.lecciones (
  id uuid primary key default gen_random_uuid(),
  curso_id uuid not null references public.cursos (id) on delete cascade,
  sitio_id uuid not null references public.sitios (id) on delete cascade,
  titulo text not null,
  tipo text not null default 'video' check (tipo in ('video', 'audio', 'documento', 'texto')),
  cloudinary_id text,
  url_publica text,
  cuerpo text not null default '',
  es_preview boolean not null default false,
  orden int not null default 0,
  creado timestamptz not null default now(),
  adjunto_cloudinary_id text,
  adjunto_nombre text,
  adjunto_tipo text
);
alter table public.lecciones add column if not exists adjunto_cloudinary_id text;
alter table public.lecciones add column if not exists adjunto_nombre text;
alter table public.lecciones add column if not exists adjunto_tipo text;

-- Progreso del alumno: una fila por lección abierta. Cada alumno
-- gestiona solo las suyas (RLS por auth.uid()).
create table if not exists public.lecciones_progreso (
  alumno_id uuid not null,
  leccion_id uuid not null references public.lecciones (id) on delete cascade,
  curso_id uuid not null,
  sitio_id uuid not null,
  vista_en timestamptz not null default now(),
  primary key (alumno_id, leccion_id)
);
alter table public.lecciones_progreso enable row level security;
grant select, insert, update, delete on public.lecciones_progreso to authenticated;
grant all on public.lecciones_progreso to service_role;
drop policy if exists progreso_propio_select on public.lecciones_progreso;
drop policy if exists progreso_propio_insert on public.lecciones_progreso;
drop policy if exists progreso_propio_update on public.lecciones_progreso;
create policy progreso_propio_select on public.lecciones_progreso for select to authenticated using (alumno_id = auth.uid());
create policy progreso_propio_insert on public.lecciones_progreso for insert to authenticated with check (alumno_id = auth.uid());
create policy progreso_propio_update on public.lecciones_progreso for update to authenticated using (alumno_id = auth.uid()) with check (alumno_id = auth.uid());

-- Indice publico de lecciones: solo metadatos (sin cloudinary_id).
-- La vista la posee postgres y no hereda el RLS de la tabla: por eso
-- expone unicamente columnas inofensivas.
create or replace view public.lecciones_indice as
  select id, curso_id, sitio_id, titulo, tipo, es_preview, orden
  from public.lecciones;
grant select on public.lecciones_indice to anon, authenticated;

-- ============================================================ documentos (repositorio)
create table if not exists public.documentos (
  id uuid primary key default gen_random_uuid(),
  sitio_id uuid not null references public.sitios (id) on delete cascade,
  titulo text not null,
  descripcion text not null default '',
  cloudinary_id text,
  url_publica text,
  imagen_url text,
  precio numeric(12, 2) not null default 0,
  moneda text not null default 'ARS',
  link_pago text,
  publicado boolean not null default true,
  creado timestamptz not null default now()
);

-- Catalogo publico de documentos: metadatos sin el archivo.
-- La fila completa de `documentos` (con cloudinary_id) queda protegida
-- por RLS; esta vista solo expone lo que un visitante puede ver.
create or replace view public.documentos_indice as
  select id, sitio_id, titulo, descripcion, precio, moneda, link_pago, creado, pagos_modo, metodos_pago, instrucciones_pago, imagen_url, seo_titulo, seo_descripcion
  from public.documentos where publicado;
grant select on public.documentos_indice to anon, authenticated;

-- ============================================================ accesos
create table if not exists public.suscripciones (
  id uuid primary key default gen_random_uuid(),
  alumno_id uuid not null references public.perfiles (id) on delete cascade,
  curso_id uuid not null references public.cursos (id) on delete cascade,
  sitio_id uuid not null references public.sitios (id) on delete cascade,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'activa', 'vencida', 'cancelada')),
  origen text not null default 'solicitud',
  creada timestamptz not null default now(),
  vence timestamptz,
  unique (alumno_id, curso_id)
);

create table if not exists public.accesos_documentos (
  id uuid primary key default gen_random_uuid(),
  alumno_id uuid not null references public.perfiles (id) on delete cascade,
  documento_id uuid not null references public.documentos (id) on delete cascade,
  sitio_id uuid not null references public.sitios (id) on delete cascade,
  estado text not null default 'activa' check (estado in ('activa', 'cancelada')),
  creada timestamptz not null default now(),
  unique (alumno_id, documento_id)
);

-- ============================================================ feed
create table if not exists public.publicaciones (
  id uuid primary key default gen_random_uuid(),
  sitio_id uuid not null references public.sitios (id) on delete cascade,
  curso_id uuid references public.cursos (id) on delete cascade,
  alcance text not null default 'publico' check (alcance in ('publico', 'curso')),
  texto text not null,
  imagen_url text,
  creada timestamptz not null default now()
);

-- ============================================================ helpers
create or replace function public.es_dueno(p_sitio uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.sitios s where s.id = p_sitio and s.dueno_id = auth.uid())
$$;

create or replace function public.tiene_suscripcion(p_curso uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.suscripciones su
    where su.curso_id = p_curso and su.alumno_id = auth.uid()
      and su.estado = 'activa' and (su.vence is null or su.vence > now())
  )
$$;

create or replace function public.tiene_documento(p_doc uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.accesos_documentos a
    where a.documento_id = p_doc and a.alumno_id = auth.uid() and a.estado = 'activa'
  )
$$;

-- ============================================================ RLS
alter table public.perfiles enable row level security;
alter table public.sitios enable row level security;
alter table public.productos enable row level security;
alter table public.articulos enable row level security;
alter table public.promociones enable row level security;
alter table public.cursos enable row level security;
alter table public.lecciones enable row level security;
alter table public.documentos enable row level security;
alter table public.suscripciones enable row level security;
alter table public.accesos_documentos enable row level security;
alter table public.publicaciones enable row level security;

-- perfiles: lectura publica del nombre; edicion solo propia
create policy perfiles_lectura on public.perfiles for select using (true);
create policy perfiles_edicion on public.perfiles for update using (id = auth.uid());
alter table public.perfiles add column if not exists foto_url text;
-- El rol y el codigo no los cambia el propio usuario: solo un admin.
create or replace function public.proteger_perfil()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if not public.es_admin_actual() then
    new.es_admin := old.es_admin;
    new.codigo := old.codigo;
  end if;
  return new;
end $$;
drop trigger if exists proteger_perfil on public.perfiles;
create trigger proteger_perfil before update on public.perfiles
  for each row execute function public.proteger_perfil();

-- sitios: publico lee publicados; el dueno, todo lo suyo
create policy sitios_lectura on public.sitios for select
  using (publicado or dueno_id = auth.uid());
create policy sitios_crear on public.sitios for insert with check (dueno_id = auth.uid());
create policy sitios_editar on public.sitios for update using (dueno_id = auth.uid());
create policy sitios_borrar on public.sitios for delete using (dueno_id = auth.uid());

-- contenido del sitio: lectura publica de lo publicado; CRUD del dueno
create policy productos_lectura on public.productos for select
  using (publicado or public.es_dueno(sitio_id));
create policy productos_crud on public.productos for all
  using (public.es_dueno(sitio_id)) with check (public.es_dueno(sitio_id));

create policy articulos_lectura on public.articulos for select
  using (publicado or public.es_dueno(sitio_id));
create policy articulos_crud on public.articulos for all
  using (public.es_dueno(sitio_id)) with check (public.es_dueno(sitio_id));

create policy promociones_lectura on public.promociones for select
  using (activa or public.es_dueno(sitio_id));
create policy promociones_crud on public.promociones for all
  using (public.es_dueno(sitio_id)) with check (public.es_dueno(sitio_id));

create policy cursos_lectura on public.cursos for select
  using (publicado or public.es_dueno(sitio_id));
create policy cursos_crud on public.cursos for all
  using (public.es_dueno(sitio_id)) with check (public.es_dueno(sitio_id));

-- lecciones: el corazon antipirateria en la base.
-- Sin suscripcion activa solo se leen las preview; el dueno lee todo.
create policy lecciones_lectura on public.lecciones for select
  using (
    public.es_dueno(sitio_id)
    or es_preview
    or public.tiene_suscripcion(curso_id)
  );
create policy lecciones_crud on public.lecciones for all
  using (public.es_dueno(sitio_id)) with check (public.es_dueno(sitio_id));

-- documentos: la fila completa (con cloudinary_id) solo para el dueno,
-- para quien compro el documento, o si es gratis y publico.
create policy documentos_lectura on public.documentos for select
  using (
    public.es_dueno(sitio_id)
    or public.tiene_documento(id)
    or (publicado and precio = 0)
  );
create policy documentos_crud on public.documentos for all
  using (public.es_dueno(sitio_id)) with check (public.es_dueno(sitio_id));

-- suscripciones: el alumno ve las suyas; el dueno del sitio las gestiona
create policy suscripciones_lectura on public.suscripciones for select
  using (alumno_id = auth.uid() or public.es_dueno(sitio_id));
create policy suscripciones_gestion on public.suscripciones for all
  using (public.es_dueno(sitio_id)) with check (public.es_dueno(sitio_id));
-- el alumno solicita acceso: solo puede crear su propia fila en pendiente
create policy suscripciones_solicitar on public.suscripciones for insert
  with check (alumno_id = auth.uid() and estado = 'pendiente');

create policy accesos_lectura on public.accesos_documentos for select
  using (alumno_id = auth.uid() or public.es_dueno(sitio_id));
create policy accesos_gestion on public.accesos_documentos for all
  using (public.es_dueno(sitio_id)) with check (public.es_dueno(sitio_id));

-- feed: publico para todos; de curso, solo alumnos y dueno
create policy publicaciones_lectura on public.publicaciones for select
  using (
    alcance = 'publico'
    or public.es_dueno(sitio_id)
    or (curso_id is not null and public.tiene_suscripcion(curso_id))
  );
create policy publicaciones_crud on public.publicaciones for all
  using (public.es_dueno(sitio_id)) with check (public.es_dueno(sitio_id));

-- indices utiles
create index if not exists idx_productos_sitio on public.productos (sitio_id, orden);
create index if not exists idx_articulos_sitio on public.articulos (sitio_id, creado desc);
create index if not exists idx_cursos_sitio on public.cursos (sitio_id);
create index if not exists idx_lecciones_curso on public.lecciones (curso_id, orden);
create index if not exists idx_publicaciones_feed on public.publicaciones (alcance, creada desc);
create index if not exists idx_suscripciones_alumno on public.suscripciones (alumno_id, estado);
-- TemploWeb · Administración de la plataforma (migración, ya incluida en esquema.sql)
-- El dueño de la plataforma es el perfil con es_admin = true: puede ver y
-- gestionar todos los sitios, usuarios y suscripciones desde admin.html.

create or replace function public.es_admin_actual()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.perfiles p where p.id = auth.uid() and p.es_admin)
$$;

-- Acceso total del admin a cada tabla (se suma a las políticas existentes)
drop policy if exists admin_total on public.perfiles;
create policy admin_total on public.perfiles for all to authenticated
  using (public.es_admin_actual()) with check (public.es_admin_actual());
drop policy if exists admin_total on public.sitios;
create policy admin_total on public.sitios for all to authenticated
  using (public.es_admin_actual()) with check (public.es_admin_actual());
drop policy if exists admin_total on public.productos;
create policy admin_total on public.productos for all to authenticated
  using (public.es_admin_actual()) with check (public.es_admin_actual());
drop policy if exists admin_total on public.articulos;
create policy admin_total on public.articulos for all to authenticated
  using (public.es_admin_actual()) with check (public.es_admin_actual());
drop policy if exists admin_total on public.promociones;
create policy admin_total on public.promociones for all to authenticated
  using (public.es_admin_actual()) with check (public.es_admin_actual());
drop policy if exists admin_total on public.cursos;
create policy admin_total on public.cursos for all to authenticated
  using (public.es_admin_actual()) with check (public.es_admin_actual());
drop policy if exists admin_total on public.lecciones;
create policy admin_total on public.lecciones for all to authenticated
  using (public.es_admin_actual()) with check (public.es_admin_actual());
drop policy if exists admin_total on public.documentos;
create policy admin_total on public.documentos for all to authenticated
  using (public.es_admin_actual()) with check (public.es_admin_actual());
drop policy if exists admin_total on public.suscripciones;
create policy admin_total on public.suscripciones for all to authenticated
  using (public.es_admin_actual()) with check (public.es_admin_actual());
drop policy if exists admin_total on public.accesos_documentos;
create policy admin_total on public.accesos_documentos for all to authenticated
  using (public.es_admin_actual()) with check (public.es_admin_actual());
drop policy if exists admin_total on public.publicaciones;
create policy admin_total on public.publicaciones for all to authenticated
  using (public.es_admin_actual()) with check (public.es_admin_actual());

-- Usuarios con su email (auth.users no se expone por la API: sale por esta función)
create or replace function public.admin_usuarios()
returns table (id uuid, nombre text, email text, es_admin boolean, creado timestamptz,
               sitio_slug text, sitio_nombre text, plan text, puede_crear_sitio boolean)
language plpgsql security definer set search_path = public as $$
begin
  if not public.es_admin_actual() then return; end if;
  return query
    select p.id, p.nombre, u.email::text, p.es_admin, p.creado, s.slug, s.nombre, s.plan, p.puede_crear_sitio
    from public.perfiles p
    join auth.users u on u.id = p.id
    left join public.sitios s on s.dueno_id = p.id
    order by p.creado;
end $$;

-- Contadores generales de la plataforma
create or replace function public.admin_estadisticas()
returns jsonb language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  if not public.es_admin_actual() then return null; end if;
  select jsonb_build_object(
    'usuarios', (select count(*) from public.perfiles),
    'sitios', (select count(*) from public.sitios),
    'sitios_premium', (select count(*) from public.sitios where plan = 'premium'),
    'productos', (select count(*) from public.productos),
    'cursos', (select count(*) from public.cursos),
    'articulos', (select count(*) from public.articulos),
    'documentos', (select count(*) from public.documentos),
    'suscripciones_activas', (select count(*) from public.suscripciones where estado = 'activa'),
    'suscripciones_pendientes', (select count(*) from public.suscripciones where estado = 'pendiente'),
    'publicaciones', (select count(*) from public.publicaciones)
  ) into r;
  return r;
end $$;

-- ============================== configuración de la plataforma ==============================
-- Pares clave/valor editables desde la administración (hoy: portada_url del index).
-- Lectura pública (la landing la necesita sin login); escritura solo del admin.
create table if not exists public.config_plataforma (
  clave text primary key,
  valor text not null default '',
  actualizado timestamptz not null default now()
);
alter table public.config_plataforma enable row level security;
create policy config_lectura on public.config_plataforma
  for select to anon, authenticated using (true);
create policy config_admin on public.config_plataforma
  for all to authenticated
  using (public.es_admin_actual()) with check (public.es_admin_actual());

-- Dirección anterior del sitio: al cambiar el slug, la dirección vieja redirige a la nueva
-- (sitio.js y curso.js buscan por slug_anterior cuando el slug no existe).
alter table public.sitios add column if not exists slug_anterior text;

-- ============================================================ actualización 2026-11-26: utilidades de tienda
-- Rubro del sitio y configuración (sistema de talles, umbral de stock bajo),
-- y en productos: categoría, stock, talles con stock, precio de oferta y fin
-- de oferta (ofertas flash con cuenta regresiva en el sitio).
alter table public.sitios add column if not exists rubro text not null default 'general';
alter table public.sitios add column if not exists config jsonb not null default '{}'::jsonb;
alter table public.productos add column if not exists categoria text not null default '';
alter table public.productos add column if not exists stock integer;
alter table public.productos add column if not exists variantes jsonb not null default '[]'::jsonb;
alter table public.productos add column if not exists precio_oferta numeric(12, 2);
alter table public.productos add column if not exists oferta_hasta timestamptz;

-- Diseño (maqueta) y color (tema) como ejes separados (2026-11-26): solo hay
-- dos diseños, 'clasica' y 'premium'; el tema guarda la paleta de color de
-- ese diseño. La paleta 'premium' pasó a llamarse 'dorado' y 'onix' se
-- eliminó (era casi idéntica a dorado).
alter table public.sitios add column if not exists maqueta text not null default 'clasica';
update public.sitios set maqueta = 'premium' where tema in ('premium','onix','medianoche','violeta','esmeralda','terracota');
update public.sitios set tema = 'dorado' where tema = 'premium';

-- ============================================================ miembros por sitio (2026-11-26)
-- La cuenta es de la plataforma, pero la membresía es de cada sitio: una
-- persona es miembro SOLO de los sitios donde se unió, se suscribió a un
-- curso o compró un documento. Los triggers la crean solos al suscribirse
-- o al recibir acceso a un documento.
create table if not exists public.miembros (
  sitio_id uuid not null references public.sitios (id) on delete cascade,
  usuario_id uuid not null references public.perfiles (id) on delete cascade,
  origen text not null default 'manual' check (origen in ('manual','suscripcion','compra','registro')),
  creado timestamptz not null default now(),
  primary key (sitio_id, usuario_id)
);
alter table public.miembros enable row level security;
create policy miembros_lectura on public.miembros for select to authenticated
  using (usuario_id = auth.uid() or public.es_dueno(sitio_id));
create policy miembros_unirse on public.miembros for insert to authenticated
  with check (usuario_id = auth.uid());
create policy miembros_salir on public.miembros for delete to authenticated
  using (usuario_id = auth.uid() or public.es_dueno(sitio_id));
create policy admin_total on public.miembros for all to authenticated
  using (public.es_admin_actual()) with check (public.es_admin_actual());

create or replace function public.registrar_miembro()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.miembros (sitio_id, usuario_id, origen)
  values (new.sitio_id, new.alumno_id,
          case when tg_table_name = 'suscripciones' then 'suscripcion' else 'compra' end)
  on conflict (sitio_id, usuario_id) do nothing;
  return new;
end $$;
drop trigger if exists al_suscribir on public.suscripciones;
create trigger al_suscribir after insert on public.suscripciones
  for each row execute function public.registrar_miembro();
drop trigger if exists al_comprar on public.accesos_documentos;
create trigger al_comprar after insert on public.accesos_documentos
  for each row execute function public.registrar_miembro();
insert into public.miembros (sitio_id, usuario_id, origen, creado)
  select sitio_id, alumno_id, 'suscripcion', min(creada) from public.suscripciones
  group by sitio_id, alumno_id on conflict do nothing;
insert into public.miembros (sitio_id, usuario_id, origen, creado)
  select sitio_id, alumno_id, 'compra', min(creada) from public.accesos_documentos
  group by sitio_id, alumno_id on conflict do nothing;

-- 2026-11-26: foto de perfil del sitio (se muestra en un circulo en el hero)
alter table sitios add column if not exists avatar_url text;

-- 2026-11-27: categorias fijas por sitio. Se crean al vuelo desde el panel
-- al guardar un producto con una categoria nueva y quedan guardadas para
-- reutilizarlas; el panel tambien sugiere las que ya usan los productos.
create table if not exists public.categorias (
  id uuid primary key default gen_random_uuid(),
  sitio_id uuid not null references public.sitios(id) on delete cascade,
  nombre text not null,
  creada timestamptz not null default now(),
  unique (sitio_id, nombre)
);
alter table public.categorias enable row level security;
drop policy if exists categorias_lectura on public.categorias;
create policy categorias_lectura on public.categorias for select using (true);
drop policy if exists categorias_crud on public.categorias;
create policy categorias_crud on public.categorias for all
  using (public.es_dueno(sitio_id)) with check (public.es_dueno(sitio_id));
drop policy if exists admin_total on public.categorias;
create policy admin_total on public.categorias for all to authenticated
  using (public.es_admin_actual()) with check (public.es_admin_actual());
insert into public.categorias (sitio_id, nombre)
  select distinct sitio_id, categoria from public.productos where categoria <> ''
  on conflict do nothing;

-- Comprobantes de pago que envian los alumnos (tabla 15, 2026-11-27).
-- El alumno sube el archivo a Cloudinary (api/firmar-comprobante.js) y
-- registra la fila; el maestro lo revisa en Panel > Comprobantes y al
-- aprobarlo se activa la suscripcion o el acceso al documento.
create table if not exists public.comprobantes (
  id uuid primary key default gen_random_uuid(),
  sitio_id uuid not null references public.sitios (id) on delete cascade,
  alumno_id uuid not null references public.perfiles (id) on delete cascade,
  curso_id uuid references public.cursos (id) on delete set null,
  documento_id uuid references public.documentos (id) on delete set null,
  archivo_url text not null,
  nota text not null default '',
  estado text not null default 'pendiente' check (estado in ('pendiente','aprobado','rechazado')),
  creado timestamptz not null default now()
);
alter table public.comprobantes enable row level security;
create policy comprobantes_alumno on public.comprobantes for select to authenticated using (alumno_id = auth.uid());
create policy comprobantes_enviar on public.comprobantes for insert to authenticated with check (alumno_id = auth.uid());
create policy comprobantes_dueno on public.comprobantes for select to authenticated using (public.es_dueno(sitio_id));
create policy comprobantes_dueno_edita on public.comprobantes for update to authenticated using (public.es_dueno(sitio_id)) with check (public.es_dueno(sitio_id));
create policy comprobantes_dueno_borra on public.comprobantes for delete to authenticated using (public.es_dueno(sitio_id));
create policy comprobantes_admin on public.comprobantes for all to authenticated using (public.es_admin_actual()) with check (public.es_admin_actual());

-- Codigos QR guardados del maestro (tabla 16, 2026-11-27).
-- Se guarda solo nombre + destino; la imagen se regenera en el panel.
create table if not exists public.qrs (
  id uuid primary key default gen_random_uuid(),
  sitio_id uuid not null references public.sitios (id) on delete cascade,
  nombre text not null,
  destino text not null,
  creado timestamptz not null default now()
);
alter table public.qrs enable row level security;
create policy qrs_dueno on public.qrs for select to authenticated using (public.es_dueno(sitio_id));
create policy qrs_dueno_crea on public.qrs for insert to authenticated with check (public.es_dueno(sitio_id));
create policy qrs_dueno_borra on public.qrs for delete to authenticated using (public.es_dueno(sitio_id));
create policy qrs_admin on public.qrs for all to authenticated using (public.es_admin_actual()) with check (public.es_admin_actual());

-- Metodos de pago por item y galerias (2026-11-27).
-- Cada item elige con pagos_modo: 'sitio' (los generales de
-- sitios.config.metodos_pago), 'propios' o 'ambos'. Un metodo es
-- { servicio, ambito: local|internacional, tipo: link|qr, url }.
alter table public.productos add column if not exists metodos_pago jsonb;
alter table public.productos add column if not exists pagos_modo text not null default 'sitio';
alter table public.productos add column if not exists instrucciones_pago text not null default '';
alter table public.productos add column if not exists galeria jsonb not null default '[]'::jsonb;
alter table public.cursos add column if not exists metodos_pago jsonb;
alter table public.cursos add column if not exists pagos_modo text not null default 'sitio';
alter table public.cursos add column if not exists instrucciones_pago text not null default '';
alter table public.cursos add column if not exists galeria jsonb not null default '[]'::jsonb;
alter table public.documentos add column if not exists metodos_pago jsonb;
alter table public.documentos add column if not exists pagos_modo text not null default 'sitio';
alter table public.documentos add column if not exists instrucciones_pago text not null default '';
alter table public.comprobantes add column if not exists producto_id uuid references public.productos (id) on delete set null;

-- Mensajes del formulario de contacto (modulo Contacto).
create table if not exists public.mensajes (
  id uuid primary key default gen_random_uuid(),
  sitio_id uuid not null references public.sitios(id) on delete cascade,
  nombre text not null,
  email text not null,
  mensaje text not null,
  leido boolean not null default false,
  creado timestamptz not null default now()
);
-- RLS: insercion publica acotada (largos + email valido + modulo
-- Contacto activo en el sitio); lectura/gestion solo del dueno o admin.
-- Limite anti-spam por trigger: 3 por hora y email, 30 por hora y sitio
-- (funcion public.limitar_mensajes).

-- 2026-11-29: entrega de productos digitales. El producto digital guarda
-- su entrega (URL publica si es gratis, ID de Cloudinary privado si es
-- pago, con el mismo mecanismo de «archivo» de los documentos) y el
-- acceso del comprador vive en accesos_productos: se crea al aprobar el
-- comprobante y api/firmar.js lo exige para firmar la descarga.
alter table public.productos add column if not exists entrega_url text;
alter table public.productos add column if not exists entrega_cloudinary_id text;
create table if not exists public.accesos_productos (
  id uuid primary key default gen_random_uuid(),
  alumno_id uuid not null references public.perfiles (id) on delete cascade,
  producto_id uuid not null references public.productos (id) on delete cascade,
  sitio_id uuid not null references public.sitios (id) on delete cascade,
  estado text not null default 'activa' check (estado in ('activa', 'cancelada')),
  creada timestamptz not null default now(),
  unique (alumno_id, producto_id)
);
alter table public.accesos_productos enable row level security;
create policy accesos_productos_lectura on public.accesos_productos for select
  using (alumno_id = auth.uid() or public.es_dueno(sitio_id));
create policy accesos_productos_gestion on public.accesos_productos for all
  using (public.es_dueno(sitio_id)) with check (public.es_dueno(sitio_id));
create policy admin_total on public.accesos_productos for all to authenticated
  using (public.es_admin_actual()) with check (public.es_admin_actual());
drop trigger if exists al_comprar_producto on public.accesos_productos;
create trigger al_comprar_producto after insert on public.accesos_productos
  for each row execute function public.registrar_miembro();
create table if not exists public.notificaciones (
  id bigint generated always as identity primary key,
  usuario_id uuid not null references auth.users (id) on delete cascade,
  tipo text not null default '',
  titulo text not null default '',
  texto text not null default '',
  url text not null default '',
  leida boolean not null default false,
  creado timestamptz not null default now()
);
alter table public.notificaciones enable row level security;
drop policy if exists notificaciones_lectura on public.notificaciones;
create policy notificaciones_lectura on public.notificaciones for select to authenticated using (usuario_id = auth.uid());
drop policy if exists notificaciones_edicion on public.notificaciones;
create policy notificaciones_edicion on public.notificaciones for update to authenticated using (usuario_id = auth.uid()) with check (usuario_id = auth.uid());
create index if not exists notificaciones_usuario_idx on public.notificaciones (usuario_id, creado desc);

create or replace function public.notificar_comprobante() returns trigger language plpgsql security definer set search_path = public as $$
declare v_titulo text; v_slug text; v_url text; v_fecha date; v_hora time;
begin
  if new.estado is not distinct from old.estado then return new; end if;
  if new.estado not in ('aprobado', 'rechazado') then return new; end if;
  select slug into v_slug from public.sitios where id = new.sitio_id;
  if new.curso_id is not null then
    select titulo into v_titulo from public.cursos where id = new.curso_id;
    v_url := 'curso/' || coalesce(v_slug, '') || '/' || new.curso_id;
  elsif new.documento_id is not null then
    select titulo into v_titulo from public.documentos where id = new.documento_id;
    v_url := 'documento/' || coalesce(v_slug, '') || '/' || new.documento_id;
  elsif new.producto_id is not null then
    select nombre into v_titulo from public.productos where id = new.producto_id;
    v_url := 'producto/' || coalesce(v_slug, '') || '/' || new.producto_id;
  else
    return new;
  end if;
  -- 2026-12-01: si el comprobante es por un turno, el aviso habla del
  -- turno (confirmado / no reservado), no de un acceso descargable.
  if new.turno_id is not null then
    select fecha, hora into v_fecha, v_hora from public.turnos where id = new.turno_id;
    insert into public.notificaciones (usuario_id, tipo, titulo, texto, url) values (
      new.alumno_id,
      case when new.estado = 'aprobado' then 'turno_confirmado' else 'compra_rechazada' end,
      case when new.estado = 'aprobado' then '¡Turno confirmado!' else 'Comprobante rechazado' end,
      case when new.estado = 'aprobado'
        then 'Tu turno de «' || coalesce(v_titulo, 'el servicio') || '» quedó reservado: ' || to_char(v_fecha, 'DD/MM/YYYY') || ' a las ' || to_char(v_hora, 'HH24:MI') || '.'
        else 'La tienda rechazó tu comprobante de «' || coalesce(v_titulo, 'el servicio') || '»: el turno no quedó reservado. Escribile para resolverlo.' end,
      'panel.html#compras');
    return new;
  end if;
  insert into public.notificaciones (usuario_id, tipo, titulo, texto, url) values (
    new.alumno_id,
    case when new.estado = 'aprobado' then 'compra_aprobada' else 'compra_rechazada' end,
    case when new.estado = 'aprobado' then '¡Compra aprobada!' else 'Comprobante rechazado' end,
    case when new.estado = 'aprobado'
      then 'Ya tenés acceso a «' || coalesce(v_titulo, 'tu compra') || '».'
      else 'La tienda rechazó tu comprobante de «' || coalesce(v_titulo, 'tu compra') || '». Escribile para resolverlo.' end,
    v_url);
  return new;
end $$;
drop trigger if exists notificar_comprobante on public.comprobantes;
create trigger notificar_comprobante after update of estado on public.comprobantes
  for each row execute function public.notificar_comprobante();

create or replace function public.notificar_acceso_documento() returns trigger language plpgsql security definer set search_path = public as $$
declare v_titulo text; v_slug text;
begin
  if exists (select 1 from public.comprobantes c where c.alumno_id = new.alumno_id and c.documento_id = new.documento_id and c.estado = 'aprobado') then return new; end if;
  select titulo into v_titulo from public.documentos where id = new.documento_id;
  select slug into v_slug from public.sitios where id = new.sitio_id;
  insert into public.notificaciones (usuario_id, tipo, titulo, texto, url) values (
    new.alumno_id, 'acceso', 'Te dieron un acceso',
    'Ya podés abrir «' || coalesce(v_titulo, 'un documento') || '» en tu biblioteca.',
    'documento/' || coalesce(v_slug, '') || '/' || new.documento_id);
  return new;
end $$;
drop trigger if exists notificar_acceso_documento on public.accesos_documentos;
create trigger notificar_acceso_documento after insert on public.accesos_documentos
  for each row execute function public.notificar_acceso_documento();

create or replace function public.notificar_acceso_producto() returns trigger language plpgsql security definer set search_path = public as $$
declare v_titulo text; v_slug text;
begin
  if exists (select 1 from public.comprobantes c where c.alumno_id = new.alumno_id and c.producto_id = new.producto_id and c.estado = 'aprobado') then return new; end if;
  select nombre into v_titulo from public.productos where id = new.producto_id;
  select slug into v_slug from public.sitios where id = new.sitio_id;
  insert into public.notificaciones (usuario_id, tipo, titulo, texto, url) values (
    new.alumno_id, 'acceso', 'Te dieron un acceso',
    'Ya podés descargar «' || coalesce(v_titulo, 'un producto') || '» desde su página.',
    'producto/' || coalesce(v_slug, '') || '/' || new.producto_id);
  return new;
end $$;
drop trigger if exists notificar_acceso_producto on public.accesos_productos;
create trigger notificar_acceso_producto after insert on public.accesos_productos
  for each row execute function public.notificar_acceso_producto();

create or replace function public.notificar_suscripcion() returns trigger language plpgsql security definer set search_path = public as $$
declare v_titulo text; v_slug text;
begin
  if new.estado is distinct from 'activa' then return new; end if;
  if exists (select 1 from public.comprobantes c where c.alumno_id = new.alumno_id and c.curso_id = new.curso_id and c.estado = 'aprobado') then return new; end if;
  select titulo into v_titulo from public.cursos where id = new.curso_id;
  select slug into v_slug from public.sitios where id = new.sitio_id;
  insert into public.notificaciones (usuario_id, tipo, titulo, texto, url) values (
    new.alumno_id, 'acceso', 'Te suscribieron a un curso',
    'Ya podés entrar al aula de «' || coalesce(v_titulo, 'un curso') || '».',
    'curso/' || coalesce(v_slug, '') || '/' || new.curso_id);
  return new;
end $$;
drop trigger if exists notificar_suscripcion on public.suscripciones;
create trigger notificar_suscripcion after insert on public.suscripciones
  for each row execute function public.notificar_suscripcion();

select count(*) as triggers_notif from pg_trigger where tgname like 'notificar%';

-- Aviso al VENDEDOR: cada solicitud de compra nueva le llega al
-- dueno del sitio (menos cuando compra en su propia tienda).
create or replace function public.notificar_solicitud() returns trigger language plpgsql security definer set search_path = public as $$
declare v_dueno uuid; v_titulo text; v_nombre text; v_fecha date; v_hora time;
begin
  select dueno_id into v_dueno from public.sitios where id = new.sitio_id;
  if v_dueno is null or v_dueno = new.alumno_id then return new; end if;
  select nombre into v_nombre from public.perfiles where id = new.alumno_id;
  if new.curso_id is not null then select titulo into v_titulo from public.cursos where id = new.curso_id;
  elsif new.documento_id is not null then select titulo into v_titulo from public.documentos where id = new.documento_id;
  elsif new.producto_id is not null then select nombre into v_titulo from public.productos where id = new.producto_id;
  end if;
  if new.turno_id is not null then
    select fecha, hora into v_fecha, v_hora from public.turnos where id = new.turno_id;
    insert into public.notificaciones (usuario_id, tipo, titulo, texto, url) values (
      v_dueno, 'solicitud', 'Nueva solicitud de turno',
      coalesce(nullif(v_nombre, ''), 'Un usuario') || ' pidió el turno de «' || coalesce(v_titulo, 'un servicio') || '» para el ' || to_char(v_fecha, 'DD/MM/YYYY') || ' a las ' || to_char(v_hora, 'HH24:MI') || '. Revisá su comprobante.',
      'panel.html#turnos');
    return new;
  end if;
  insert into public.notificaciones (usuario_id, tipo, titulo, texto, url) values (
    v_dueno, 'solicitud', 'Nueva solicitud de compra',
    coalesce(nullif(v_nombre, ''), 'Un usuario') || ' quiere acceder a «' || coalesce(v_titulo, 'un ítem') || '». Revisá su comprobante.',
    'panel.html');
  return new;
end $$;
drop trigger if exists notificar_solicitud on public.comprobantes;
create trigger notificar_solicitud after insert on public.comprobantes
  for each row execute function public.notificar_solicitud();

-- 2026-11-30: SEO configurable desde el panel. Titulo y descripcion
-- corta propios por sitio y por item (vacios = se arman solos desde
-- el nombre y la descripcion), e imagen social del sitio con tilde:
-- la portada o una imagen cargada solo para compartir (Open Graph).
alter table public.sitios add column if not exists seo_titulo text;
alter table public.sitios add column if not exists seo_descripcion text;
alter table public.sitios add column if not exists og_imagen_url text;
alter table public.sitios add column if not exists og_usar_portada boolean not null default true;
alter table public.productos add column if not exists seo_titulo text;
alter table public.productos add column if not exists seo_descripcion text;
alter table public.cursos add column if not exists seo_titulo text;
alter table public.cursos add column if not exists seo_descripcion text;
alter table public.documentos add column if not exists seo_titulo text;
alter table public.documentos add column if not exists seo_descripcion text;

-- 2026-11-30: la imagen para compartir propia por item se probo y se
-- retiro el mismo dia por decision de Cristian: queda solo en el
-- sitio (sitios.og_imagen_url); cada item comparte su propia foto.
alter table public.productos drop column if exists og_imagen_url;
alter table public.cursos drop column if exists og_imagen_url;
alter table public.documentos drop column if exists og_imagen_url;

-- 2026-11-30: planes de la plataforma y codigos de descuento.
-- Sin plan gratuito: Basico (landing + tienda WhatsApp, sin cursos,
-- documentos ni articulos; todas las plantillas), Premium y Pro.
-- plan_vence en el pasado = sitio en pausa. Los codigos los crea el
-- admin (descuento %, duracion en dias o permanente, plan, usos) y
-- el cliente los canjea desde su panel via la RPC canjear_codigo
-- (security definer: valida usos, un canje por cuenta, y nunca acorta
-- un vencimiento vigente mas lejano).
-- La columna plan existia con check ('gratis','premium') y default
-- 'gratis': se amplio el check a los tres planes pagos, el default
-- paso a 'premium' y los sitios 'gratis' se normalizaron a 'premium'.
alter table public.sitios drop constraint if exists sitios_plan_check;
alter table public.sitios add constraint sitios_plan_check check (plan in ('basico', 'premium', 'pro'));
alter table public.sitios alter column plan set default 'premium';
update public.sitios set plan = 'premium' where plan = 'gratis';
alter table public.sitios add column if not exists plan_vence timestamptz;
create table if not exists public.codigos_plataforma (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique,
  descuento_pct int not null default 100 check (descuento_pct between 0 and 100),
  duracion_dias int,
  plan text not null default 'premium',
  usos_max int,
  activo boolean not null default true,
  creado timestamptz not null default now()
);
create table if not exists public.codigos_canjes (
  id uuid primary key default gen_random_uuid(),
  codigo_id uuid not null references public.codigos_plataforma (id) on delete cascade,
  usuario_id uuid not null references public.perfiles (id) on delete cascade,
  sitio_id uuid references public.sitios (id) on delete set null,
  canjeado timestamptz not null default now(),
  vence timestamptz
);
alter table public.codigos_plataforma enable row level security;
alter table public.codigos_canjes enable row level security;
create policy codigos_admin on public.codigos_plataforma for all to authenticated
  using (public.es_admin_actual()) with check (public.es_admin_actual());
create policy canjes_admin on public.codigos_canjes for all to authenticated
  using (public.es_admin_actual()) with check (public.es_admin_actual());
create policy canjes_lectura_propia on public.codigos_canjes for select to authenticated
  using (usuario_id = auth.uid());
-- La funcion canjear_codigo(text) vive en la base (security definer,
-- execute para authenticated): busca el codigo activo, exige sitio
-- propio y un solo canje por cuenta, respeta el tope de usos y deja
-- en sitios el plan y el vencimiento que correspondan.

-- 2026-12-01: estadisticas. La tabla eventos guarda visitas sin
-- datos del visitante (sitio, tipo de pagina, item, momento); la
-- captura es una vez por sesion y pagina desde el navegador.
-- estadisticas_sitio(dias) resume el sitio del que llama (visitas,
-- serie diaria, top visitados, ventas e ingresos por comprobantes
-- aprobados al precio actual, top vendidos) y
-- estadisticas_plataforma(dias) lo mismo para toda la plataforma
-- (solo admin), con rankings de sitios y reparto de planes.
create table if not exists public.eventos (
  id bigint generated always as identity primary key,
  -- sitio_id nulo = visita a la landing de la propia plataforma.
  sitio_id uuid references public.sitios (id) on delete cascade,
  tipo text not null check (tipo in ('visita','producto','curso','documento','articulo')),
  item_id uuid,
  creado timestamptz not null default now()
);
create index if not exists eventos_sitio_fecha on public.eventos (sitio_id, creado desc);
alter table public.eventos enable row level security;
create policy eventos_insertar on public.eventos for insert to anon, authenticated with check (true);
create policy eventos_leer on public.eventos for select to authenticated
  using (public.es_dueno(sitio_id) or public.es_admin_actual());
-- Las funciones estadisticas_sitio(int) y estadisticas_plataforma(int)
-- viven en la base (security definer, execute para authenticated).
alter table public.eventos alter column sitio_id drop not null;

-- 2026-12-01: candado del plan (auditoria de seguridad, hallazgo H1).
-- El dueno no puede cambiarse el plan ni el vencimiento: solo el admin
-- o el canje de codigos, que marca su sesion con app.desde_canje.
create or replace function public.proteger_plan_sitio()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if public.es_admin_actual() then return new; end if;
  if coalesce(current_setting('app.desde_canje', true), '') = '1' then return new; end if;
  if tg_op = 'INSERT' then
    new.plan := 'premium';
    new.plan_vence := null;
  else
    new.plan := old.plan;
    new.plan_vence := old.plan_vence;
  end if;
  return new;
end $$;
drop trigger if exists proteger_plan_sitio on public.sitios;
create trigger proteger_plan_sitio before insert or update on public.sitios
  for each row execute function public.proteger_plan_sitio();

-- Canje de codigos (definicion vigente, con la marca de sesion que el
-- candado reconoce justo antes de actualizar el sitio).
create or replace function public.canjear_codigo(p_codigo text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_cod record;
  v_sitio record;
  v_usos int;
  v_vence timestamptz;
  v_nuevo timestamptz;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'Tenés que iniciar sesión.');
  end if;
  select * into v_cod from codigos_plataforma
    where upper(codigo) = upper(btrim(p_codigo)) and activo;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'Ese código no existe o ya no está activo.');
  end if;
  select * into v_sitio from sitios where dueno_id = v_uid;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'Primero creá tu sitio y después canjeá el código.');
  end if;
  if exists (select 1 from codigos_canjes where codigo_id = v_cod.id and usuario_id = v_uid) then
    return jsonb_build_object('ok', false, 'error', 'Ya canjeaste este código.');
  end if;
  select count(*) into v_usos from codigos_canjes where codigo_id = v_cod.id;
  if v_cod.usos_max is not null and v_usos >= v_cod.usos_max then
    return jsonb_build_object('ok', false, 'error', 'Este código ya alcanzó su límite de usos.');
  end if;
  v_nuevo := case when v_cod.duracion_dias is null then null
                  else now() + make_interval(days => v_cod.duracion_dias) end;
  if v_cod.duracion_dias is null then
    v_vence := null;
  elsif v_sitio.plan_vence is not null and v_sitio.plan_vence > v_nuevo then
    v_vence := v_sitio.plan_vence;
  else
    v_vence := v_nuevo;
  end if;
  perform set_config('app.desde_canje', '1', true);
  update sitios set plan = v_cod.plan, plan_vence = v_vence where id = v_sitio.id;
  insert into codigos_canjes (codigo_id, usuario_id, sitio_id, vence)
    values (v_cod.id, v_uid, v_sitio.id, v_vence);
  return jsonb_build_object('ok', true, 'plan', v_cod.plan, 'vence', v_vence,
                            'descuento_pct', v_cod.descuento_pct);
end $$;

-- ============================================================
-- Guardian de vinculo con Google (auditoria 2026-12-01, fase 2):
-- si una identidad de Google se vincula a una cuenta que ya tenia
-- ingreso con contrasena, la contrasena guardada se invalida en el
-- acto. Cierra el escenario de pre-registro: alguien crea con
-- contrasena el correo de otra persona (la confirmacion por correo
-- esta desactivada) y conserva acceso cuando la victima entra con
-- Google. OJO: crypt/gen_salt viven en el esquema extensions —
-- hay que calificarlos (extensions.crypt) o el search_path del
-- disparador los deja fuera y el error queda tragado.
create or replace function public.invalidar_password_tras_vinculo_google()
returns trigger language plpgsql security definer set search_path = public, auth, extensions as $$
begin
  if new.provider = 'google' and exists (
    select 1 from auth.identities i
    where i.user_id = new.user_id and i.provider = 'email' and i.id <> new.id
  ) then
    update auth.users
    set encrypted_password = extensions.crypt(gen_random_uuid()::text || gen_random_uuid()::text, extensions.gen_salt('bf'))
    where id = new.user_id;
  end if;
  return new;
exception when others then
  return new;  -- el guardian nunca debe romper un inicio de sesion
end;
$$;
drop trigger if exists proteger_vinculo_google on auth.identities;
create trigger proteger_vinculo_google
  after insert on auth.identities
  for each row execute function public.invalidar_password_tras_vinculo_google();

-- Boton principal de los servicios (2026-12-01): texto opcional por item;
-- si esta vacio manda config.texto_boton_servicio del sitio y por ultimo
-- el default «Consultar por WhatsApp» (TW.textoBotonServicio).
alter table productos add column if not exists boton_texto text;

-- 2026-12-01: turnos y reservas para servicios.
alter table public.productos add column if not exists turnos boolean not null default false;
alter table public.productos add column if not exists duracion_min int;
create table if not exists public.reservas (
  id uuid primary key default gen_random_uuid(),
  sitio_id uuid not null references public.sitios(id) on delete cascade,
  producto_id uuid not null references public.productos(id) on delete cascade,
  nombre text not null, whatsapp text not null,
  fecha date not null, hora time not null,
  estado text not null default 'pendiente' check (estado in ('pendiente','confirmada','cancelada')),
  nota text, creado timestamptz not null default now()
);
create index if not exists reservas_sitio_fecha on public.reservas (sitio_id, fecha);
alter table public.reservas enable row level security;
-- insert publico solo si el sitio esta publicado y el producto es un
-- servicio publicado que acepta turnos; gestion solo del dueno o admin.
create policy reservas_insert on public.reservas for insert with check (
  exists (select 1 from public.sitios s where s.id = sitio_id and s.publicado)
  and exists (select 1 from public.productos p where p.id = producto_id and p.sitio_id = reservas.sitio_id and p.tipo = 'servicio' and p.turnos and p.publicado)
);
create policy reservas_select on public.reservas for select using (public.es_dueno(sitio_id) or public.es_admin_actual());
create policy reservas_update on public.reservas for update using (public.es_dueno(sitio_id) or public.es_admin_actual()) with check (public.es_dueno(sitio_id) or public.es_admin_actual());
create policy reservas_delete on public.reservas for delete using (public.es_dueno(sitio_id) or public.es_admin_actual());
-- horarios ocupados sin exponer datos del cliente:
create or replace function public.turnos_ocupados(p_sitio uuid, p_producto uuid, p_desde date, p_hasta date)
returns table (fecha date, hora time) language sql security definer set search_path = public as $$
  select r.fecha, r.hora from public.reservas r
  where r.sitio_id = p_sitio and r.producto_id = p_producto and r.fecha between p_desde and p_hasta and r.estado in ('pendiente','confirmada')
$$;
-- El horario de atencion vive en sitios.config.horarios:
-- { "1": ["09:00","18:00"], ... } con la clave = dia JS (0 = domingo).

-- 2026-12-01 (ampliacion): el horario semanal admite VARIOS tramos por
-- dia: sitios.config.horarios = { "1": [["09:00","13:00"],["16:00","20:00"]] }
-- (el formato viejo de un solo par ["09:00","18:00"] se sigue leyendo).
-- sitios.config.turnos_excepciones = [{fecha, tipo: "cerrado"} |
-- {fecha, tipo: "especial", rangos: [["09:00","13:00"]]}] manda sobre
-- la semana. Reglas: turnos_ventana_dias (def 14), turnos_antelacion_hs
-- (def 0) y turnos_buffer_min (def 0), tambien en sitios.config.

-- 2026-12-01 (rediseno): la configuracion de turnos vive EN CADA
-- SERVICIO, en productos.turnos_cfg jsonb:
-- { duracion, cupos, horarios: {dia: [[desde,hasta],...]},
--   excepciones: [{fecha, tipo, rangos?}], ventana, antelacion, buffer }.
-- La config del sitio (config.horarios y claves turnos_*) queda solo
-- como respaldo para servicios que nunca configuraron la suya.
alter table public.productos add column if not exists turnos_cfg jsonb;

-- 2026-12-01 (modelo definitivo, a pedido de Cristian): los turnos son
-- CONCRETOS. El dueno crea cada turno (servicio + fecha + hora) desde
-- Servicios -> Turnos; el cliente reserva uno y queda 'pendiente'
-- (reservado, no se ofrece mas); el dueno lo confirma o lo libera
-- (vuelve a 'disponible'). La tabla reservas y la config por grilla
-- (turnos_cfg / config.horarios) quedan en desuso.
create table if not exists public.turnos (
  id uuid primary key default gen_random_uuid(),
  sitio_id uuid not null references public.sitios(id) on delete cascade,
  producto_id uuid not null references public.productos(id) on delete cascade,
  fecha date not null, hora time not null,
  duracion_min int not null default 60,
  estado text not null default 'disponible' check (estado in ('disponible','pendiente','confirmado')),
  cliente_nombre text, cliente_whatsapp text, nota text,
  creado timestamptz not null default now()
);
create index if not exists turnos_servicio_fecha on public.turnos (producto_id, fecha, hora);
alter table public.turnos enable row level security;
create policy turnos_dueno on public.turnos for all using (public.es_dueno(sitio_id) or public.es_admin_actual()) with check (public.es_dueno(sitio_id) or public.es_admin_actual());
-- Lo publico solo ve los disponibles, sin datos de clientes:
create or replace view public.turnos_publicos as
  select id, sitio_id, producto_id, fecha, hora, duracion_min from public.turnos where estado = 'disponible';
grant select on public.turnos_publicos to anon, authenticated;
-- Reservar es atomico: solo pasa si el turno sigue disponible y futuro.
create or replace function public.reservar_turno(p_turno uuid, p_nombre text, p_whatsapp text, p_nota text)
returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if coalesce(trim(p_nombre), '') = '' or length(regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g')) < 8 then
    return false;
  end if;
  update public.turnos
     set estado = 'pendiente',
         cliente_nombre = left(trim(p_nombre), 80),
         cliente_whatsapp = left(trim(p_whatsapp), 40),
         nota = nullif(left(coalesce(p_nota, ''), 300), '')
   where id = p_turno and estado = 'disponible'
     and (fecha + hora) > (now() at time zone 'America/Argentina/Buenos_Aires');
  get diagnostics n = row_count;
  return n = 1;
end $$;
grant execute on function public.reservar_turno(uuid, text, text, text) to anon, authenticated;

-- 2026-12-01: modo del boton principal en servicios con turnos y
-- vinculo comprobante -> turno (la ocupacion ocurre al aprobar el pago).
alter table public.productos add column if not exists turnos_modo text not null default 'pago' check (turnos_modo in ('pago','whatsapp','directo'));
alter table public.comprobantes add column if not exists turno_id uuid references public.turnos(id) on delete set null;
alter table public.comprobantes add column if not exists whatsapp text;

-- 2026-12-01: turnos del comprador (Mis compras > Mis turnos).
create or replace view public.mis_turnos as
select t.id as turno_id, t.fecha, t.hora, t.estado as turno_estado,
       c.estado as pago_estado, c.producto_id, p.nombre as servicio,
       c.sitio_id, s.nombre as tienda, s.slug as tienda_slug
from public.comprobantes c
join public.turnos t on t.id = c.turno_id
join public.productos p on p.id = c.producto_id
join public.sitios s on s.id = c.sitio_id
where c.alumno_id = auth.uid();
grant select on public.mis_turnos to authenticated;

-- ============================================================
-- Direcciones con nombre (slug) para productos, cursos y
-- documentos: antes se direccionaban por UUID. El slug se genera
-- desde el nombre/titulo, es unico por sitio y las direcciones
-- viejas con UUID siguen resolviendo (respaldo en el detalle).
-- ============================================================
alter table public.productos add column if not exists slug text;
alter table public.cursos add column if not exists slug text;
alter table public.documentos add column if not exists slug text;
create unique index if not exists productos_slug_unico on public.productos (sitio_id, slug) where slug is not null;
create unique index if not exists cursos_slug_unico on public.cursos (sitio_id, slug) where slug is not null;
create unique index if not exists documentos_slug_unico on public.documentos (sitio_id, slug) where slug is not null;
-- documentos_indice y mis_turnos incluyen el slug (ver las
-- definiciones actualizadas: documentos_indice suma slug al final;
-- mis_turnos suma p.slug as producto_slug al final).
-- notificar_comprobante arma la URL del aviso con el slug del item
-- (coalesce(slug, id)).

-- 2026-12-01 (boton de servicios, modelo final): en los servicios manda
-- SOLO productos.turnos_modo. "pago" cobra siempre: con turnos es
-- reservar+pagando; sin turnos es pago anticipado en la pagina.
-- "whatsapp"/"directo" no cobran. pago_anticipado (item) y
-- config.pago_anticipado_servicios (sitio) ya NO aplican a servicios
-- (el item sigue aplicando a productos fisicos). Migracion aplicada:
-- turnos reactivado en «Lectura de Cartas» y turnos_modo recalculado
-- para conservar el comportamiento vigente de cada servicio.

-- 2026-12-01 (metricas admin): comprobantes.monto guarda la FOTO del
-- precio al aprobar (trigger fijar_monto): las estadisticas suman el
-- monto guardado y ya no se mueven si el dueno cambia un precio.
-- estadisticas_plataforma suma ademas ingresos_saas = planes activos
-- (plan_vence nulo o vigente) valuados a planes_config. La metrica
-- vieja «Ingresos estimados» es ventas de las TIENDAS, no del SaaS.

-- 2026-12-01 (seguridad, pedido de Cristian): sin plan gratuito, la
-- creacion de sitios queda con llave: perfiles.puede_crear_sitio
-- (default false; true para los duenos actuales). La policy
-- sitios_crear exige la autorizacion o ser admin, proteger_perfil
-- impide auto-autorizarse, y el admin autoriza desde Usuarios
-- (RPC admin_autorizar_sitio). Sin autorizacion, el panel muestra
-- los planes y el contacto en vez del formulario de creacion.

-- 2026-12-01 (cupones como llave, pedido de Cristian): un invitado se
-- registra y en la pantalla de contratacion paga (WhatsApp) o aplica
-- UN cupon en un unico input. canjear_codigo sin sitio: autoriza la
-- creacion y deja plan_pendiente (+dias; null = permanente) en el
-- perfil; aplicar_plan_pendiente lo vuelca al sitio recien creado
-- (la vigencia corre desde la creacion). proteger_perfil acepta el
-- bypass app.desde_canje y protege tambien los campos nuevos.

-- 2026-12-01 (pago de planes con comprobante, pedido de Cristian): la
-- pantalla de contratacion es una pagina de ventas — tarjetas de
-- planes con caracteristicas y boton Elegir que abre el pago: metodos
-- de la PLATAFORMA (config_plataforma.plataforma_pagos, editor en
-- Admin -> Planes y codigos) + subida del comprobante (Cloudinary
-- authenticated, carpeta templo-web/planes/<uid> via firmar-subida
-- para_plan; lectura firmada por api/firmar con solicitud_plan_id).
-- Tabla solicitudes_planes (RLS: el dueno crea y lee las suyas; el
-- admin todo) + RPC admin_solicitudes_planes y
-- admin_resolver_solicitud_plan: al aprobar, puede_crear_sitio +
-- plan_pendiente del plan elegido con 30 dias (corre desde la
-- creacion del sitio) + notificacion; al rechazar, notificacion.

-- 2026-12-01: colores por producto (cada color con su stock y, si
-- tiene, sus propios talles con stock). Forma: [{nombre, hex, stock,
-- talles: [{t, s}] | null}]. El stock se resuelve en TW.stockVariante.
alter table public.productos add column if not exists colores jsonb not null default '[]'::jsonb;

-- Analíticas avanzadas por ítem (2026-12-01)
create or replace function public.analiticas_sitio(p_dias integer default 30)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare
  v_sitio uuid;
  v_n int := greatest(1, least(coalesce(p_dias, 30), 365));
  v_desde timestamptz := now() - make_interval(days => greatest(1, least(coalesce(p_dias, 30), 365)));
  r jsonb;
begin
  select id into v_sitio from sitios where dueno_id = auth.uid();
  if v_sitio is null then return null; end if;
  select jsonb_build_object(
    'dias', v_n,
    'visitas_landing', (select count(*) from eventos where sitio_id = v_sitio and tipo = 'visita' and creado >= v_desde),
    'visitas_fichas', (select count(*) from eventos where sitio_id = v_sitio and tipo <> 'visita' and creado >= v_desde),
    'ventas', (select count(*) from comprobantes where sitio_id = v_sitio and estado = 'aprobado' and creado >= v_desde),
    'ingresos', coalesce((select sum(coalesce(c.monto, pr.precio_oferta, pr.precio, cu.precio, dc.precio, 0)) from comprobantes c
      left join productos pr on pr.id = c.producto_id
      left join cursos cu on cu.id = c.curso_id
      left join documentos dc on dc.id = c.documento_id
      where c.sitio_id = v_sitio and c.estado = 'aprobado' and c.creado >= v_desde), 0),
    'items', coalesce((select jsonb_agg(x order by (x->>'visitas')::int desc, (x->>'ventas')::int desc, x->>'nombre') from (
      select jsonb_build_object(
        'tipo', case when pr.tipo = 'servicio' then 'servicio' else 'producto' end,
        'id', pr.id, 'nombre', pr.nombre,
        'visitas', (select count(*) from eventos ev where ev.sitio_id = v_sitio and ev.tipo = 'producto' and ev.item_id = pr.id and ev.creado >= v_desde),
        'ventas', (select count(*) from comprobantes c where c.sitio_id = v_sitio and c.estado = 'aprobado' and c.producto_id = pr.id and c.creado >= v_desde),
        'ingresos', coalesce((select sum(coalesce(c.monto, pr.precio_oferta, pr.precio, 0)) from comprobantes c left join productos pr2 on pr2.id = c.producto_id where c.sitio_id = v_sitio and c.estado = 'aprobado' and c.producto_id = pr.id and c.creado >= v_desde), 0),
        'turnos', case when pr.tipo = 'servicio' then (select count(*) from turnos t where t.sitio_id = v_sitio and t.producto_id = pr.id and t.estado = 'confirmado' and t.fecha >= (now() at time zone 'America/Argentina/Buenos_Aires')::date - v_n) else null end
      ) as x from productos pr where pr.sitio_id = v_sitio
      union all
      select jsonb_build_object(
        'tipo', 'curso', 'id', cu.id, 'nombre', cu.titulo,
        'visitas', (select count(*) from eventos ev where ev.sitio_id = v_sitio and ev.tipo = 'curso' and ev.item_id = cu.id and ev.creado >= v_desde),
        'ventas', (select count(*) from comprobantes c where c.sitio_id = v_sitio and c.estado = 'aprobado' and c.curso_id = cu.id and c.creado >= v_desde),
        'ingresos', coalesce((select sum(coalesce(c.monto, cu.precio, 0)) from comprobantes c left join cursos cu2 on cu2.id = c.curso_id where c.sitio_id = v_sitio and c.estado = 'aprobado' and c.curso_id = cu.id and c.creado >= v_desde), 0),
        'turnos', null
      ) from cursos cu where cu.sitio_id = v_sitio
      union all
      select jsonb_build_object(
        'tipo', 'documento', 'id', dc.id, 'nombre', dc.titulo,
        'visitas', (select count(*) from eventos ev where ev.sitio_id = v_sitio and ev.tipo = 'documento' and ev.item_id = dc.id and ev.creado >= v_desde),
        'ventas', (select count(*) from comprobantes c where c.sitio_id = v_sitio and c.estado = 'aprobado' and c.documento_id = dc.id and c.creado >= v_desde),
        'ingresos', coalesce((select sum(coalesce(c.monto, dc.precio, 0)) from comprobantes c left join documentos dc2 on dc2.id = c.documento_id where c.sitio_id = v_sitio and c.estado = 'aprobado' and c.documento_id = dc.id and c.creado >= v_desde), 0),
        'turnos', null
      ) from documentos dc where dc.sitio_id = v_sitio
      union all
      select jsonb_build_object(
        'tipo', 'articulo', 'id', ar.id, 'nombre', ar.titulo,
        'visitas', (select count(*) from eventos ev where ev.sitio_id = v_sitio and ev.tipo = 'articulo' and ev.item_id = ar.id and ev.creado >= v_desde),
        'ventas', 0, 'ingresos', 0, 'turnos', null
      ) from articulos ar where ar.sitio_id = v_sitio
    ) t), '[]'::jsonb)
  ) into r;
  return r;
end $function$;

-- ============================================================
-- Programa de afiliados (2026-12-01): dos niveles (plataforma y
-- sitios), comisiones sobre comprobantes aprobados, liquidacion
-- mensual manual, metricas por afiliado.
-- ============================================================

create table if not exists public.programas_afiliados (
  id uuid primary key default gen_random_uuid(),
  scope text not null check (scope in ('plataforma','sitio')),
  sitio_id uuid references public.sitios(id) on delete cascade,
  comision_pct numeric not null default 10,
  comision_recurrente_pct numeric,
  descuento_pct numeric not null default 0,
  requiere_aprobacion boolean not null default true,
  activo boolean not null default true,
  minimo_liquidacion numeric not null default 10000,
  creado timestamptz not null default now()
);
create unique index if not exists programas_plat_uq on public.programas_afiliados (scope) where scope = 'plataforma';
create unique index if not exists programas_sitio_uq on public.programas_afiliados (sitio_id) where scope = 'sitio';

create table if not exists public.afiliados (
  id uuid primary key default gen_random_uuid(),
  programa_id uuid not null references public.programas_afiliados(id) on delete cascade,
  usuario_id uuid references public.perfiles(id) on delete cascade,
  nombre text not null,
  whatsapp text,
  mensaje text,
  codigo text not null unique,
  estado text not null default 'pendiente' check (estado in ('pendiente','aprobado','rechazado')),
  creado timestamptz not null default now(),
  unique (programa_id, usuario_id)
);

create table if not exists public.liquidaciones (
  id uuid primary key default gen_random_uuid(),
  programa_id uuid not null references public.programas_afiliados(id) on delete cascade,
  afiliado_id uuid not null references public.afiliados(id) on delete cascade,
  monto numeric not null,
  medio text,
  nota text,
  creado timestamptz not null default now()
);

create table if not exists public.comisiones (
  id uuid primary key default gen_random_uuid(),
  programa_id uuid not null references public.programas_afiliados(id) on delete cascade,
  afiliado_id uuid not null references public.afiliados(id) on delete cascade,
  sitio_id uuid references public.sitios(id) on delete cascade,
  comprobante_id uuid references public.comprobantes(id) on delete set null,
  solicitud_plan_id uuid references public.solicitudes_planes(id) on delete set null,
  cliente_id uuid,
  origen text not null check (origen in ('comprobante','plan','whatsapp')),
  descripcion text,
  monto_base numeric not null default 0,
  pct numeric not null default 0,
  monto_comision numeric not null default 0,
  descuento numeric not null default 0,
  estado text not null default 'confirmada' check (estado in ('a_confirmar','confirmada','anulada','pagada')),
  liquidacion_id uuid references public.liquidaciones(id) on delete set null,
  creado timestamptz not null default now()
);
create unique index if not exists comisiones_comp_uq on public.comisiones (comprobante_id) where comprobante_id is not null;
create unique index if not exists comisiones_sol_uq on public.comisiones (solicitud_plan_id) where solicitud_plan_id is not null;

create table if not exists public.pedidos_ref (
  id uuid primary key default gen_random_uuid(),
  sitio_id uuid not null references public.sitios(id) on delete cascade,
  afiliado_id uuid not null references public.afiliados(id) on delete cascade,
  detalle text,
  monto numeric,
  estado text not null default 'pendiente' check (estado in ('pendiente','confirmado','descartado')),
  creado timestamptz not null default now()
);

alter table public.perfiles add column if not exists referido_afiliado_id uuid references public.afiliados(id) on delete set null;
alter table public.comprobantes add column if not exists afiliado_id uuid references public.afiliados(id) on delete set null;
alter table public.comprobantes add column if not exists afiliado_pct numeric;
alter table public.comprobantes add column if not exists afiliado_descuento numeric;
alter table public.solicitudes_planes add column if not exists afiliado_id uuid references public.afiliados(id) on delete set null;

-- Programa de la plataforma (defaults conversados: 30% primer pago,
-- 20% renovaciones, 10% de descuento al comprador, con aprobacion).
insert into public.programas_afiliados (scope, sitio_id, comision_pct, comision_recurrente_pct, descuento_pct, requiere_aprobacion, activo, minimo_liquidacion)
values ('plataforma', null, 30, 20, 10, true, true, 10000)
on conflict do nothing;

-- ---------- RLS ----------
alter table public.programas_afiliados enable row level security;
alter table public.afiliados enable row level security;
alter table public.comisiones enable row level security;
alter table public.liquidaciones enable row level security;
alter table public.pedidos_ref enable row level security;

drop policy if exists programas_lectura on public.programas_afiliados;
create policy programas_lectura on public.programas_afiliados for select using (true);
drop policy if exists programas_gestion on public.programas_afiliados;
create policy programas_gestion on public.programas_afiliados for all
  using (public.es_admin_actual() or (sitio_id is not null and exists (select 1 from public.sitios s where s.id = sitio_id and s.dueno_id = auth.uid())))
  with check (public.es_admin_actual() or (sitio_id is not null and exists (select 1 from public.sitios s where s.id = sitio_id and s.dueno_id = auth.uid())));

drop policy if exists afiliados_lectura on public.afiliados;
create policy afiliados_lectura on public.afiliados for select using (
  usuario_id = auth.uid() or public.es_admin_actual() or exists (
    select 1 from public.programas_afiliados p join public.sitios s on s.id = p.sitio_id
    where p.id = programa_id and s.dueno_id = auth.uid()));
drop policy if exists afiliados_gestion on public.afiliados;
create policy afiliados_gestion on public.afiliados for update
  using (public.es_admin_actual() or exists (
    select 1 from public.programas_afiliados p join public.sitios s on s.id = p.sitio_id
    where p.id = programa_id and s.dueno_id = auth.uid()))
  with check (public.es_admin_actual() or exists (
    select 1 from public.programas_afiliados p join public.sitios s on s.id = p.sitio_id
    where p.id = programa_id and s.dueno_id = auth.uid()));

drop policy if exists comisiones_lectura on public.comisiones;
create policy comisiones_lectura on public.comisiones for select using (
  public.es_admin_actual()
  or exists (select 1 from public.afiliados a where a.id = afiliado_id and a.usuario_id = auth.uid())
  or (sitio_id is not null and exists (select 1 from public.sitios s where s.id = sitio_id and s.dueno_id = auth.uid())));
drop policy if exists comisiones_gestion on public.comisiones;
create policy comisiones_gestion on public.comisiones for update
  using (public.es_admin_actual() or (sitio_id is not null and exists (select 1 from public.sitios s where s.id = sitio_id and s.dueno_id = auth.uid())))
  with check (public.es_admin_actual() or (sitio_id is not null and exists (select 1 from public.sitios s where s.id = sitio_id and s.dueno_id = auth.uid())));

drop policy if exists liquidaciones_lectura on public.liquidaciones;
create policy liquidaciones_lectura on public.liquidaciones for select using (
  public.es_admin_actual()
  or exists (select 1 from public.afiliados a where a.id = afiliado_id and a.usuario_id = auth.uid())
  or exists (select 1 from public.programas_afiliados p join public.sitios s on s.id = p.sitio_id where p.id = programa_id and s.dueno_id = auth.uid()));

drop policy if exists pedidos_ref_insert on public.pedidos_ref;
create policy pedidos_ref_insert on public.pedidos_ref for insert with check (true);
drop policy if exists pedidos_ref_lectura on public.pedidos_ref;
create policy pedidos_ref_lectura on public.pedidos_ref for select using (
  exists (select 1 from public.sitios s where s.id = sitio_id and s.dueno_id = auth.uid())
  or exists (select 1 from public.afiliados a where a.id = afiliado_id and a.usuario_id = auth.uid()));

-- ---------- Resolver un codigo de afiliado (publico) ----------
create or replace function public.resolver_ref(p_codigo text)
returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare v record;
begin
  select a.id as afiliado_id, a.nombre, p.id as programa_id, p.scope, p.sitio_id, p.descuento_pct, s.slug as sitio_slug
    into v
  from public.afiliados a
  join public.programas_afiliados p on p.id = a.programa_id
  left join public.sitios s on s.id = p.sitio_id
  where a.codigo = p_codigo and a.estado = 'aprobado' and p.activo;
  if not found then return jsonb_build_object('ok', false); end if;
  return jsonb_build_object('ok', true, 'afiliado_id', v.afiliado_id, 'nombre', v.nombre,
    'programa_id', v.programa_id, 'scope', v.scope, 'sitio_id', v.sitio_id,
    'sitio_slug', v.sitio_slug, 'descuento_pct', v.descuento_pct);
end $f$;

-- ---------- Postularse como afiliado ----------
create or replace function public.postular_afiliado(p_programa uuid, p_nombre text, p_whatsapp text, p_mensaje text)
returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare v_p record; v_codigo text; v_estado text; v_id uuid; v_base text;
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'error', 'inicia sesion'); end if;
  select * into v_p from public.programas_afiliados where id = p_programa and activo;
  if not found then return jsonb_build_object('ok', false, 'error', 'programa no disponible'); end if;
  if exists (select 1 from public.afiliados where programa_id = p_programa and usuario_id = auth.uid()) then
    return jsonb_build_object('ok', false, 'error', 'ya estas postulado en este programa');
  end if;
  v_base := lower(regexp_replace(coalesce(nullif(trim(p_nombre), ''), 'afiliado'), '[^a-zA-Z0-9]+', '-', 'g'));
  v_base := trim(both '-' from v_base);
  if v_base = '' then v_base := 'afiliado'; end if;
  loop
    v_codigo := v_base || '-' || substr(md5(random()::text || clock_timestamp()::text), 1, 4);
    exit when not exists (select 1 from public.afiliados where codigo = v_codigo);
  end loop;
  v_estado := case when v_p.requiere_aprobacion then 'pendiente' else 'aprobado' end;
  insert into public.afiliados (programa_id, usuario_id, nombre, whatsapp, mensaje, codigo, estado)
  values (p_programa, auth.uid(), p_nombre, p_whatsapp, p_mensaje, v_codigo, v_estado)
  returning id into v_id;
  -- Aviso al dueno del programa
  if v_p.scope = 'plataforma' then
    insert into public.notificaciones (usuario_id, tipo, titulo, texto, url)
    select pf.id, 'afiliado', 'Nueva postulacion de afiliado', p_nombre || ' quiere vender Emprendika como afiliado.', 'admin.html'
    from public.perfiles pf where pf.es_admin and pf.id <> auth.uid();
  else
    insert into public.notificaciones (usuario_id, tipo, titulo, texto, url)
    select s.dueno_id, 'afiliado', 'Nueva postulacion de afiliado', p_nombre || ' quiere vender los productos de tu sitio como afiliado.', 'panel.html#afiliados'
    from public.sitios s where s.id = v_p.sitio_id and s.dueno_id <> auth.uid();
  end if;
  return jsonb_build_object('ok', true, 'id', v_id, 'codigo', v_codigo, 'estado', v_estado);
end $f$;

-- ---------- Comision automatica al aprobar un comprobante ----------
create or replace function public.crear_comision_comprobante()
returns trigger language plpgsql security definer set search_path to 'public' as $f$
declare v_a record; v_p record; v_base numeric; v_nombre text;
begin
  if new.estado = 'aprobado' and coalesce(old.estado, '') <> 'aprobado' and new.afiliado_id is not null then
    select * into v_a from public.afiliados where id = new.afiliado_id and estado = 'aprobado';
    if found and v_a.usuario_id is distinct from new.alumno_id then
      select * into v_p from public.programas_afiliados where id = v_a.programa_id and activo;
      if found then
        v_base := coalesce(new.monto,
          (select coalesce(precio_oferta, precio) from public.productos where id = new.producto_id),
          (select precio from public.cursos where id = new.curso_id),
          (select precio from public.documentos where id = new.documento_id), 0);
        v_nombre := coalesce(
          (select nombre from public.productos where id = new.producto_id),
          (select titulo from public.cursos where id = new.curso_id),
          (select titulo from public.documentos where id = new.documento_id), 'Venta');
        insert into public.comisiones (programa_id, afiliado_id, sitio_id, comprobante_id, cliente_id, origen, descripcion, monto_base, pct, monto_comision, descuento, estado)
        values (v_p.id, v_a.id, new.sitio_id, new.id, new.alumno_id, 'comprobante', v_nombre,
          v_base, coalesce(new.afiliado_pct, v_p.comision_pct),
          round(v_base * coalesce(new.afiliado_pct, v_p.comision_pct) / 100.0, 2),
          coalesce(new.afiliado_descuento, 0), 'confirmada')
        on conflict do nothing;
        if v_a.usuario_id is not null then
          insert into public.notificaciones (usuario_id, tipo, titulo, texto, url)
          values (v_a.usuario_id, 'acceso', '¡Nueva comision de afiliado!',
            'Se aprobo una venta de ' || v_nombre || ' y sumaste una comision.', 'panel.html#afiliaciones');
        end if;
      end if;
    end if;
  end if;
  if new.estado = 'rechazado' and coalesce(old.estado, '') <> 'rechazado' then
    update public.comisiones set estado = 'anulada' where comprobante_id = new.id and estado = 'confirmada';
  end if;
  return new;
end $f$;
drop trigger if exists trg_comision_comprobante on public.comprobantes;
create trigger trg_comision_comprobante after update on public.comprobantes
  for each row execute function public.crear_comision_comprobante();

-- ---------- Liquidar a un afiliado (cierre de ciclo) ----------
create or replace function public.liquidar_afiliado(p_afiliado uuid, p_medio text, p_nota text)
returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare v_a record; v_p record; v_total numeric; v_liq uuid; v_es_dueno boolean;
begin
  select * into v_a from public.afiliados where id = p_afiliado;
  if not found then return jsonb_build_object('ok', false, 'error', 'afiliado inexistente'); end if;
  select * into v_p from public.programas_afiliados where id = v_a.programa_id;
  v_es_dueno := public.es_admin_actual() or (v_p.sitio_id is not null and exists (select 1 from public.sitios s where s.id = v_p.sitio_id and s.dueno_id = auth.uid()));
  if not v_es_dueno then return jsonb_build_object('ok', false, 'error', 'sin permiso'); end if;
  select coalesce(sum(monto_comision), 0) into v_total from public.comisiones
    where afiliado_id = p_afiliado and estado = 'confirmada';
  if v_total <= 0 then return jsonb_build_object('ok', false, 'error', 'sin saldo a liquidar'); end if;
  insert into public.liquidaciones (programa_id, afiliado_id, monto, medio, nota)
  values (v_p.id, p_afiliado, v_total, p_medio, p_nota) returning id into v_liq;
  update public.comisiones set estado = 'pagada', liquidacion_id = v_liq
    where afiliado_id = p_afiliado and estado = 'confirmada';
  if v_a.usuario_id is not null then
    insert into public.notificaciones (usuario_id, tipo, titulo, texto, url)
    values (v_a.usuario_id, 'acceso', '¡Te liquidaron tus comisiones!',
      'Se marco como pagada tu liquidacion por ' || v_total::text || '. Revisa el detalle en tu panel.', 'panel.html#afiliaciones');
  end if;
  return jsonb_build_object('ok', true, 'monto', v_total, 'liquidacion_id', v_liq);
end $f$;

-- ---------- Confirmar / descartar un pedido de WhatsApp referido ----------
create or replace function public.confirmar_pedido_ref(p_id uuid, p_confirmar boolean)
returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare v_pr record; v_a record; v_p record;
begin
  select * into v_pr from public.pedidos_ref where id = p_id and estado = 'pendiente';
  if not found then return jsonb_build_object('ok', false, 'error', 'pedido inexistente o ya resuelto'); end if;
  if not exists (select 1 from public.sitios s where s.id = v_pr.sitio_id and s.dueno_id = auth.uid()) then
    return jsonb_build_object('ok', false, 'error', 'sin permiso');
  end if;
  if p_confirmar then
    select * into v_a from public.afiliados where id = v_pr.afiliado_id;
    select * into v_p from public.programas_afiliados where id = v_a.programa_id;
    insert into public.comisiones (programa_id, afiliado_id, sitio_id, origen, descripcion, monto_base, pct, monto_comision, descuento, estado)
    values (v_p.id, v_a.id, v_pr.sitio_id, 'whatsapp', coalesce(v_pr.detalle, 'Pedido por WhatsApp'),
      coalesce(v_pr.monto, 0), v_p.comision_pct, round(coalesce(v_pr.monto, 0) * v_p.comision_pct / 100.0, 2), 0, 'confirmada');
    update public.pedidos_ref set estado = 'confirmado' where id = p_id;
  else
    update public.pedidos_ref set estado = 'descartado' where id = p_id;
  end if;
  return jsonb_build_object('ok', true);
end $f$;

-- ---------- Metricas por afiliado (dueno del programa) ----------
create or replace function public.metricas_afiliados(p_programa uuid)
returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare v_p record; v_ok boolean;
begin
  select * into v_p from public.programas_afiliados where id = p_programa;
  if not found then return '[]'::jsonb; end if;
  v_ok := public.es_admin_actual() or (v_p.sitio_id is not null and exists (select 1 from public.sitios s where s.id = v_p.sitio_id and s.dueno_id = auth.uid()));
  if not v_ok then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(x order by (x->>'ingresos')::numeric desc) from (
    select jsonb_build_object(
      'afiliado_id', a.id, 'nombre', a.nombre, 'codigo', a.codigo, 'estado', a.estado,
      'clicks', (select count(*) from public.eventos ev where ev.tipo = 'ref' and ev.item_id = a.id
                   and ((v_p.scope = 'sitio' and ev.sitio_id = v_p.sitio_id) or (v_p.scope = 'plataforma' and ev.sitio_id is null))),
      'ventas', (select count(*) from public.comisiones c where c.afiliado_id = a.id and c.estado in ('confirmada','pagada')),
      'ingresos', coalesce((select sum(c.monto_base) from public.comisiones c where c.afiliado_id = a.id and c.estado in ('confirmada','pagada')), 0),
      'comisiones', coalesce((select sum(c.monto_comision) from public.comisiones c where c.afiliado_id = a.id and c.estado in ('confirmada','pagada')), 0),
      'a_pagar', coalesce((select sum(c.monto_comision) from public.comisiones c where c.afiliado_id = a.id and c.estado = 'confirmada'), 0),
      'pagado', coalesce((select sum(c.monto_comision) from public.comisiones c where c.afiliado_id = a.id and c.estado = 'pagada'), 0)
    ) as x from public.afiliados a where a.programa_id = p_programa and a.estado <> 'rechazado') t), '[]'::jsonb);
end $f$;

-- ---------- Comision del SaaS al aprobar una solicitud de plan ----------
create or replace function public.admin_resolver_solicitud_plan(p_id uuid, p_aprobar boolean)
returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare v_s record; v_plan_nombre text; v_ref uuid; v_a record; v_p record; v_previas int; v_pct numeric;
begin
  if not public.es_admin_actual() then return jsonb_build_object('ok', false, 'error', 'solo admin'); end if;
  select * into v_s from public.solicitudes_planes where id = p_id;
  if not found then return jsonb_build_object('ok', false, 'error', 'no existe'); end if;
  if v_s.estado <> 'pendiente' then return jsonb_build_object('ok', false, 'error', 'ya resuelta'); end if;
  v_plan_nombre := case v_s.plan when 'basico' then 'Básico' when 'pro' then 'Pro' else 'Premium' end;
  if p_aprobar then
    perform set_config('app.desde_canje', '1', true);
    update public.perfiles set puede_crear_sitio = true, plan_pendiente = v_s.plan,
      plan_pendiente_dias = 30 where id = v_s.usuario_id;
    update public.solicitudes_planes set estado = 'aprobado', resuelto = now() where id = p_id;
    insert into public.notificaciones (usuario_id, tipo, titulo, texto, url)
    values (v_s.usuario_id, 'acceso', '¡Tu plan ' || v_plan_nombre || ' está activo!',
      'Aprobamos tu pago. Ya podés crear tu sitio desde tu panel: queda con el plan ' || v_plan_nombre || ' por 30 días desde que lo crees.',
      'panel.html#sitio');
    -- Comision recurrente del afiliado que trajo a este cliente
    select referido_afiliado_id into v_ref from public.perfiles where id = v_s.usuario_id;
    if v_ref is not null then
      select * into v_a from public.afiliados where id = v_ref and estado = 'aprobado';
      if found and v_a.usuario_id is distinct from v_s.usuario_id then
        select * into v_p from public.programas_afiliados where id = v_a.programa_id and scope = 'plataforma' and activo;
        if found then
          select count(*) into v_previas from public.comisiones
            where afiliado_id = v_a.id and cliente_id = v_s.usuario_id and origen = 'plan' and estado in ('confirmada','pagada');
          v_pct := case when v_previas = 0 then v_p.comision_pct else coalesce(v_p.comision_recurrente_pct, v_p.comision_pct) end;
          insert into public.comisiones (programa_id, afiliado_id, sitio_id, solicitud_plan_id, cliente_id, origen, descripcion, monto_base, pct, monto_comision, descuento, estado)
          values (v_p.id, v_a.id, null, p_id, v_s.usuario_id, 'plan',
            case when v_previas = 0 then 'Plan ' || v_plan_nombre || ' (primer pago)' else 'Plan ' || v_plan_nombre || ' (renovacion)' end,
            coalesce(v_s.monto, 0), v_pct, round(coalesce(v_s.monto, 0) * v_pct / 100.0, 2), 0, 'confirmada')
          on conflict do nothing;
          update public.solicitudes_planes set afiliado_id = v_a.id where id = p_id;
          if v_a.usuario_id is not null then
            insert into public.notificaciones (usuario_id, tipo, titulo, texto, url)
            values (v_a.usuario_id, 'acceso', '¡Nueva comision de afiliado!',
              'Un cliente tuyo pago el plan ' || v_plan_nombre || ' y sumaste una comision.', 'panel.html#afiliaciones');
          end if;
        end if;
      end if;
    end if;
  else
    update public.solicitudes_planes set estado = 'rechazado', resuelto = now() where id = p_id;
    insert into public.notificaciones (usuario_id, tipo, titulo, texto, url)
    values (v_s.usuario_id, 'compra_rechazada', 'No pudimos aprobar tu comprobante',
      'Revisamos el comprobante de tu plan ' || v_plan_nombre || ' y no pudimos aprobarlo. Escribinos por WhatsApp y lo resolvemos.',
      'panel.html#sitio');
  end if;
  return jsonb_build_object('ok', true);
end $f$;

select (select count(*) from public.programas_afiliados) as programas, (select count(*) from pg_trigger where tgname = 'trg_comision_comprobante') as trigger_ok;

-- Afiliados: interruptor de publicidad del programa (2026-12-01).
-- activo = el programa funciona; publicitado = se anuncia (banda en el
-- sitio, directorio, postulaciones abiertas). Sin publicidad, los
-- afiliados actuales siguen vendiendo con su enlace.
alter table public.programas_afiliados add column if not exists publicitado boolean not null default true;
-- ===== Editores de sitio (nivel unico operativo) =====
create table if not exists public.sitio_editores (
  id uuid primary key default gen_random_uuid(),
  sitio_id uuid not null references public.sitios(id) on delete cascade,
  usuario_id uuid not null references auth.users(id) on delete cascade,
  email text not null,
  estado text not null default 'pendiente' check (estado in ('pendiente','activo')),
  creado timestamptz not null default now(),
  unique (sitio_id, usuario_id)
);
alter table public.sitio_editores enable row level security;

create or replace function public.es_editor_sitio(p_sitio uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.sitio_editores e where e.sitio_id = p_sitio and e.usuario_id = auth.uid() and e.estado = 'activo')
$$;
create or replace function public.puede_editar_sitio(p_sitio uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select public.es_dueno(p_sitio) or public.es_editor_sitio(p_sitio)
$$;

drop policy if exists editores_lectura on public.sitio_editores;
create policy editores_lectura on public.sitio_editores for select using (
  usuario_id = auth.uid() or es_dueno(sitio_id) or es_admin_actual());
drop policy if exists editores_actualiza on public.sitio_editores;
create policy editores_actualiza on public.sitio_editores for update using (usuario_id = auth.uid()) with check (usuario_id = auth.uid());
drop policy if exists editores_borra on public.sitio_editores;
create policy editores_borra on public.sitio_editores for delete using (
  usuario_id = auth.uid() or es_dueno(sitio_id) or es_admin_actual());

create or replace function public.proteger_editor() returns trigger language plpgsql as $$
begin
  new.sitio_id := old.sitio_id; new.usuario_id := old.usuario_id; new.email := old.email;
  return new;
end $$;
drop trigger if exists trg_proteger_editor on public.sitio_editores;
create trigger trg_proteger_editor before update on public.sitio_editores for each row execute function public.proteger_editor();

create or replace function public.notificar_editor_acepta() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare v_nombre text; v_sitio text;
begin
  if new.estado = 'activo' and old.estado = 'pendiente' then
    select nombre into v_nombre from public.perfiles where id = new.usuario_id;
    select nombre into v_sitio from public.sitios where id = new.sitio_id;
    insert into public.notificaciones (usuario_id, tipo, titulo, texto, url)
    select s.dueno_id, 'editor', 'Un editor aceptó tu invitación',
      coalesce(v_nombre, new.email) || ' ya puede editar tu sitio «' || coalesce(v_sitio, '') || '».',
      'panel.html#editores'
    from public.sitios s where s.id = new.sitio_id;
  end if;
  return new;
end $$;
drop trigger if exists trg_editor_acepta on public.sitio_editores;
create trigger trg_editor_acepta after update on public.sitio_editores for each row execute function public.notificar_editor_acepta();

create or replace function public.invitar_editor(p_email text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v_sitio record; v_uid uuid; v_id uuid;
begin
  select * into v_sitio from public.sitios where dueno_id = auth.uid();
  if not found then return jsonb_build_object('ok', false, 'error', 'no tenes sitio'); end if;
  select id into v_uid from auth.users where lower(email) = lower(trim(p_email));
  if v_uid is null then return jsonb_build_object('ok', false, 'error', 'Esa persona todavía no tiene una cuenta en Emprendika. Pedile que se registre primero.'); end if;
  if v_uid = auth.uid() then return jsonb_build_object('ok', false, 'error', 'No podés invitarte a vos mismo.'); end if;
  if exists (select 1 from public.sitio_editores where sitio_id = v_sitio.id and usuario_id = v_uid) then
    return jsonb_build_object('ok', false, 'error', 'Esa persona ya fue invitada a tu sitio.');
  end if;
  insert into public.sitio_editores (sitio_id, usuario_id, email) values (v_sitio.id, v_uid, lower(trim(p_email))) returning id into v_id;
  insert into public.notificaciones (usuario_id, tipo, titulo, texto, url)
  values (v_uid, 'editor', 'Te invitaron a editar un sitio',
    'Te invitaron a ser editor de «' || v_sitio.nombre || '» en Emprendika. Aceptá o rechazá la invitación desde tu panel.',
    'panel.html');
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- Guarda: un editor (no dueno, no admin) no cambia slug, dueno ni plan del sitio
create or replace function public.proteger_sitio_de_editor() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is not null and auth.uid() <> old.dueno_id and not public.es_admin_actual() then
    new.slug := old.slug; new.slug_anterior := old.slug_anterior;
    new.dueno_id := old.dueno_id; new.plan := old.plan; new.plan_vence := old.plan_vence;
  end if;
  return new;
end $$;
drop trigger if exists trg_proteger_sitio_editor on public.sitios;
create trigger trg_proteger_sitio_editor before update on public.sitios for each row execute function public.proteger_sitio_de_editor();

-- ===== RLS: el editor activo opera el sitio como el dueno =====
drop policy if exists articulos_crud on public.articulos;
create policy articulos_crud on public.articulos for all using (puede_editar_sitio(sitio_id)) with check (puede_editar_sitio(sitio_id));
drop policy if exists categorias_crud on public.categorias;
create policy categorias_crud on public.categorias for all using (puede_editar_sitio(sitio_id)) with check (puede_editar_sitio(sitio_id));
drop policy if exists cursos_crud on public.cursos;
create policy cursos_crud on public.cursos for all using (puede_editar_sitio(sitio_id)) with check (puede_editar_sitio(sitio_id));
drop policy if exists documentos_crud on public.documentos;
create policy documentos_crud on public.documentos for all using (puede_editar_sitio(sitio_id)) with check (puede_editar_sitio(sitio_id));
drop policy if exists productos_crud on public.productos;
create policy productos_crud on public.productos for all using (puede_editar_sitio(sitio_id)) with check (puede_editar_sitio(sitio_id));
drop policy if exists lecciones_crud on public.lecciones;
create policy lecciones_crud on public.lecciones for all using (puede_editar_sitio(sitio_id)) with check (puede_editar_sitio(sitio_id));
drop policy if exists promociones_crud on public.promociones;
create policy promociones_crud on public.promociones for all using (puede_editar_sitio(sitio_id)) with check (puede_editar_sitio(sitio_id));
drop policy if exists accesos_productos_gestion on public.accesos_productos;
create policy accesos_productos_gestion on public.accesos_productos for all using (puede_editar_sitio(sitio_id)) with check (puede_editar_sitio(sitio_id));
drop policy if exists suscripciones_gestion on public.suscripciones;
create policy suscripciones_gestion on public.suscripciones for all using (puede_editar_sitio(sitio_id)) with check (puede_editar_sitio(sitio_id));
drop policy if exists turnos_dueno on public.turnos;
create policy turnos_dueno on public.turnos for all using (puede_editar_sitio(sitio_id) or es_admin_actual()) with check (puede_editar_sitio(sitio_id) or es_admin_actual());
drop policy if exists mensajes_dueno on public.mensajes;
create policy mensajes_dueno on public.mensajes for all using (puede_editar_sitio(sitio_id) or es_admin_actual()) with check (puede_editar_sitio(sitio_id) or es_admin_actual());
drop policy if exists comprobantes_dueno on public.comprobantes;
create policy comprobantes_dueno on public.comprobantes for select using (puede_editar_sitio(sitio_id));
drop policy if exists comprobantes_dueno_edita on public.comprobantes;
create policy comprobantes_dueno_edita on public.comprobantes for update using (puede_editar_sitio(sitio_id)) with check (puede_editar_sitio(sitio_id));
drop policy if exists comprobantes_dueno_borra on public.comprobantes;
create policy comprobantes_dueno_borra on public.comprobantes for delete using (puede_editar_sitio(sitio_id));
drop policy if exists eventos_leer on public.eventos;
create policy eventos_leer on public.eventos for select using (puede_editar_sitio(sitio_id) or es_admin_actual());
drop policy if exists miembros_lectura on public.miembros;
create policy miembros_lectura on public.miembros for select using (usuario_id = auth.uid() or puede_editar_sitio(sitio_id));
drop policy if exists miembros_salir on public.miembros;
create policy miembros_salir on public.miembros for delete using (usuario_id = auth.uid() or puede_editar_sitio(sitio_id));
drop policy if exists sitios_lectura on public.sitios;
create policy sitios_lectura on public.sitios for select using (publicado or dueno_id = auth.uid() or es_editor_sitio(id));
drop policy if exists sitios_editar on public.sitios;
create policy sitios_editar on public.sitios for update using (dueno_id = auth.uid() or es_editor_sitio(id)) with check (dueno_id = auth.uid() or es_editor_sitio(id));
drop policy if exists programas_gestion on public.programas_afiliados;
create policy programas_gestion on public.programas_afiliados for all using (es_admin_actual() or (sitio_id is not null and puede_editar_sitio(sitio_id))) with check (es_admin_actual() or (sitio_id is not null and puede_editar_sitio(sitio_id)));
drop policy if exists afiliados_gestion on public.afiliados;
create policy afiliados_gestion on public.afiliados for update using (es_admin_actual() or (exists (select 1 from programas_afiliados p join sitios s on s.id = p.sitio_id where p.id = afiliados.programa_id and puede_editar_sitio(s.id)))) with check (es_admin_actual() or (exists (select 1 from programas_afiliados p join sitios s on s.id = p.sitio_id where p.id = afiliados.programa_id and puede_editar_sitio(s.id))));
drop policy if exists afiliados_lectura on public.afiliados;
create policy afiliados_lectura on public.afiliados for select using (usuario_id = auth.uid() or es_admin_actual() or (exists (select 1 from programas_afiliados p join sitios s on s.id = p.sitio_id where p.id = afiliados.programa_id and puede_editar_sitio(s.id))));
drop policy if exists comisiones_gestion on public.comisiones;
create policy comisiones_gestion on public.comisiones for update using (es_admin_actual() or (sitio_id is not null and puede_editar_sitio(sitio_id))) with check (es_admin_actual() or (sitio_id is not null and puede_editar_sitio(sitio_id)));
drop policy if exists comisiones_lectura on public.comisiones;
create policy comisiones_lectura on public.comisiones for select using (es_admin_actual() or (exists (select 1 from afiliados a where a.id = comisiones.afiliado_id and a.usuario_id = auth.uid())) or (sitio_id is not null and puede_editar_sitio(sitio_id)));
drop policy if exists liquidaciones_lectura on public.liquidaciones;
create policy liquidaciones_lectura on public.liquidaciones for select using (es_admin_actual() or (exists (select 1 from afiliados a where a.id = liquidaciones.afiliado_id and a.usuario_id = auth.uid())) or (exists (select 1 from programas_afiliados p join sitios s on s.id = p.sitio_id where p.id = liquidaciones.programa_id and puede_editar_sitio(s.id))));
drop policy if exists pedidos_ref_lectura on public.pedidos_ref;
create policy pedidos_ref_lectura on public.pedidos_ref for select using (puede_editar_sitio(sitio_id) or es_admin_actual());

-- ===== RPCs: el editor tambien gestiona ventas y afiliados =====
create or replace function public.confirmar_pedido_ref(p_id uuid, p_confirmar boolean)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare v_pr record; v_a record; v_p record;
begin
  select * into v_pr from public.pedidos_ref where id = p_id and estado = 'pendiente';
  if not found then return jsonb_build_object('ok', false, 'error', 'pedido inexistente o ya resuelto'); end if;
  if not public.puede_editar_sitio(v_pr.sitio_id) then
    return jsonb_build_object('ok', false, 'error', 'sin permiso');
  end if;
  if p_confirmar then
    select * into v_a from public.afiliados where id = v_pr.afiliado_id;
    select * into v_p from public.programas_afiliados where id = v_a.programa_id;
    insert into public.comisiones (programa_id, afiliado_id, sitio_id, origen, descripcion, monto_base, pct, monto_comision, descuento, estado)
    values (v_p.id, v_a.id, v_pr.sitio_id, 'whatsapp', coalesce(v_pr.detalle, 'Pedido por WhatsApp'),
      coalesce(v_pr.monto, 0), v_p.comision_pct, round(coalesce(v_pr.monto, 0) * v_p.comision_pct / 100.0, 2), 0, 'confirmada');
    update public.pedidos_ref set estado = 'confirmado' where id = p_id;
  else
    update public.pedidos_ref set estado = 'descartado' where id = p_id;
  end if;
  return jsonb_build_object('ok', true);
end $function$;

create or replace function public.liquidar_afiliado(p_afiliado uuid, p_medio text, p_nota text)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare v_a record; v_p record; v_total numeric; v_liq uuid; v_es_dueno boolean;
begin
  select * into v_a from public.afiliados where id = p_afiliado;
  if not found then return jsonb_build_object('ok', false, 'error', 'afiliado inexistente'); end if;
  select * into v_p from public.programas_afiliados where id = v_a.programa_id;
  v_es_dueno := public.es_admin_actual() or (v_p.sitio_id is not null and public.puede_editar_sitio(v_p.sitio_id));
  if not v_es_dueno then return jsonb_build_object('ok', false, 'error', 'sin permiso'); end if;
  select coalesce(sum(monto_comision), 0) into v_total from public.comisiones
    where afiliado_id = p_afiliado and estado = 'confirmada';
  if v_total <= 0 then return jsonb_build_object('ok', false, 'error', 'sin saldo a liquidar'); end if;
  insert into public.liquidaciones (programa_id, afiliado_id, monto, medio, nota)
  values (v_p.id, p_afiliado, v_total, p_medio, p_nota) returning id into v_liq;
  update public.comisiones set estado = 'pagada', liquidacion_id = v_liq
    where afiliado_id = p_afiliado and estado = 'confirmada';
  if v_a.usuario_id is not null then
    insert into public.notificaciones (usuario_id, tipo, titulo, texto, url)
    values (v_a.usuario_id, 'acceso', '¡Te liquidaron tus comisiones!',
      'Se marco como pagada tu liquidacion por ' || v_total::text || '. Revisa el detalle en tu panel.', 'panel.html#afiliaciones');
  end if;
  return jsonb_build_object('ok', true, 'monto', v_total, 'liquidacion_id', v_liq);
end $function$;
drop function if exists public.estadisticas_sitio(integer);
drop function if exists public.analiticas_sitio(integer);
CREATE OR REPLACE FUNCTION public.estadisticas_sitio(p_dias integer DEFAULT 30, p_sitio uuid DEFAULT NULL)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_sitio uuid;
  v_n int := greatest(1, least(coalesce(p_dias, 30), 365));
  v_desde timestamptz := now() - make_interval(days => greatest(1, least(coalesce(p_dias, 30), 365)));
  r jsonb;
begin
  if p_sitio is not null then
    if not public.puede_editar_sitio(p_sitio) then return null; end if;
    v_sitio := p_sitio;
  else
    select id into v_sitio from sitios where dueno_id = auth.uid();
    if v_sitio is null then
      select sitio_id into v_sitio from public.sitio_editores where usuario_id = auth.uid() and estado = 'activo' order by creado limit 1;
    end if;
  end if;
  if v_sitio is null then return null; end if;
  select jsonb_build_object(
    'dias', v_n,
    'visitas_total', (select count(*) from eventos where sitio_id = v_sitio and creado >= v_desde),
    'visitas_landing', (select count(*) from eventos where sitio_id = v_sitio and tipo = 'visita' and creado >= v_desde),
    'por_tipo', coalesce((select jsonb_object_agg(tipo, n) from (select tipo, count(*) as n from eventos where sitio_id = v_sitio and creado >= v_desde group by tipo) t), '{}'::jsonb),
    'serie', coalesce((select jsonb_agg(jsonb_build_object('dia', d.dia, 'visitas', coalesce(e.n, 0)) order by d.dia)
      from (select generate_series(((now() at time zone 'America/Argentina/Buenos_Aires')::date - (v_n - 1)), (now() at time zone 'America/Argentina/Buenos_Aires')::date, interval '1 day')::date as dia) d
      left join (select (creado at time zone 'America/Argentina/Buenos_Aires')::date as dia, count(*) as n from eventos where sitio_id = v_sitio and creado >= v_desde group by 1) e on e.dia = d.dia), '[]'::jsonb),
    'top_visitados', coalesce((select jsonb_agg(x) from (
      select jsonb_build_object('tipo', ev.tipo, 'nombre', coalesce(pr.nombre, cu.titulo, dc.titulo, ar.titulo, 'Página'), 'visitas', count(*)) as x
      from eventos ev
      left join productos pr on ev.tipo = 'producto' and pr.id = ev.item_id
      left join cursos cu on ev.tipo = 'curso' and cu.id = ev.item_id
      left join documentos dc on ev.tipo = 'documento' and dc.id = ev.item_id
      left join articulos ar on ev.tipo = 'articulo' and ar.id = ev.item_id
      where ev.sitio_id = v_sitio and ev.creado >= v_desde and ev.tipo <> 'visita'
      group by ev.tipo, ev.item_id, pr.nombre, cu.titulo, dc.titulo, ar.titulo
      order by count(*) desc limit 8) t), '[]'::jsonb),
    'ventas_cantidad', (select count(*) from comprobantes where sitio_id = v_sitio and estado = 'aprobado' and creado >= v_desde),
    'ventas_pendientes', (select count(*) from comprobantes where sitio_id = v_sitio and estado = 'pendiente' and not ((origen = 'paypal' and coalesce(pp_estado, 'created') = 'created') or (origen = 'mercadopago' and mp_estado is null))),
    'ingresos', coalesce((select sum(coalesce(c.monto, pr.precio_oferta, pr.precio, cu.precio, dc.precio, 0)) from comprobantes c
      left join productos pr on pr.id = c.producto_id
      left join cursos cu on cu.id = c.curso_id
      left join documentos dc on dc.id = c.documento_id
      where c.sitio_id = v_sitio and c.estado = 'aprobado' and c.creado >= v_desde), 0),
    'top_vendidos', coalesce((select jsonb_agg(x) from (
      select jsonb_build_object('tipo', case when c.producto_id is not null then 'producto' when c.curso_id is not null then 'curso' else 'documento' end,
        'nombre', coalesce(pr.nombre, cu.titulo, dc.titulo, 'Ítem'), 'cantidad', count(*), 'ingresos', sum(coalesce(c.monto, pr.precio_oferta, pr.precio, cu.precio, dc.precio, 0))) as x
      from comprobantes c
      left join productos pr on pr.id = c.producto_id
      left join cursos cu on cu.id = c.curso_id
      left join documentos dc on dc.id = c.documento_id
      where c.sitio_id = v_sitio and c.estado = 'aprobado' and c.creado >= v_desde
      group by c.producto_id, c.curso_id, c.documento_id, pr.nombre, cu.titulo, dc.titulo
      order by count(*) desc limit 8) t), '[]'::jsonb)
  ) into r;
  return r;
end $function$;
CREATE OR REPLACE FUNCTION public.analiticas_sitio(p_dias integer DEFAULT 30, p_sitio uuid DEFAULT NULL)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_sitio uuid;
  v_n int := greatest(1, least(coalesce(p_dias, 30), 365));
  v_desde timestamptz := now() - make_interval(days => greatest(1, least(coalesce(p_dias, 30), 365)));
  r jsonb;
begin
  if p_sitio is not null then
    if not public.puede_editar_sitio(p_sitio) then return null; end if;
    v_sitio := p_sitio;
  else
    select id into v_sitio from sitios where dueno_id = auth.uid();
    if v_sitio is null then
      select sitio_id into v_sitio from public.sitio_editores where usuario_id = auth.uid() and estado = 'activo' order by creado limit 1;
    end if;
  end if;
  if v_sitio is null then return null; end if;
  select jsonb_build_object(
    'dias', v_n,
    'visitas_landing', (select count(*) from eventos where sitio_id = v_sitio and tipo = 'visita' and creado >= v_desde),
    'visitas_fichas', (select count(*) from eventos where sitio_id = v_sitio and tipo <> 'visita' and creado >= v_desde),
    'ventas', (select count(*) from comprobantes where sitio_id = v_sitio and estado = 'aprobado' and creado >= v_desde),
    'ingresos', coalesce((select sum(coalesce(c.monto, pr.precio_oferta, pr.precio, cu.precio, dc.precio, 0)) from comprobantes c
      left join productos pr on pr.id = c.producto_id
      left join cursos cu on cu.id = c.curso_id
      left join documentos dc on dc.id = c.documento_id
      where c.sitio_id = v_sitio and c.estado = 'aprobado' and c.creado >= v_desde), 0),
    'items', coalesce((select jsonb_agg(x order by (x->>'visitas')::int desc, (x->>'ventas')::int desc, x->>'nombre') from (
      select jsonb_build_object(
        'tipo', case when pr.tipo = 'servicio' then 'servicio' else 'producto' end,
        'id', pr.id, 'nombre', pr.nombre,
        'visitas', (select count(*) from eventos ev where ev.sitio_id = v_sitio and ev.tipo = 'producto' and ev.item_id = pr.id and ev.creado >= v_desde),
        'ventas', (select count(*) from comprobantes c where c.sitio_id = v_sitio and c.estado = 'aprobado' and c.producto_id = pr.id and c.creado >= v_desde),
        'ingresos', coalesce((select sum(coalesce(c.monto, pr.precio_oferta, pr.precio, 0)) from comprobantes c left join productos pr2 on pr2.id = c.producto_id where c.sitio_id = v_sitio and c.estado = 'aprobado' and c.producto_id = pr.id and c.creado >= v_desde), 0),
        'turnos', case when pr.tipo = 'servicio' then (select count(*) from turnos t where t.sitio_id = v_sitio and t.producto_id = pr.id and t.estado = 'confirmado' and t.fecha >= (now() at time zone 'America/Argentina/Buenos_Aires')::date - v_n) else null end
      ) as x from productos pr where pr.sitio_id = v_sitio
      union all
      select jsonb_build_object(
        'tipo', 'curso', 'id', cu.id, 'nombre', cu.titulo,
        'visitas', (select count(*) from eventos ev where ev.sitio_id = v_sitio and ev.tipo = 'curso' and ev.item_id = cu.id and ev.creado >= v_desde),
        'ventas', (select count(*) from comprobantes c where c.sitio_id = v_sitio and c.estado = 'aprobado' and c.curso_id = cu.id and c.creado >= v_desde),
        'ingresos', coalesce((select sum(coalesce(c.monto, cu.precio, 0)) from comprobantes c left join cursos cu2 on cu2.id = c.curso_id where c.sitio_id = v_sitio and c.estado = 'aprobado' and c.curso_id = cu.id and c.creado >= v_desde), 0),
        'turnos', null
      ) from cursos cu where cu.sitio_id = v_sitio
      union all
      select jsonb_build_object(
        'tipo', 'documento', 'id', dc.id, 'nombre', dc.titulo,
        'visitas', (select count(*) from eventos ev where ev.sitio_id = v_sitio and ev.tipo = 'documento' and ev.item_id = dc.id and ev.creado >= v_desde),
        'ventas', (select count(*) from comprobantes c where c.sitio_id = v_sitio and c.estado = 'aprobado' and c.documento_id = dc.id and c.creado >= v_desde),
        'ingresos', coalesce((select sum(coalesce(c.monto, dc.precio, 0)) from comprobantes c left join documentos dc2 on dc2.id = c.documento_id where c.sitio_id = v_sitio and c.estado = 'aprobado' and c.documento_id = dc.id and c.creado >= v_desde), 0),
        'turnos', null
      ) from documentos dc where dc.sitio_id = v_sitio
      union all
      select jsonb_build_object(
        'tipo', 'articulo', 'id', ar.id, 'nombre', ar.titulo,
        'visitas', (select count(*) from eventos ev where ev.sitio_id = v_sitio and ev.tipo = 'articulo' and ev.item_id = ar.id and ev.creado >= v_desde),
        'ventas', 0, 'ingresos', 0, 'turnos', null
      ) from articulos ar where ar.sitio_id = v_sitio
    ) t), '[]'::jsonb)
  ) into r;
  return r;
end $function$;
CREATE OR REPLACE FUNCTION public.metricas_afiliados(p_programa uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_p record; v_ok boolean;
begin
  select * into v_p from public.programas_afiliados where id = p_programa;
  if not found then return '[]'::jsonb; end if;
  v_ok := public.es_admin_actual() or (v_p.sitio_id is not null and exists (select 1 from public.sitios s where s.id = v_p.sitio_id and public.puede_editar_sitio(s.id)));
  if not v_ok then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(x order by (x->>'ingresos')::numeric desc) from (
    select jsonb_build_object(
      'afiliado_id', a.id, 'nombre', a.nombre, 'codigo', a.codigo, 'estado', a.estado,
      'clicks', (select count(*) from public.eventos ev where ev.tipo = 'ref' and ev.item_id = a.id
                   and ((v_p.scope = 'sitio' and ev.sitio_id = v_p.sitio_id) or (v_p.scope = 'plataforma' and ev.sitio_id is null))),
      'ventas', (select count(*) from public.comisiones c where c.afiliado_id = a.id and c.estado in ('confirmada','pagada')),
      'ingresos', coalesce((select sum(c.monto_base) from public.comisiones c where c.afiliado_id = a.id and c.estado in ('confirmada','pagada')), 0),
      'comisiones', coalesce((select sum(c.monto_comision) from public.comisiones c where c.afiliado_id = a.id and c.estado in ('confirmada','pagada')), 0),
      'a_pagar', coalesce((select sum(c.monto_comision) from public.comisiones c where c.afiliado_id = a.id and c.estado = 'confirmada'), 0),
      'pagado', coalesce((select sum(c.monto_comision) from public.comisiones c where c.afiliado_id = a.id and c.estado = 'pagada'), 0)
    ) as x from public.afiliados a where a.programa_id = p_programa and a.estado <> 'rechazado') t), '[]'::jsonb);
end $function$;
-- ============================================================
-- Monedas (2026-12-01): sin DDL, vive en sitios.config (jsonb):
--   config.moneda       = moneda nativa del sitio (en ella viven
--                         los precios; default: la del pais).
--   config.monedas      = array de codigos aceptados (la nativa
--                         siempre incluida).
--   config.cotizaciones = { CODIGO: valor } cuanto vale 1 unidad
--                         de esa moneda en la nativa (manual).
-- Cada metodo de pago (config.metodos_pago, metodos_pago de cada
-- item y plataforma_pagos) puede declarar "moneda"; si no, se
-- deduce de su pais (Internacional: Binance = USDT, resto = USD).
-- Catalogo y formato: TW.MONEDAS en assets/supabase.js.
-- La columna moneda de productos/cursos/documentos quedo legada:
-- la visualizacion usa la moneda nativa del sitio.
-- ============================================================
-- 2026-12-01: codigos de la plataforma en DOS tipos que no se
-- pisan (pedido de Cristian): 'regalo' = acceso directo (canjea
-- y el plan se activa gratis por su duracion o sin vencimiento)
-- y 'descuento' = no activa nada: el cliente lo escribe al
-- contratar o renovar y paga menos, solo el primer pago o
-- durante N meses (descuento_meses; null = en todos los pagos).
-- El descuento se registra como canje al APROBARSE la primera
-- solicitud con el codigo: ese canje fija la ventana (vence).
-- Un solo beneficio de precio por pago: el codigo de descuento
-- reemplaza al descuento de afiliado en esa contratacion.
-- ============================================================
alter table public.codigos_plataforma add column if not exists tipo text not null default 'regalo';
alter table public.codigos_plataforma drop constraint if exists codigos_plataforma_tipo_check;
alter table public.codigos_plataforma add constraint codigos_plataforma_tipo_check check (tipo in ('regalo','descuento'));
alter table public.codigos_plataforma add column if not exists descuento_meses int;
alter table public.solicitudes_planes add column if not exists codigo_id uuid references public.codigos_plataforma(id);
alter table public.solicitudes_planes add column if not exists codigo_pct int;
alter table public.solicitudes_planes add column if not exists codigo_txt text;

-- canjear_codigo: definicion vigente + guarda de tipo (los de
-- descuento NO se canjean: se aplican en la ventana de pago).
create or replace function public.canjear_codigo(p_codigo text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_cod record;
  v_sitio record;
  v_usos int;
  v_vence timestamptz;
  v_nuevo timestamptz;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'Tenés que iniciar sesión.');
  end if;
  select * into v_cod from codigos_plataforma
    where upper(codigo) = upper(btrim(p_codigo)) and activo;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'Ese código no existe o ya no está activo.');
  end if;
  if v_cod.tipo = 'descuento' then
    return jsonb_build_object('ok', false, 'error', 'Ese código es de descuento: no se canjea acá. Escribilo al contratar o renovar tu plan, en la ventana de pago, y pagás menos.');
  end if;
  if exists (select 1 from codigos_canjes where codigo_id = v_cod.id and usuario_id = v_uid) then
    return jsonb_build_object('ok', false, 'error', 'Ya canjeaste este código.');
  end if;
  select count(*) into v_usos from codigos_canjes where codigo_id = v_cod.id;
  if v_cod.usos_max is not null and v_usos >= v_cod.usos_max then
    return jsonb_build_object('ok', false, 'error', 'Este código ya alcanzó su límite de usos.');
  end if;
  select * into v_sitio from sitios where dueno_id = v_uid;
  if not found then
    perform set_config('app.desde_canje', '1', true);
    update perfiles set puede_crear_sitio = true, plan_pendiente = v_cod.plan,
      plan_pendiente_dias = v_cod.duracion_dias where id = v_uid;
    insert into codigos_canjes (codigo_id, usuario_id, sitio_id, vence)
      values (v_cod.id, v_uid, null, null);
    return jsonb_build_object('ok', true, 'sin_sitio', true, 'plan', v_cod.plan,
                              'descuento_pct', v_cod.descuento_pct);
  end if;
  v_nuevo := case when v_cod.duracion_dias is null then null
                  else now() + make_interval(days => v_cod.duracion_dias) end;
  if v_cod.duracion_dias is null then
    v_vence := null;
  elsif v_sitio.plan_vence is not null and v_sitio.plan_vence > v_nuevo then
    v_vence := v_sitio.plan_vence;
  else
    v_vence := v_nuevo;
  end if;
  perform set_config('app.desde_canje', '1', true);
  update sitios set plan = v_cod.plan, plan_vence = v_vence where id = v_sitio.id;
  insert into codigos_canjes (codigo_id, usuario_id, sitio_id, vence)
    values (v_cod.id, v_uid, v_sitio.id, v_vence);
  return jsonb_build_object('ok', true, 'plan', v_cod.plan, 'vence', v_vence,
                            'descuento_pct', v_cod.descuento_pct);
end $$;

-- validar_codigo_plan: lo llama la ventana de contratacion para
-- aplicar un codigo de descuento a un plan puntual. Devuelve el
-- % y el alcance; 'vigente' si la ventana del cliente ya empezo.
create or replace function public.validar_codigo_plan(p_codigo text, p_plan text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_cod record;
  v_canje record;
  v_usos int;
  v_plan_nombre text;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'motivo', 'sin_sesion', 'error', 'Tenés que iniciar sesión.');
  end if;
  select * into v_cod from codigos_plataforma
    where upper(codigo) = upper(btrim(p_codigo)) and activo;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'no_existe');
  end if;
  if v_cod.tipo <> 'descuento' then
    return jsonb_build_object('ok', false, 'motivo', 'es_regalo',
      'error', 'Ese código es de acceso directo, no de descuento: canjealo en el campo «¿Tenés un código?» y tu plan se activa al instante.');
  end if;
  if v_cod.plan <> p_plan then
    v_plan_nombre := case v_cod.plan when 'basico' then 'Básico' when 'pro' then 'Pro' else 'Premium' end;
    return jsonb_build_object('ok', false, 'motivo', 'plan_distinto',
      'error', 'Este código de descuento es para el plan ' || v_plan_nombre || '.');
  end if;
  select * into v_canje from codigos_canjes where codigo_id = v_cod.id and usuario_id = v_uid;
  if found then
    if v_canje.vence is not null and v_canje.vence <= now() then
      return jsonb_build_object('ok', false, 'motivo', 'vencido',
        'error', 'El descuento de este código ya venció para tu cuenta.');
    end if;
    return jsonb_build_object('ok', true, 'codigo_id', v_cod.id, 'codigo', v_cod.codigo,
      'pct', v_cod.descuento_pct, 'meses', v_cod.descuento_meses, 'vigente', true, 'vence', v_canje.vence);
  end if;
  select count(distinct usuario_id) into v_usos from codigos_canjes where codigo_id = v_cod.id;
  if v_cod.usos_max is not null and v_usos >= v_cod.usos_max then
    return jsonb_build_object('ok', false, 'motivo', 'sin_usos',
      'error', 'Este código ya alcanzó su límite de usos.');
  end if;
  return jsonb_build_object('ok', true, 'codigo_id', v_cod.id, 'codigo', v_cod.codigo,
    'pct', v_cod.descuento_pct, 'meses', v_cod.descuento_meses, 'vigente', false);
end $$;
grant execute on function public.validar_codigo_plan(text, text) to authenticated;

-- admin_resolver_solicitud_plan: al aprobar una solicitud con
-- codigo de descuento, registra el canje que abre la ventana
-- (solo la primera vez por cliente). Notificacion segun tenga
-- sitio (renovacion) o no (alta).
create or replace function public.admin_resolver_solicitud_plan(p_id uuid, p_aprobar boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_s record; v_plan_nombre text; v_ref uuid; v_a record; v_p record; v_previas int; v_pct numeric; v_cod record; v_tiene_sitio boolean;
begin
  if not public.es_admin_actual() then return jsonb_build_object('ok', false, 'error', 'solo admin'); end if;
  select * into v_s from public.solicitudes_planes where id = p_id;
  if not found then return jsonb_build_object('ok', false, 'error', 'no existe'); end if;
  if v_s.estado <> 'pendiente' then return jsonb_build_object('ok', false, 'error', 'ya resuelta'); end if;
  v_plan_nombre := case v_s.plan when 'basico' then 'Básico' when 'pro' then 'Pro' else 'Premium' end;
  if p_aprobar then
    perform set_config('app.desde_canje', '1', true);
    update public.perfiles set puede_crear_sitio = true, plan_pendiente = v_s.plan,
      plan_pendiente_dias = 30 where id = v_s.usuario_id;
    update public.solicitudes_planes set estado = 'aprobado', resuelto = now() where id = p_id;
    select exists (select 1 from public.sitios where dueno_id = v_s.usuario_id) into v_tiene_sitio;
    if v_tiene_sitio then
      insert into public.notificaciones (usuario_id, tipo, titulo, texto, url)
      values (v_s.usuario_id, 'acceso', '¡Tu plan ' || v_plan_nombre || ' se renovó!',
        'Aprobamos tu pago. Tu plan ' || v_plan_nombre || ' queda activo por 30 días más.',
        'panel.html#sitio');
    else
      insert into public.notificaciones (usuario_id, tipo, titulo, texto, url)
      values (v_s.usuario_id, 'acceso', '¡Tu plan ' || v_plan_nombre || ' está activo!',
        'Aprobamos tu pago. Ya podés crear tu sitio desde tu panel: queda con el plan ' || v_plan_nombre || ' por 30 días desde que lo crees.',
        'panel.html#sitio');
    end if;
    if v_s.codigo_id is not null then
      select * into v_cod from public.codigos_plataforma where id = v_s.codigo_id;
      if found and v_cod.tipo = 'descuento' then
        if not exists (select 1 from public.codigos_canjes where codigo_id = v_cod.id and usuario_id = v_s.usuario_id) then
          insert into public.codigos_canjes (codigo_id, usuario_id, sitio_id, vence)
          values (v_cod.id, v_s.usuario_id, null,
            case when v_cod.descuento_meses is null then null
                 else now() + make_interval(months => v_cod.descuento_meses) end);
        end if;
      end if;
    end if;
    select referido_afiliado_id into v_ref from public.perfiles where id = v_s.usuario_id;
    if v_ref is not null then
      select * into v_a from public.afiliados where id = v_ref and estado = 'aprobado';
      if found and v_a.usuario_id is distinct from v_s.usuario_id then
        select * into v_p from public.programas_afiliados where id = v_a.programa_id and scope = 'plataforma' and activo;
        if found then
          select count(*) into v_previas from public.comisiones
            where afiliado_id = v_a.id and cliente_id = v_s.usuario_id and origen = 'plan' and estado in ('confirmada','pagada');
          v_pct := case when v_previas = 0 then v_p.comision_pct else coalesce(v_p.comision_recurrente_pct, v_p.comision_pct) end;
          insert into public.comisiones (programa_id, afiliado_id, sitio_id, solicitud_plan_id, cliente_id, origen, descripcion, monto_base, pct, monto_comision, descuento, estado)
          values (v_p.id, v_a.id, null, p_id, v_s.usuario_id, 'plan',
            case when v_previas = 0 then 'Plan ' || v_plan_nombre || ' (primer pago)' else 'Plan ' || v_plan_nombre || ' (renovacion)' end,
            coalesce(v_s.monto, 0), v_pct, round(coalesce(v_s.monto, 0) * v_pct / 100.0, 2), 0, 'confirmada')
          on conflict do nothing;
          update public.solicitudes_planes set afiliado_id = v_a.id where id = p_id;
          if v_a.usuario_id is not null then
            insert into public.notificaciones (usuario_id, tipo, titulo, texto, url)
            values (v_a.usuario_id, 'acceso', '¡Nueva comision de afiliado!',
              'Un cliente tuyo pago el plan ' || v_plan_nombre || ' y sumaste una comision.', 'panel.html#afiliaciones');
          end if;
        end if;
      end if;
    end if;
  else
    update public.solicitudes_planes set estado = 'rechazado', resuelto = now() where id = p_id;
    insert into public.notificaciones (usuario_id, tipo, titulo, texto, url)
    values (v_s.usuario_id, 'compra_rechazada', 'No pudimos aprobar tu comprobante',
      'Revisamos el comprobante de tu plan ' || v_plan_nombre || ' y no pudimos aprobarlo. Escribinos por WhatsApp y lo resolvemos.',
      'panel.html#sitio');
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- admin_solicitudes_planes: suma el codigo aplicado (texto y %).
drop function if exists public.admin_solicitudes_planes();
create or replace function public.admin_solicitudes_planes()
returns table(id uuid, usuario_id uuid, nombre text, email text, plan text, monto numeric, whatsapp text, estado text, creado timestamp with time zone, codigo_txt text, codigo_pct int)
language plpgsql security definer set search_path = public as $$
begin
  if not public.es_admin_actual() then return; end if;
  return query
    select s.id, s.usuario_id, p.nombre, u.email::text, s.plan, s.monto, s.whatsapp, s.estado, s.creado, s.codigo_txt, s.codigo_pct
    from public.solicitudes_planes s
    join public.perfiles p on p.id = s.usuario_id
    join auth.users u on u.id = s.usuario_id
    order by (s.estado = 'pendiente') desc, s.creado desc;
end $$;

-- aplicar_plan_pendiente: la renovacion SUMA los dias al
-- vencimiento vigente (no lo pisa); el alta sigue igual.
create or replace function public.aplicar_plan_pendiente()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_p record;
  v_s record;
  v_vence timestamptz;
begin
  if v_uid is null then return jsonb_build_object('ok', false); end if;
  select * into v_p from perfiles where id = v_uid;
  if not found or v_p.plan_pendiente is null then
    return jsonb_build_object('ok', true, 'sin_pendiente', true);
  end if;
  select * into v_s from sitios where dueno_id = v_uid;
  if not found then return jsonb_build_object('ok', false, 'error', 'sin sitio'); end if;
  if v_p.plan_pendiente_dias is null then
    v_vence := null;
  elsif v_s.plan_vence is null then
    v_vence := now() + make_interval(days => v_p.plan_pendiente_dias);
  else
    v_vence := greatest(v_s.plan_vence, now()) + make_interval(days => v_p.plan_pendiente_dias);
  end if;
  perform set_config('app.desde_canje', '1', true);
  update sitios set plan = v_p.plan_pendiente, plan_vence = v_vence where id = v_s.id;
  update perfiles set plan_pendiente = null, plan_pendiente_dias = null where id = v_uid;
  return jsonb_build_object('ok', true, 'plan', v_p.plan_pendiente, 'vence', v_vence);
end $$;

select 'ok' as resultado;

-- ============================================================
-- Direcciones raiz (/<slug>) y slugs reservados (2026-12-02)
-- Los sitios viven en la raiz del dominio; estas palabras son
-- rutas de la plataforma o paginas futuras y ningun sitio puede
-- usarlas como direccion. La misma lista vive en el panel
-- (TW.SLUGS_RESERVADOS) y en middleware.js (SEO de la raiz).
-- ============================================================
CREATE OR REPLACE FUNCTION public.fn_slug_reservado() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF lower(NEW.slug) = ANY (ARRAY['panel','admin','sitio','producto','curso','documento','articulo','s','api','assets','sitemap','index','inicio','home','ingresar','login','registro','cuenta','salir','crear','planes','precios','ayuda','soporte','contacto','blog','novedades','afiliados','explorar','buscar','directorio','comunidad','terminos','privacidad','pagos','app','oficial','emprendika','tienda','nosotros','www','mail']) THEN
    RAISE EXCEPTION 'La direccion "%" esta reservada por la plataforma', NEW.slug;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_slug_reservado ON public.sitios;
CREATE TRIGGER trg_slug_reservado BEFORE INSERT OR UPDATE OF slug ON public.sitios
  FOR EACH ROW EXECUTE FUNCTION public.fn_slug_reservado();

-- ============================================================
-- Pagos automaticos de planes con Mercado Pago (2026-12-02)
-- Fase 1 de la pasarela: la plataforma cobra SUS planes con
-- Checkout Pro. La solicitud nace 'pendiente' con origen
-- 'mercadopago' y sin comprobante; el webhook del servidor
-- (api/mp/webhook) verifica el pago contra la API de MP y llama
-- resolver_solicitud_plan_mp, que aprueba con los mismos efectos
-- que admin_resolver_solicitud_plan (plan pendiente, notificacion,
-- canje del codigo de descuento y comision de afiliado).
-- ============================================================
alter table public.solicitudes_planes alter column archivo_url drop not null;
alter table public.solicitudes_planes add column if not exists origen text not null default 'comprobante';
alter table public.solicitudes_planes add column if not exists mp_preferencia_id text;
alter table public.solicitudes_planes add column if not exists mp_pago_id text;
alter table public.solicitudes_planes add column if not exists mp_estado text;
create unique index if not exists solicitudes_planes_mp_pago_uq
  on public.solicitudes_planes (mp_pago_id) where mp_pago_id is not null;

create or replace function public.resolver_solicitud_plan_mp(p_id uuid, p_pago_id text, p_monto numeric)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_s record; v_plan_nombre text; v_ref uuid; v_a record; v_p record; v_previas int; v_pct numeric; v_cod record; v_tiene_sitio boolean;
begin
  select * into v_s from public.solicitudes_planes where id = p_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'no existe'); end if;
  if v_s.estado = 'aprobado' then return jsonb_build_object('ok', true, 'ya', true); end if;
  if v_s.estado <> 'pendiente' then return jsonb_build_object('ok', false, 'error', 'ya resuelta'); end if;
  if v_s.origen <> 'mercadopago' then return jsonb_build_object('ok', false, 'error', 'origen invalido'); end if;
  if p_monto is null or abs(p_monto - coalesce(v_s.monto, 0)) > 1 then
    return jsonb_build_object('ok', false, 'error', 'monto no coincide');
  end if;
  v_plan_nombre := case v_s.plan when 'basico' then 'Básico' when 'pro' then 'Pro' else 'Premium' end;
  perform set_config('app.desde_canje', '1', true);
  update public.perfiles set puede_crear_sitio = true, plan_pendiente = v_s.plan,
    plan_pendiente_dias = 30 where id = v_s.usuario_id;
  update public.solicitudes_planes set estado = 'aprobado', resuelto = now(),
    mp_pago_id = p_pago_id, mp_estado = 'approved' where id = p_id;
  select exists (select 1 from public.sitios where dueno_id = v_s.usuario_id) into v_tiene_sitio;
  if v_tiene_sitio then
    insert into public.notificaciones (usuario_id, tipo, titulo, texto, url)
    values (v_s.usuario_id, 'acceso', '¡Tu plan ' || v_plan_nombre || ' se renovó!',
      'Tu pago con Mercado Pago se acreditó. Tu plan ' || v_plan_nombre || ' queda activo por 30 días más.',
      'panel.html#sitio');
  else
    insert into public.notificaciones (usuario_id, tipo, titulo, texto, url)
    values (v_s.usuario_id, 'acceso', '¡Tu plan ' || v_plan_nombre || ' está activo!',
      'Tu pago con Mercado Pago se acreditó. Ya podés crear tu sitio desde tu panel: queda con el plan ' || v_plan_nombre || ' por 30 días desde que lo crees.',
      'panel.html#sitio');
  end if;
  if v_s.codigo_id is not null then
    select * into v_cod from public.codigos_plataforma where id = v_s.codigo_id;
    if found and v_cod.tipo = 'descuento' then
      if not exists (select 1 from public.codigos_canjes where codigo_id = v_cod.id and usuario_id = v_s.usuario_id) then
        insert into public.codigos_canjes (codigo_id, usuario_id, sitio_id, vence)
        values (v_cod.id, v_s.usuario_id, null,
          case when v_cod.descuento_meses is null then null
               else now() + make_interval(months => v_cod.descuento_meses) end);
      end if;
    end if;
  end if;
  select referido_afiliado_id into v_ref from public.perfiles where id = v_s.usuario_id;
  if v_ref is not null then
    select * into v_a from public.afiliados where id = v_ref and estado = 'aprobado';
    if found and v_a.usuario_id is distinct from v_s.usuario_id then
      select * into v_p from public.programas_afiliados where id = v_a.programa_id and scope = 'plataforma' and activo;
      if found then
        select count(*) into v_previas from public.comisiones
          where afiliado_id = v_a.id and cliente_id = v_s.usuario_id and origen = 'plan' and estado in ('confirmada','pagada');
        v_pct := case when v_previas = 0 then v_p.comision_pct else coalesce(v_p.comision_recurrente_pct, v_p.comision_pct) end;
        insert into public.comisiones (programa_id, afiliado_id, sitio_id, solicitud_plan_id, cliente_id, origen, descripcion, monto_base, pct, monto_comision, descuento, estado)
        values (v_p.id, v_a.id, null, p_id, v_s.usuario_id, 'plan',
          case when v_previas = 0 then 'Plan ' || v_plan_nombre || ' (primer pago)' else 'Plan ' || v_plan_nombre || ' (renovacion)' end,
          coalesce(v_s.monto, 0), v_pct, round(coalesce(v_s.monto, 0) * v_pct / 100.0, 2), 0, 'confirmada')
        on conflict do nothing;
        update public.solicitudes_planes set afiliado_id = v_a.id where id = p_id;
        if v_a.usuario_id is not null then
          insert into public.notificaciones (usuario_id, tipo, titulo, texto, url)
          values (v_a.usuario_id, 'acceso', '¡Nueva comision de afiliado!',
            'Un cliente tuyo pago el plan ' || v_plan_nombre || ' y sumaste una comision.', 'panel.html#afiliaciones');
        end if;
      end if;
    end if;
  end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.resolver_solicitud_plan_mp(uuid, text, numeric) from public;
revoke all on function public.resolver_solicitud_plan_mp(uuid, text, numeric) from anon;
revoke all on function public.resolver_solicitud_plan_mp(uuid, text, numeric) from authenticated;
grant execute on function public.resolver_solicitud_plan_mp(uuid, text, numeric) to service_role;

-- admin_solicitudes_planes: suma origen y estado MP (para mostrar
-- «Mercado Pago» en vez del boton de comprobante).
drop function if exists public.admin_solicitudes_planes();
create or replace function public.admin_solicitudes_planes()
returns table(id uuid, usuario_id uuid, nombre text, email text, plan text, monto numeric, whatsapp text, estado text, creado timestamp with time zone, codigo_txt text, codigo_pct int, origen text, mp_estado text)
language plpgsql security definer set search_path = public as $$
begin
  if not public.es_admin_actual() then return; end if;
  return query
    select s.id, s.usuario_id, p.nombre, u.email::text, s.plan, s.monto, s.whatsapp, s.estado, s.creado, s.codigo_txt, s.codigo_pct, s.origen, s.mp_estado
    from public.solicitudes_planes s
    join public.perfiles p on p.id = s.usuario_id
    join auth.users u on u.id = s.usuario_id
    order by (s.estado = 'pendiente') desc, s.creado desc;
end $$;

select 'mp_fase1_ok' as resultado;
-- ============================================================
-- 2026-12-02: Fase 2 de Mercado Pago — cada tienda cobra con su
-- propio MP (OAuth). Tokens SOLO en el servidor: la tabla
-- mp_conexiones no tiene politicas para anon/authenticated; solo
-- el service_role de los endpoints la lee y escribe.
-- ============================================================
create table if not exists public.mp_conexiones (
  sitio_id uuid primary key references public.sitios (id) on delete cascade,
  mp_user_id bigint not null,
  access_token text not null,
  refresh_token text not null,
  public_key text,
  expira timestamptz,
  creado timestamptz not null default now(),
  actualizado timestamptz not null default now()
);
create index if not exists mp_conexiones_user on public.mp_conexiones (mp_user_id);
alter table public.mp_conexiones enable row level security;

-- Estados del flujo OAuth (anti-CSRF, un uso, vencen a los 30 min).
create table if not exists public.mp_oauth_states (
  state text primary key,
  usuario_id uuid not null references public.perfiles (id) on delete cascade,
  sitio_id uuid not null references public.sitios (id) on delete cascade,
  creado timestamptz not null default now()
);
alter table public.mp_oauth_states enable row level security;

-- Marca publica (segura de mostrar): la tienda acepta MP.
alter table public.sitios add column if not exists mp_conectado boolean not null default false;

-- Comprobantes de MP: nacen sin archivo (el pago lo confirma el
-- webhook) y guardan el rastro del pago como las solicitudes.
alter table public.comprobantes alter column archivo_url drop not null;
alter table public.comprobantes add column if not exists origen text not null default 'comprobante';
alter table public.comprobantes add column if not exists mp_preferencia_id text;
alter table public.comprobantes add column if not exists mp_pago_id text;
alter table public.comprobantes add column if not exists mp_estado text;
create unique index if not exists comprobantes_mp_pago_unico
  on public.comprobantes (mp_pago_id) where mp_pago_id is not null;

-- La solicitud al dueno («revisa su comprobante») no aplica a los
-- pagos de MP: ahi el aviso es la venta automatica del resolver.
create or replace function public.notificar_solicitud() returns trigger language plpgsql security definer set search_path = public as $$
declare v_dueno uuid; v_titulo text; v_nombre text; v_fecha date; v_hora time;
begin
  if coalesce(new.origen, 'comprobante') = 'mercadopago' then return new; end if;
  select dueno_id into v_dueno from public.sitios where id = new.sitio_id;
  if v_dueno is null or v_dueno = new.alumno_id then return new; end if;
  select nombre into v_nombre from public.perfiles where id = new.alumno_id;
  if new.curso_id is not null then select titulo into v_titulo from public.cursos where id = new.curso_id;
  elsif new.documento_id is not null then select titulo into v_titulo from public.documentos where id = new.documento_id;
  elsif new.producto_id is not null then select nombre into v_titulo from public.productos where id = new.producto_id;
  end if;
  if new.turno_id is not null then
    select fecha, hora into v_fecha, v_hora from public.turnos where id = new.turno_id;
    insert into public.notificaciones (usuario_id, tipo, titulo, texto, url) values (
      v_dueno, 'solicitud', 'Nueva solicitud de turno',
      coalesce(nullif(v_nombre, ''), 'Un usuario') || ' pidió el turno de «' || coalesce(v_titulo, 'un servicio') || '» para el ' || to_char(v_fecha, 'DD/MM/YYYY') || ' a las ' || to_char(v_hora, 'HH24:MI') || '. Revisá su comprobante.',
      'panel.html#turnos');
    return new;
  end if;
  insert into public.notificaciones (usuario_id, tipo, titulo, texto, url) values (
    v_dueno, 'solicitud', 'Nueva solicitud de compra',
    coalesce(nullif(v_nombre, ''), 'Un usuario') || ' quiere acceder a «' || coalesce(v_titulo, 'un ítem') || '». Revisá su comprobante.',
    'panel.html');
  return new;
end $$;

-- Resolver de pagos de MP sobre comprobantes: hace en SQL lo mismo
-- que el dueno al tocar «Aprobar» en el panel (accesos, suscripcion,
-- turno, y al final el estado, que dispara la notificacion al
-- comprador y la comision del afiliado). Idempotente.
create or replace function public.resolver_comprobante_mp(p_id uuid, p_pago_id text, p_monto numeric)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_c record; v_dueno uuid; v_nombre text; v_t record;
begin
  select * into v_c from public.comprobantes where id = p_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'comprobante inexistente'); end if;
  if v_c.estado = 'aprobado' then return jsonb_build_object('ok', true, 'ya', true); end if;
  if v_c.estado <> 'pendiente' then return jsonb_build_object('ok', false, 'error', 'no pendiente'); end if;
  if coalesce(v_c.origen, '') <> 'mercadopago' then return jsonb_build_object('ok', false, 'error', 'origen invalido'); end if;
  if v_c.monto is not null and abs(v_c.monto - p_monto) > 1 then return jsonb_build_object('ok', false, 'error', 'monto distinto'); end if;
  update public.comprobantes set mp_pago_id = p_pago_id, mp_estado = 'approved' where id = p_id;
  -- Accesos ANTES de aprobar (mismo orden que el panel: asi se
  -- disparan las notificaciones de «te dieron un acceso»).
  if v_c.curso_id is not null then
    insert into public.suscripciones (sitio_id, alumno_id, curso_id, estado)
    values (v_c.sitio_id, v_c.alumno_id, v_c.curso_id, 'activa')
    on conflict (alumno_id, curso_id) do update set estado = 'activa';
    insert into public.miembros (sitio_id, usuario_id, origen)
    select v_c.sitio_id, v_c.alumno_id, 'suscripcion'
    where not exists (select 1 from public.miembros m where m.sitio_id = v_c.sitio_id and m.usuario_id = v_c.alumno_id);
  end if;
  if v_c.documento_id is not null then
    insert into public.accesos_documentos (sitio_id, alumno_id, documento_id, estado)
    values (v_c.sitio_id, v_c.alumno_id, v_c.documento_id, 'activa')
    on conflict (alumno_id, documento_id) do update set estado = 'activa';
  end if;
  if v_c.producto_id is not null and v_c.turno_id is null then
    insert into public.accesos_productos (sitio_id, alumno_id, producto_id, estado)
    values (v_c.sitio_id, v_c.alumno_id, v_c.producto_id, 'activa')
    on conflict (alumno_id, producto_id) do update set estado = 'activa';
  end if;
  if v_c.turno_id is not null then
    select * into v_t from public.turnos where id = v_c.turno_id;
    if found and v_t.estado = 'disponible' then
      select nombre into v_nombre from public.perfiles where id = v_c.alumno_id;
      update public.turnos set estado = 'confirmado',
        cliente_nombre = coalesce(nullif(v_nombre, ''), 'Cliente'),
        cliente_whatsapp = v_c.whatsapp,
        nota = 'Reserva con pago aprobado (Mercado Pago)'
        where id = v_c.turno_id;
    elsif found then
      select dueno_id into v_dueno from public.sitios where id = v_c.sitio_id;
      if v_dueno is not null and v_dueno <> v_c.alumno_id then
        insert into public.notificaciones (usuario_id, tipo, titulo, texto, url) values (
          v_dueno, 'solicitud', 'Turno ocupado por otra reserva',
          'Se acreditó un pago con Mercado Pago, pero el turno elegido ya estaba ocupado por otra reserva aprobada antes. Escribile al cliente para ofrecerle otro horario.',
          'panel.html#turnos');
      end if;
    end if;
  end if;
  -- Aprobar: dispara notificar_comprobante (comprador) y la
  -- comision del afiliado (trg_comision_comprobante).
  update public.comprobantes set estado = 'aprobado' where id = p_id;
  select dueno_id into v_dueno from public.sitios where id = v_c.sitio_id;
  if v_dueno is not null and v_dueno <> v_c.alumno_id then
    insert into public.notificaciones (usuario_id, tipo, titulo, texto, url) values (
      v_dueno, 'acceso', 'Venta automática por Mercado Pago',
      'Se acreditó un pago en tu tienda y el acceso se activó solo. No tenés que hacer nada.',
      'panel.html');
  end if;
  return jsonb_build_object('ok', true);
end $$;
revoke execute on function public.resolver_comprobante_mp(uuid, text, numeric) from public, anon, authenticated;
grant execute on function public.resolver_comprobante_mp(uuid, text, numeric) to service_role;

select 'mp_fase2_ok' as resultado;

-- Diagnóstico del canje OAuth de MP (Fase 2): banderas sin tokens.
create table if not exists public.mp_debug (
  id bigint generated always as identity primary key,
  creado timestamptz not null default now(),
  datos jsonb
);
alter table public.mp_debug enable row level security;

-- ============================================================
-- Fase 3b: PayPal para tiendas (2026-12-03). Tablas pp_conexiones
-- (merchant_id de la tienda; solo service_role) y pp_referidos
-- (tracking del alta por partner referrals); sitios.pp_conectado;
-- comprobantes + pp_orden_id/pp_estado/monto_moneda/moneda_cobro
-- (índice único parcial sobre pp_orden_id); notificar_solicitud
-- también salta origen 'paypal'; función resolver_comprobante_pp
-- (espejo de la de MP; EXECUTE solo service_role). SQL aplicado:
-- ~/workspace/.tmp/pp_fase3b.sql. Todo el código vive en
-- api/mp/conexion.js (?prov=paypal&a=conectar-tienda|
-- confirmar-conexion|estado-conexion|desconectar-tienda|
-- crear-pago-item|capturar-item) por el tope de 12 funciones.
-- =====================================================================
-- Fase 3a: PayPal para planes (2026-12-03). Columnas propias en
-- solicitudes_planes (origen 'paypal'); PayPal no procesa ARS, el
-- cobro va en USD (config planes_precios_usd) y monto guarda el
-- equivalente ARS de lista. El resolver espeja al de MP. La
-- función resolver_solicitud_plan_pp vive aplicada en la base
-- (script ~/workspace/.tmp/pp_fase3a.sql) y el endpoint es
-- api/mp/conexion.js?prov=paypal (una función más rompería el
-- tope de 12 del plan Hobby: ?a=crear-orden-plan | capturar |
-- webhook). Interruptor: config paypal_planes_activo.
alter table public.solicitudes_planes add column if not exists pp_orden_id text;
alter table public.solicitudes_planes add column if not exists pp_estado text;
alter table public.solicitudes_planes add column if not exists monto_usd numeric;
create unique index if not exists solicitudes_planes_pp_orden_uniq
  on public.solicitudes_planes (pp_orden_id) where pp_orden_id is not null;

-- 2026-12-03: SEO personalizado en articulos (titulo, descripcion e imagen para compartir),
-- con pagina propia /articulo/<sitio>/<slug> indexable y presente en el sitemap.
alter table public.articulos add column if not exists seo_titulo text;
alter table public.articulos add column if not exists seo_descripcion text;
alter table public.articulos add column if not exists og_imagen_url text;

-- 2026-12-04: pago automatico (MP/PayPal de la tienda) OPCIONAL por item.
-- Ademas la zona de pago publica se unifico: un solo boton «Pagar» cuyo
-- modal despliega las opciones (automatico por pais + manuales +
-- comprobante); el servidor rechaza el pago automatico si esta apagado.
alter table public.productos add column if not exists pago_auto boolean not null default true;
alter table public.cursos add column if not exists pago_auto boolean not null default true;
alter table public.documentos add column if not exists pago_auto boolean not null default true;

-- 2026-12-04: bloque «Que vas a aprender» en la pagina del curso
-- (auditoria CRO: resultados en vinetas, campo opcional por curso).
alter table cursos add column if not exists aprendizajes text;


-- 2026-12-04: cupos de alumnos por plan (estandar de plataformas).
-- limites.alumnos / limites.manuales en planes_config (Premium
-- 500/20, Pro 5000/100, Basico 0/0; null = sin limite). El alumno
-- manual cuenta igual que el que pago en el total; la puerta manual
-- tiene sub-cupo propio. Lo hace cumplir la RPC
-- otorgar_acceso_curso (security definer, definicion aplicada en
-- vivo el 2026-12-04) al dar accesos desde el editor del curso.

-- ============================================================
-- 2026-12-04: INTENTO DE PAGO SIN COMPLETAR (planes y tiendas)
-- La solicitud/comprobante nace al crear la orden en la pasarela;
-- si el visitante abandona sin pagar, NO es un pago en curso:
--   planes:  origen paypal con pp_estado 'created', o
--            mercadopago con mp_estado null.
--   tiendas: la misma regla sobre comprobantes.
-- Esos renglones no se anuncian al comprador (ni cartel de planes
-- ni "En espera" en Mis compras), no se listan ni cuentan en el
-- Admin (admin_solicitudes_planes los excluye si estan
-- pendientes), no se pueden aprobar a mano
-- (admin_resolver_solicitud_plan los rechaza; la lista del dueno
-- no muestra Aprobar y el handler tiene la misma guarda), y no
-- cuentan en badge/Hoy/estadisticas (ventas_pendientes) de la
-- tienda. La limpieza al reintentar ya existia en los endpoints.
-- ============================================================

-- 2026-12-04: precio internacional manual por item y PayPal desactivable.
-- productos/cursos/documentos.precio_usd: precio EXACTO en dolares que
-- cobra PayPal (si es null, el cobro en USD sale de la conversion por la
-- cotizacion de la tienda). productos.pp_activo: el dueno puede apagar
-- PayPal por item (fisicos que no envia al exterior, servicios locales);
-- no afecta a Mercado Pago ni a los metodos manuales.
alter table productos add column if not exists precio_usd numeric;
alter table productos add column if not exists pp_activo boolean not null default true;
alter table productos add column if not exists mp_activo boolean not null default true;
alter table cursos add column if not exists precio_usd numeric;
alter table documentos add column if not exists precio_usd numeric;

-- ============================================================
-- 2026-12-04 · Períodos de planes (trimestral / semestral / anual)
-- Columna dias en la solicitud: los tres resolvedores
-- (admin_resolver_solicitud_plan, resolver_solicitud_plan_mp y
-- resolver_solicitud_plan_pp, esta última vive solo en la base)
-- otorgan coalesce(v_s.dias, 30) días y la notificación nombra el
-- período («3 meses», «6 meses», «1 año»). admin_solicitudes_planes
-- devuelve también dias. Los precios por período viven en la clave
-- de config «planes_periodos»: {plan: {"3": {ars, usd}, "6": {...},
-- "12": {...}}}; el mensual sigue en planes_config/planes_precios
-- (+ planes_precios_usd). Sin precio cargado para un período, ese
-- período no se ofrece para ese plan.
alter table public.solicitudes_planes add column if not exists dias int;

-- ============================================================
-- 2026-12-04 · Landing de ventas por ítem (Opción B)
-- Cada producto/servicio, curso o documento puede elegir
-- estilo_pagina = 'landing' en vez de la clásica: página larga de
-- alta conversión (promesa, beneficios, qué incluye, testimonios
-- del ítem, garantía en palabras y FAQ) con los campos landing_*.
-- Solo se aplica en sitios Premium/Pro (lo controla el renderer);
-- la clásica sigue siendo la predeterminada.
alter table public.productos add column if not exists estilo_pagina text not null default 'clasica';
alter table public.productos add column if not exists landing_promesa text;
alter table public.productos add column if not exists landing_beneficios text;
alter table public.productos add column if not exists landing_incluye text;
alter table public.productos add column if not exists landing_garantia text;
alter table public.productos add column if not exists landing_faq text;
alter table public.productos add column if not exists landing_testimonios text;
alter table public.cursos add column if not exists estilo_pagina text not null default 'clasica';
alter table public.cursos add column if not exists landing_promesa text;
alter table public.cursos add column if not exists landing_beneficios text;
alter table public.cursos add column if not exists landing_incluye text;
alter table public.cursos add column if not exists landing_garantia text;
alter table public.cursos add column if not exists landing_faq text;
alter table public.cursos add column if not exists landing_testimonios text;
alter table public.documentos add column if not exists estilo_pagina text not null default 'clasica';
alter table public.documentos add column if not exists landing_promesa text;
alter table public.documentos add column if not exists landing_beneficios text;
alter table public.documentos add column if not exists landing_incluye text;
alter table public.documentos add column if not exists landing_garantia text;
alter table public.documentos add column if not exists landing_faq text;
alter table public.documentos add column if not exists landing_testimonios text;

-- 2026-12-04 · Landing de ventas: interruptores por bloque
-- (landing_ver_*) en las tres tablas de ítems — apagar un bloque
-- lo oculta sin borrar su contenido — y testimonios estructurados:
-- landing_testimonios pasa a guardar un JSON [{texto, nombre, foto}]
-- (el renderer sigue aceptando el formato texto legado).
alter table public.productos add column if not exists landing_ver_beneficios boolean not null default true;
alter table public.productos add column if not exists landing_ver_incluye boolean not null default true;
alter table public.productos add column if not exists landing_ver_testimonios boolean not null default true;
alter table public.productos add column if not exists landing_ver_garantia boolean not null default true;
alter table public.productos add column if not exists landing_ver_faq boolean not null default true;
alter table public.cursos add column if not exists landing_ver_beneficios boolean not null default true;
alter table public.cursos add column if not exists landing_ver_incluye boolean not null default true;
alter table public.cursos add column if not exists landing_ver_testimonios boolean not null default true;
alter table public.cursos add column if not exists landing_ver_garantia boolean not null default true;
alter table public.cursos add column if not exists landing_ver_faq boolean not null default true;
alter table public.documentos add column if not exists landing_ver_beneficios boolean not null default true;
alter table public.documentos add column if not exists landing_ver_incluye boolean not null default true;
alter table public.documentos add column if not exists landing_ver_testimonios boolean not null default true;
alter table public.documentos add column if not exists landing_ver_garantia boolean not null default true;
alter table public.documentos add column if not exists landing_ver_faq boolean not null default true;

-- 2026-12-12 · Reserva de turno sin registro obligatorio (invitado):
-- comprobantes.alumno_id pasa a nullable y suma contacto_nombre /
-- contacto_email; turnos suma cliente_email. reservar_turno acepta
-- WhatsApp O correo (p_email). RPC enviar_comprobante_turno_invitado
-- (security definer, anon) registra el comprobante manual del
-- invitado validando turno disponible y servicio cobrable.
-- notificar_comprobante salta si no hay alumno; notificar_solicitud
-- usa contacto_nombre; resolver_comprobante_mp/pp confirman el turno
-- con contacto_nombre/contacto_email y solo otorgan accesos si hay
-- alumno. El pago automatico invitado solo se acepta con turno_id +
-- nombre + WhatsApp o correo (api/mp/crear-pago-item.js y PayPal en
-- api/mp/conexion.js); la firma de subida invitada exige turno
-- disponible (api/firmar-comprobante.js).
alter table public.comprobantes alter column alumno_id drop not null;
alter table public.comprobantes add column if not exists contacto_nombre text;
alter table public.comprobantes add column if not exists contacto_email text;
alter table public.turnos add column if not exists cliente_email text;

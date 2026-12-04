/** Esquemas de ejemplo para probar el diagrama sin tener SQL a mano. */
export const SAMPLES: { id: string; name: string; hint: string; sql: string }[] = [
  {
    id: "tienda",
    name: "Tienda online",
    hint: "PostgreSQL · 8 tablas",
    sql: `-- Tienda online (PostgreSQL)
CREATE TABLE clientes (
  id          bigserial PRIMARY KEY,
  nombre      varchar(120) NOT NULL,
  email       varchar(255) NOT NULL UNIQUE,
  telefono    varchar(20),
  creado_en   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE direcciones (
  id          bigserial PRIMARY KEY,
  cliente_id  bigint NOT NULL REFERENCES clientes (id) ON DELETE CASCADE,
  ciudad      varchar(80) NOT NULL,
  linea       text NOT NULL,
  principal   boolean NOT NULL DEFAULT false
);

CREATE TABLE categorias (
  id          serial PRIMARY KEY,
  nombre      varchar(80) NOT NULL UNIQUE,
  padre_id    integer REFERENCES categorias (id)
);

CREATE TABLE productos (
  id            bigserial PRIMARY KEY,
  categoria_id  integer NOT NULL REFERENCES categorias (id),
  sku           varchar(40) NOT NULL UNIQUE,
  nombre        varchar(160) NOT NULL,
  precio        numeric(12,2) NOT NULL CHECK (precio >= 0),
  stock         integer NOT NULL DEFAULT 0
);

CREATE TABLE pedidos (
  id            bigserial PRIMARY KEY,
  cliente_id    bigint NOT NULL,
  direccion_id  bigint,
  estado        varchar(20) NOT NULL DEFAULT 'pendiente',
  total         numeric(12,2) NOT NULL,
  creado_en     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_pedidos_cliente FOREIGN KEY (cliente_id) REFERENCES clientes (id),
  CONSTRAINT fk_pedidos_direccion FOREIGN KEY (direccion_id) REFERENCES direcciones (id) ON DELETE SET NULL
);

CREATE TABLE pedido_items (
  pedido_id    bigint NOT NULL REFERENCES pedidos (id) ON DELETE CASCADE,
  producto_id  bigint NOT NULL REFERENCES productos (id),
  cantidad     integer NOT NULL,
  precio       numeric(12,2) NOT NULL,
  PRIMARY KEY (pedido_id, producto_id)
);

CREATE TABLE pagos (
  id          bigserial PRIMARY KEY,
  pedido_id   bigint NOT NULL UNIQUE REFERENCES pedidos (id),
  metodo      varchar(30) NOT NULL,
  referencia  varchar(80),
  pagado_en   timestamptz
);

CREATE TABLE resenas (
  id           bigserial PRIMARY KEY,
  producto_id  bigint NOT NULL REFERENCES productos (id) ON DELETE CASCADE,
  cliente_id   bigint NOT NULL REFERENCES clientes (id),
  estrellas    smallint NOT NULL CHECK (estrellas BETWEEN 1 AND 5),
  comentario   text
);

COMMENT ON TABLE pagos IS 'Un pago por pedido';
`,
  },
  {
    id: "blog",
    name: "Blog",
    hint: "MySQL · 6 tablas",
    sql: `-- Blog (MySQL)
CREATE TABLE \`users\` (
  \`id\` int unsigned NOT NULL AUTO_INCREMENT,
  \`username\` varchar(50) NOT NULL,
  \`email\` varchar(255) NOT NULL,
  \`role\` enum('admin','editor','reader') NOT NULL DEFAULT 'reader',
  \`created_at\` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  UNIQUE KEY \`uq_users_email\` (\`email\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE \`profiles\` (
  \`user_id\` int unsigned NOT NULL,
  \`bio\` text,
  \`avatar_url\` varchar(500) DEFAULT NULL,
  PRIMARY KEY (\`user_id\`),
  CONSTRAINT \`fk_profiles_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE \`posts\` (
  \`id\` int unsigned NOT NULL AUTO_INCREMENT,
  \`author_id\` int unsigned NOT NULL,
  \`title\` varchar(200) NOT NULL,
  \`slug\` varchar(200) NOT NULL,
  \`body\` longtext NOT NULL,
  \`published_at\` datetime DEFAULT NULL,
  PRIMARY KEY (\`id\`),
  UNIQUE KEY \`uq_posts_slug\` (\`slug\`),
  KEY \`idx_posts_author\` (\`author_id\`),
  CONSTRAINT \`fk_posts_author\` FOREIGN KEY (\`author_id\`) REFERENCES \`users\` (\`id\`)
) ENGINE=InnoDB;

CREATE TABLE \`comments\` (
  \`id\` int unsigned NOT NULL AUTO_INCREMENT,
  \`post_id\` int unsigned NOT NULL,
  \`user_id\` int unsigned DEFAULT NULL,
  \`parent_id\` int unsigned DEFAULT NULL,
  \`body\` text NOT NULL,
  PRIMARY KEY (\`id\`),
  CONSTRAINT \`fk_comments_post\` FOREIGN KEY (\`post_id\`) REFERENCES \`posts\` (\`id\`) ON DELETE CASCADE,
  CONSTRAINT \`fk_comments_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`) ON DELETE SET NULL,
  CONSTRAINT \`fk_comments_parent\` FOREIGN KEY (\`parent_id\`) REFERENCES \`comments\` (\`id\`)
) ENGINE=InnoDB;

CREATE TABLE \`tags\` (
  \`id\` int unsigned NOT NULL AUTO_INCREMENT,
  \`name\` varchar(40) NOT NULL,
  PRIMARY KEY (\`id\`),
  UNIQUE KEY \`uq_tags_name\` (\`name\`)
) ENGINE=InnoDB;

CREATE TABLE \`post_tags\` (
  \`post_id\` int unsigned NOT NULL,
  \`tag_id\` int unsigned NOT NULL,
  PRIMARY KEY (\`post_id\`,\`tag_id\`),
  CONSTRAINT \`fk_pt_post\` FOREIGN KEY (\`post_id\`) REFERENCES \`posts\` (\`id\`) ON DELETE CASCADE,
  CONSTRAINT \`fk_pt_tag\` FOREIGN KEY (\`tag_id\`) REFERENCES \`tags\` (\`id\`) ON DELETE CASCADE
) ENGINE=InnoDB;
`,
  },
  {
    id: "saas",
    name: "SaaS multi-empresa",
    hint: "SQL Server · 6 tablas",
    sql: `-- SaaS multi-empresa (SQL Server)
CREATE TABLE [dbo].[Empresas] (
  [Id] INT IDENTITY(1,1) NOT NULL,
  [Nombre] NVARCHAR(150) NOT NULL,
  [Nit] NVARCHAR(20) NOT NULL,
  [Plan] NVARCHAR(20) NOT NULL DEFAULT ('basico'),
  CONSTRAINT [PK_Empresas] PRIMARY KEY CLUSTERED ([Id] ASC),
  CONSTRAINT [UQ_Empresas_Nit] UNIQUE ([Nit])
);
GO
CREATE TABLE [dbo].[Usuarios] (
  [Id] INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
  [EmpresaId] INT NOT NULL,
  [Correo] NVARCHAR(255) NOT NULL,
  [Activo] BIT NOT NULL DEFAULT (1)
);
GO
CREATE TABLE [dbo].[Roles] (
  [Id] INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
  [EmpresaId] INT NOT NULL,
  [Nombre] NVARCHAR(60) NOT NULL
);
GO
CREATE TABLE [dbo].[UsuarioRoles] (
  [UsuarioId] INT NOT NULL,
  [RolId] INT NOT NULL,
  CONSTRAINT [PK_UsuarioRoles] PRIMARY KEY ([UsuarioId], [RolId])
);
GO
CREATE TABLE [dbo].[Suscripciones] (
  [Id] UNIQUEIDENTIFIER NOT NULL DEFAULT NEWID() PRIMARY KEY,
  [EmpresaId] INT NOT NULL,
  [Inicio] DATETIME2 NOT NULL,
  [Fin] DATETIME2 NULL,
  [Valor] DECIMAL(18,2) NOT NULL
);
GO
CREATE TABLE [dbo].[Auditoria] (
  [Id] BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
  [UsuarioId] INT NULL,
  [Accion] NVARCHAR(100) NOT NULL,
  [Fecha] DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
);
GO
ALTER TABLE [dbo].[Usuarios] WITH CHECK ADD CONSTRAINT [FK_Usuarios_Empresas] FOREIGN KEY ([EmpresaId]) REFERENCES [dbo].[Empresas] ([Id]);
ALTER TABLE [dbo].[Roles] ADD CONSTRAINT [FK_Roles_Empresas] FOREIGN KEY ([EmpresaId]) REFERENCES [dbo].[Empresas] ([Id]);
ALTER TABLE [dbo].[UsuarioRoles] ADD CONSTRAINT [FK_UR_Usuarios] FOREIGN KEY ([UsuarioId]) REFERENCES [dbo].[Usuarios] ([Id]) ON DELETE CASCADE;
ALTER TABLE [dbo].[UsuarioRoles] ADD CONSTRAINT [FK_UR_Roles] FOREIGN KEY ([RolId]) REFERENCES [dbo].[Roles] ([Id]);
ALTER TABLE [dbo].[Suscripciones] ADD CONSTRAINT [FK_Suscripciones_Empresas] FOREIGN KEY ([EmpresaId]) REFERENCES [dbo].[Empresas] ([Id]);
ALTER TABLE [dbo].[Auditoria] ADD CONSTRAINT [FK_Auditoria_Usuarios] FOREIGN KEY ([UsuarioId]) REFERENCES [dbo].[Usuarios] ([Id]) ON DELETE SET NULL;
`,
  },
  {
    id: "inventario",
    name: "Inventario sin FKs",
    hint: "SQLite · prueba “Sugerir relaciones”",
    sql: `-- Inventario (SQLite) sin llaves foráneas declaradas:
-- usa "Sugerir relaciones" para detectarlas por el nombre de las columnas.
CREATE TABLE bodegas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL,
  ciudad TEXT
);

CREATE TABLE proveedores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  razon_social TEXT NOT NULL,
  nit TEXT UNIQUE
);

CREATE TABLE articulos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  proveedor_id INTEGER NOT NULL,
  codigo TEXT NOT NULL UNIQUE,
  descripcion TEXT
);

CREATE TABLE existencias (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  bodega_id INTEGER NOT NULL,
  articulo_id INTEGER NOT NULL,
  cantidad INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE movimientos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  existencia_id INTEGER NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('entrada', 'salida')),
  cantidad INTEGER NOT NULL,
  fecha TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
`,
  },
];

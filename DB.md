-- WARNING: This schema is for context only and is not meant to be run.
-- Table order and constraints may not be valid for execution.

CREATE TABLE public.contratantes (
id uuid NOT NULL DEFAULT gen_random_uuid(),
nombre_completo text NOT NULL,
telefono text,
email text,
relacion_con_adulto text,
plan_contratado text CHECK (plan_contratado = ANY (ARRAY['basico'::text, 'completo'::text, 'familia_plus'::text])),
estado_membresia text CHECK (estado_membresia = ANY (ARRAY['prueba'::text, 'activo'::text, 'vencido'::text, 'cancelado'::text])),
fecha_inicio_prueba date,
fecha_inicio_pago date,
fecha_renovacion date,
stripe_id text,
created_at timestamp with time zone DEFAULT now(),
CONSTRAINT contratantes_pkey PRIMARY KEY (id)
);
CREATE TABLE public.usuarios (
id uuid NOT NULL DEFAULT gen_random_uuid(),
nombre text NOT NULL,
apodo text,
telefono_whatsapp text NOT NULL UNIQUE,
edad integer,
ciudad text,
condicion_medica text,
modos_activos ARRAY,
nombre_asistente text,
arquetipo text CHECK (arquetipo = ANY (ARRAY['lia'::text, 'leo'::text])),
genero_voz text CHECK (genero_voz = ANY (ARRAY['hombre'::text, 'mujer'::text])),
elevenlabs_voice_id text,
activo boolean DEFAULT true,
contratante_id uuid,
created_at timestamp with time zone DEFAULT now(),
contexto_llamada_actual text,
CONSTRAINT usuarios_pkey PRIMARY KEY (id),
CONSTRAINT usuarios_contratante_id_fkey FOREIGN KEY (contratante_id) REFERENCES public.contratantes(id)
);
CREATE TABLE public.cuidadores (
id uuid NOT NULL DEFAULT gen_random_uuid(),
nombre text NOT NULL,
telefono_whatsapp text NOT NULL,
relacion text,
nivel_escalacion text CHECK (nivel_escalacion = ANY (ARRAY['primario'::text, 'secundario'::text])),
recibe_alertas_riesgo boolean DEFAULT true,
recibe_resumen_diario boolean DEFAULT false,
usuario_id uuid,
created_at timestamp with time zone DEFAULT now(),
prioridad smallint,
CONSTRAINT cuidadores_pkey PRIMARY KEY (id),
CONSTRAINT cuidadores_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES public.usuarios(id)
);
CREATE TABLE public.recordatorios (
id uuid NOT NULL DEFAULT gen_random_uuid(),
nombre text NOT NULL,
tipo text CHECK (tipo = ANY (ARRAY['medicamento'::text, 'recordatorio_general'::text, 'objeto'::text, 'cita_medica'::text])),
descripcion text,
horario time without time zone,
dias_semana ARRAY,
criticidad text CHECK (criticidad = ANY (ARRAY['alta'::text, 'media'::text, 'baja'::text, 'no_aplica'::text])),
activo boolean DEFAULT true,
usuario_id uuid,
created_at timestamp with time zone DEFAULT now(),
CONSTRAINT recordatorios_pkey PRIMARY KEY (id),
CONSTRAINT recordatorios_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES public.usuarios(id)
);
CREATE TABLE public.memoria_usuario (
id uuid NOT NULL DEFAULT gen_random_uuid(),
usuario_id uuid,
categoria text CHECK (categoria = ANY (ARRAY['gusto'::text, 'historia'::text, 'familia'::text, 'lugar'::text, 'frase'::text, 'logro'::text, 'mascota'::text, 'salud'::text, 'evento_reciente'::text])),
contenido text NOT NULL,
origen text CHECK (origen = ANY (ARRAY['usuario'::text, 'familia'::text, 'onboarding'::text])),
created_at timestamp with time zone DEFAULT now(),
agente_origen text,
CONSTRAINT memoria_usuario_pkey PRIMARY KEY (id),
CONSTRAINT memoria_usuario_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES public.usuarios(id)
);
CREATE TABLE public.bitacora (
id uuid NOT NULL DEFAULT gen_random_uuid(),
usuario_id uuid,
modo_activado text,
mensaje_usuario text,
respuesta_asistente text,
intencion_detectada text CHECK (intencion_detectada = ANY (ARRAY['confirmacion'::text, 'posposicion'::text, 'riesgo'::text, 'platica'::text, 'juego'::text, 'historia'::text, 'otro'::text])),
alerta_generada boolean DEFAULT false,
created_at timestamp with time zone DEFAULT now(),
arquetipo text,
CONSTRAINT bitacora_pkey PRIMARY KEY (id),
CONSTRAINT bitacora_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES public.usuarios(id)
);
CREATE TABLE public.historia_vida (
id uuid NOT NULL DEFAULT gen_random_uuid(),
usuario_id uuid,
capitulo text,
contenido text,
validado_por_usuario boolean DEFAULT false,
created_at timestamp with time zone DEFAULT now(),
CONSTRAINT historia_vida_pkey PRIMARY KEY (id),
CONSTRAINT historia_vida_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES public.usuarios(id)
);
CREATE TABLE public.alertas_bienestar (
id uuid NOT NULL DEFAULT gen_random_uuid(),
usuario_id uuid NOT NULL,
tipo text NOT NULL DEFAULT 'sin_contacto_48h'::text,
mensaje text NOT NULL,
resuelta boolean NOT NULL DEFAULT false,
created_at timestamp with time zone NOT NULL DEFAULT now(),
CONSTRAINT alertas_bienestar_pkey PRIMARY KEY (id),
CONSTRAINT alertas_bienestar_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES public.usuarios(id)
);
CREATE TABLE public.feedback (
id uuid NOT NULL DEFAULT gen_random_uuid(),
usuario_id uuid,
tipo text NOT NULL DEFAULT 'queja'::text CHECK (tipo = ANY (ARRAY['queja'::text, 'sugerencia'::text, 'elogio'::text, 'fallo_tecnico'::text])),
contenido text NOT NULL,
motivo text,
origen text NOT NULL DEFAULT 'in_call'::text CHECK (origen = ANY (ARRAY['in_call'::text, 'post_call'::text, 'whatsapp'::text])),
call_id text,
sentimiento text CHECK (sentimiento = ANY (ARRAY['positivo'::text, 'neutral'::text, 'negativo'::text, 'frustracion'::text, 'confusion'::text])),
resuelta boolean NOT NULL DEFAULT false,
created_at timestamp with time zone NOT NULL DEFAULT now(),
CONSTRAINT feedback_pkey PRIMARY KEY (id),
CONSTRAINT feedback_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES public.usuarios(id)
);
CREATE TABLE public.historial_creditos (
id uuid NOT NULL DEFAULT gen_random_uuid(),
usados bigint NOT NULL,
total bigint NOT NULL,
created_at timestamp with time zone NOT NULL DEFAULT now(),
CONSTRAINT historial_creditos_pkey PRIMARY KEY (id)
);
CREATE TABLE public.logs (
id uuid NOT NULL DEFAULT gen_random_uuid(),
nivel text NOT NULL,
servicio text NOT NULL,
mensaje text NOT NULL,
contexto jsonb,
created_at timestamp with time zone NOT NULL DEFAULT now(),
CONSTRAINT logs_pkey PRIMARY KEY (id)
);

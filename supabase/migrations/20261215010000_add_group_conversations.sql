ALTER TABLE public.lumen_conversations ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'direct';
ALTER TABLE public.lumen_conversations ADD COLUMN IF NOT EXISTS title text NOT NULL DEFAULT '';

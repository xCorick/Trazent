-- tasks.client_id: UUID the web panel generates when it creates a task (also offline, from its queue).
-- If the response is lost and the panel sends the same task again, the API returns the existing one
-- instead of creating a duplicate, like attendances and evidences. Optional: older tasks don't have it.

ALTER TABLE public.tasks ADD COLUMN client_id uuid;

CREATE UNIQUE INDEX ux_tasks_client_id ON public.tasks USING btree (client_id);

COMMENT ON COLUMN public.tasks.client_id IS 'UUID generado por el panel al crear la tarea; evita duplicarla si se reenvía. Opcional.';

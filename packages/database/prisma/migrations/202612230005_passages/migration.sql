BEGIN;
CREATE TABLE public.assistant_passages (
 workspace_id uuid NOT NULL,
 assistant_id uuid NOT NULL,
 revision integer NOT NULL,
 source_id uuid NOT NULL DEFAULT gen_random_uuid(),
 kind text NOT NULL CHECK(kind IN ('document','faq')),
 title text NOT NULL,
 content text NOT NULL CHECK(length(content) BETWEEN 1 AND 600),
 terms text[] NOT NULL,
 PRIMARY KEY(workspace_id,assistant_id,revision,source_id),
 FOREIGN KEY(workspace_id,assistant_id,revision) REFERENCES public.assistant_versions(workspace_id,assistant_id,revision) ON DELETE CASCADE
);
ALTER TABLE public.assistant_passages ENABLE ROW LEVEL SECURITY;
CREATE POLICY passage_scope ON public.assistant_passages FOR SELECT TO echo_identity USING (
 workspace_id::text=current_setting('echo.workspace_id',true) AND (SELECT public.assistant_limit()) IS NOT NULL
);
GRANT SELECT ON public.assistant_passages TO echo_identity;
CREATE INDEX passage_terms ON public.assistant_passages USING gin(terms);

-- Keep Devanagari vowel marks intact even on a database with the C locale.
CREATE FUNCTION public.passage_terms(input text) RETURNS text[]
 LANGUAGE sql IMMUTABLE STRICT SET search_path=pg_catalog AS $$
 SELECT array_remove(regexp_split_to_array(lower(normalize(input,NFC)) COLLATE "C", '[[:space:][:punct:]।॥“”‘’–—]+'), '')
$$;
REVOKE ALL ON FUNCTION public.passage_terms(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.passage_terms(text) TO echo_identity;

-- Ignore cut words at both edges. The 160-character overlap exceeds the query limit.
CREATE FUNCTION public.passage_window(body text, pos integer) RETURNS text
 LANGUAGE plpgsql IMMUTABLE STRICT SET search_path=pg_catalog AS $$
DECLARE
 part text := substr(body,pos,600);
 word_pattern constant text := '[^[:space:][:punct:]।॥“”‘’–—]';
BEGIN
 IF pos>1 AND substr(body,pos-1,1) COLLATE "C" ~ word_pattern THEN
   part := regexp_replace(part COLLATE "C",'^'||word_pattern||'+','');
 END IF;
 IF substr(body,pos+600,1) COLLATE "C" ~ word_pattern THEN
   part := regexp_replace(part COLLATE "C",word_pattern||'+$','');
 END IF;
 RETURN part;
END $$;
REVOKE ALL ON FUNCTION public.passage_window(text,integer) FROM PUBLIC;

-- Synchronous projection for bounded text snapshots. Only the trigger can replace it.
CREATE FUNCTION public.index_assistant(snapshot public.assistant_versions) RETURNS void
 LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 DELETE FROM public.assistant_passages
 WHERE workspace_id=snapshot.workspace_id AND assistant_id=snapshot.assistant_id;

 INSERT INTO public.assistant_passages(workspace_id,assistant_id,revision,kind,title,content,terms)
 SELECT snapshot.workspace_id,snapshot.assistant_id,snapshot.revision,'document',doc->>'title',part,public.passage_terms(part)
 FROM jsonb_array_elements(snapshot.profile->'documents') doc
 CROSS JOIN LATERAL generate_series(1,greatest(1,length(doc->>'text')-160),440) pos
 CROSS JOIN LATERAL (SELECT public.passage_window(doc->>'text',pos) AS part) fragment
 WHERE btrim(part)<>''
 UNION ALL
 SELECT snapshot.workspace_id,snapshot.assistant_id,snapshot.revision,'faq',faq->>'question',faq->>'answer',
 public.passage_terms((faq->>'question')||' '||(faq->>'answer'))
 FROM jsonb_array_elements(snapshot.profile->'faqs') faq;
END $$;
REVOKE ALL ON FUNCTION public.index_assistant(public.assistant_versions) FROM PUBLIC;

CREATE FUNCTION public.refresh_assistant_passages() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF NOT EXISTS(SELECT FROM public.assistant_versions
    WHERE workspace_id=NEW.workspace_id AND assistant_id=NEW.assistant_id AND revision>NEW.revision) THEN
   PERFORM public.index_assistant(NEW);
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.refresh_assistant_passages() FROM PUBLIC;
CREATE TRIGGER index_publication AFTER INSERT ON public.assistant_versions
 FOR EACH ROW EXECUTE FUNCTION public.refresh_assistant_passages();

DO $$
DECLARE snapshot public.assistant_versions;
BEGIN
 FOR snapshot IN SELECT DISTINCT ON (workspace_id,assistant_id) * FROM public.assistant_versions
 ORDER BY workspace_id,assistant_id,revision DESC LOOP
   PERFORM public.index_assistant(snapshot);
 END LOOP;
END $$;
COMMIT;

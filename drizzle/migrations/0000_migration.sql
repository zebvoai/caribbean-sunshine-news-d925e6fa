-- Articles: remove open anon/auth write policies; only content creators may write (edge functions use service role)
DROP POLICY IF EXISTS "Anyone can create articles" ON public.articles;
DROP POLICY IF EXISTS "Anyone can update articles" ON public.articles;
CREATE POLICY "Content creators can create articles" ON public.articles
  FOR INSERT TO authenticated
  WITH CHECK (public.can_create_content() AND (publication_status = 'draft' OR public.can_publish()));
CREATE POLICY "Content creators can update articles" ON public.articles
  FOR UPDATE TO authenticated
  USING (public.can_create_content())
  WITH CHECK (public.can_create_content() AND (publication_status = 'draft' OR public.can_publish()));

-- Authors: only own row or newsroom staff
DROP POLICY IF EXISTS "Authors are viewable by authenticated users" ON public.authors;
CREATE POLICY "Authors viewable by self or content creators" ON public.authors
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.can_create_content());

-- Article categories: public only for published articles
DROP POLICY IF EXISTS "Article categories are publicly readable" ON public.article_categories;
CREATE POLICY "Categories of published articles are publicly readable" ON public.article_categories
  FOR SELECT TO public
  USING (EXISTS (SELECT 1 FROM public.articles a WHERE a.id = article_id AND a.publication_status = 'published'));

-- Social embeds: public only for published articles
DROP POLICY IF EXISTS "Social embeds are publicly readable" ON public.social_embeds;
CREATE POLICY "Embeds of published articles are publicly readable" ON public.social_embeds
  FOR SELECT TO public
  USING (EXISTS (SELECT 1 FROM public.articles a WHERE a.id = article_id AND a.publication_status = 'published'));

-- Storage: public bucket serves files by URL; stop letting anyone list every file
DROP POLICY IF EXISTS "Article images are publicly accessible" ON storage.objects;
CREATE POLICY "Content creators can list article images" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'article-images' AND public.can_create_content());
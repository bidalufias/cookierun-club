-- Once on Supabase. Public reads, no public upload, replace or delete policies.
-- Use a dedicated new bucket. Content-addressed artwork is never overwritten.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('club-art','club-art',true,2097152,array['image/webp','image/png']);

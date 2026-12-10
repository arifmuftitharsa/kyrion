-- Manual: fungsi "versi berlaku pada tanggal T" untuk services/ai (F-03, F-41). Harus setara dengan
-- findEffectiveVersion di apps/web/lib/domain/versi.ts; kesetaraan dijaga testdata/versi-berlaku.json.
-- Di antara versi yang pernah disahkan (status tersimpan SAH atau DIGANTIKAN) dengan tanggal berlaku <= T,
-- ambil tanggal berlaku paling akhir; seri tanggal ditentukan created_at lalu id. DRAF dan DIBATALKAN diabaikan.
-- Tanggal acuan selalu parameter (tanpa CURRENT_DATE), seperti fungsi TS yang murni.
-- Kolom keluaran sengaja dibatasi (tanpa signature, file_key).
CREATE FUNCTION public.versi_berlaku_pada(p_regulation_id uuid, p_tanggal date)
RETURNS TABLE (id uuid, regulation_id uuid, version_number text, effective_date date)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT v.id, v.regulation_id, v.version_number, v.effective_date
  FROM public.versions v
  WHERE v.regulation_id = p_regulation_id
    AND v.status IN ('SAH', 'DIGANTIKAN')
    AND v.effective_date <= p_tanggal
  ORDER BY v.effective_date DESC, v.created_at DESC, v.id DESC
  LIMIT 1
$$;

-- Manual: PUBLIC otomatis boleh EXECUTE; dicabut. GRANT EXECUTE untuk kyrion_agent ada di roles.sql.
REVOKE ALL ON FUNCTION public.versi_berlaku_pada(uuid, date) FROM PUBLIC;

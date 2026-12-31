// إعدادات الواجهة. المفتاح العام مش سر: اللي بيحمي البيانات هو RLS.
// البيانات بتتقرا من views في public فوق جداول esnad (security_invoker)، فالـRLS شغال زي ما هو.
export const CONFIG = {
  SUPABASE_URL: 'https://scxkawlqagzethhmzvqh.supabase.co',
  ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNjeGthd2xxYWd6ZXRoaG16dnFoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTg2OTg0NzUsImV4cCI6MjExNDI3NDQ3NX0.73W0DTLG-862Fpz0DAaxvLBBxBOD0EvtpgsXrJuNsEo',
  SCHEMA: 'public',
  APP_URL: 'https://nazm-eg.github.io/esnad/',
  VERSION: '2026.12.31-1412',
};

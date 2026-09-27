const PLACEHOLDER_KEY = "your-publishable-key";

export function getSupabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !publishableKey || publishableKey === PLACEHOLDER_KEY) {
    throw new Error(
      "Supabase не настроен. Скопируйте .env.example в .env.local и добавьте URL и publishable key проекта.",
    );
  }

  return { url, publishableKey };
}

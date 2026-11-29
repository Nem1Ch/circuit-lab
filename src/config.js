// База аккаунтов (Supabase). Это ПУБЛИЧНЫЕ данные: publishable-ключ виден любому
// посетителю сайта, а сами таблицы закрыты — доступ только через функции из supabase/setup.sql.
// Секретный (secret / service_role) ключ сюда класть нельзя никогда.
// Для проверки с локальной базой можно задать VITE_ACCOUNTS_URL / VITE_ACCOUNTS_KEY.
const env = import.meta.env || {};
export const ACCOUNTS_URL = env.VITE_ACCOUNTS_URL || 'https://fpghtmiprztdpeerzqvx.supabase.co';
export const ACCOUNTS_KEY = env.VITE_ACCOUNTS_KEY || 'sb_publishable_EHrjQGm7K1QLwAJS5BYrZA_osNX3Zjz';

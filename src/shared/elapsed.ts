/** “12 s”, “3 min 5 s”, “1 h 20 min”. */
export function since(iso: string, until?: string | null) {
  const s = Math.max(0, Math.round(((until ? Date.parse(until) : Date.now()) - Date.parse(iso)) / 1000));
  return s < 60 ? `${s} s` : s < 3600 ? `${Math.floor(s / 60)} min ${s % 60 ? `${s % 60} s` : ''}`.trim() : `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`;
}

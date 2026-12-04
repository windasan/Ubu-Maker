// Member queries use the alias m. Imported office accounts may predate the HR roster.
const category = `COALESCE((SELECT h.category FROM hr_roster h WHERE h.member=m.id OR (h.member IS NULL AND h.employee=m.employee) LIMIT 1), CASE WHEN m.employee GLOB 'U01[0-9][0-9][0-9]' THEN 'Kantor' END)`;
export const staffCategorySql = `${category} category`;

// Imported accounts can use their employee number as their login nickname.
export const staffNameSql = `COALESCE(
 NULLIF(NULLIF(TRIM(json_extract(m.profile,'$.fullName')), ''), COALESCE(m.employee,'')),
 (SELECT NULLIF(TRIM(h.name),'') FROM hr_roster h
  WHERE h.member=m.id OR (h.member IS NULL AND h.employee=m.employee) LIMIT 1),
 NULLIF(TRIM(m.nickname),m.employee), 'Nama belum tersedia') || CASE WHEN ${category}='Internship' THEN ' (i)' ELSE '' END`;

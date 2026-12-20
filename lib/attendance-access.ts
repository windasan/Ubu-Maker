import {attendanceRoster} from './data/attendance';

export async function canAttend(
  db: D1Database,
  member: {id: string; employee: string; status: string; demo?: boolean; preview?: boolean},
) {
  if (member.status !== 'active' || member.demo || member.preview) return false;
  const roster = await attendanceRoster(db, member.id, member.employee);
  return (
    roster?.active === 1 &&
    (['Tuan rumah', 'Tuan Rumah'].includes(roster.category) || roster.category.startsWith('Villa '))
  );
}

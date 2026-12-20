import {capabilityDefaults} from '../lib/capability-definitions.ts';

export function validateFirstAdmin({name, employee, email}, password) {
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 80)
    throw new Error('Nama wajib diisi, maksimal 80 karakter.');
  if (!/^U\d{5}$/.test(employee || '')) throw new Error('Employee ID harus seperti U00001.');
  if (!/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(email || '') || email.length > 150)
    throw new Error('Email terdaftar wajib valid.');
  if (
    password !== undefined &&
    (password.length < 12 ||
      password.length > 128 ||
      !/[A-Z]/.test(password) ||
      !/[a-z]/.test(password) ||
      !/[0-9]/.test(password))
  )
    throw new Error('Password harus 12–128 karakter, mengandung huruf besar, kecil, dan angka.');
}

export function firstAdminBatch(identity, passwordHash, id, auditId, created) {
  validateFirstAdmin(identity);
  if (!/^[a-f0-9]{32,64}:[a-f0-9]{64}$/.test(passwordHash))
    throw new Error('Format hash password tidak valid.');
  const {name, employee, email} = identity;
  return [
    {
      sql: `INSERT INTO members(id,nickname,employee,email,profile,password,role,status,created)
        SELECT ?,?,?,?,?,?,'super_admin','active',?
        WHERE NOT EXISTS(SELECT 1 FROM members WHERE role='super_admin')
        AND NOT EXISTS(SELECT 1 FROM members WHERE employee=? COLLATE NOCASE
          OR email=? COLLATE NOCASE OR nickname=? COLLATE NOCASE)`,
      params: [
        id,
        name.trim(),
        employee,
        email,
        JSON.stringify({fullName: name.trim(), preferredName: name.trim()}),
        passwordHash,
        String(created),
        employee,
        email,
        name.trim(),
      ],
    },
    ...Object.keys(capabilityDefaults).map(capability => ({
      sql: 'INSERT INTO capabilities(member,capability,granted,updated,updated_by) SELECT id,?,1,?,id FROM members WHERE id=?',
      params: [capability, String(created), id],
    })),
    {
      sql: "INSERT INTO audit(id,actor,action,target,created) SELECT ?,id,'bootstrap.super_admin',id,? FROM members WHERE id=?",
      params: [auditId, String(created), id],
    },
    {sql: 'SELECT id,employee,role,status FROM members WHERE id=?', params: [id]},
  ];
}
